import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { FLOORS, IMAGE_H, IMAGE_W, floorById, type Floor } from './floors'
import { GlassPin, Icon } from './icons'
import { LibraryStore } from './LibraryStore'
import { NavCtx, type Nav } from './store'
import { SectionWindow } from './SectionWindow'
import { Planner, type PlannerMode } from './views/Planner'
import { AccountChip } from './Account'
import { JobBadge } from './JobBadge'
import { PLANNER_SECTIONS } from './planner'
import './library.css'

/*
 * 개인 도서관 (기획서 PLAN.md v2)
 * 층 이미지 + 섹션 핀 → 핀을 누르면 그 자리로 줌 → 유리 창
 */

const ZOOM = 2.5
const ZOOM_MS = 450

type Phase = 'floor' | 'zooming' | 'open'

function useViewport() {
  const [vp, setVp] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }))
  useEffect(() => {
    const on = () => setVp({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return vp
}

/**
 * 이미지가 화면을 꽉 채우는 배율 · 위치
 * - 줌: 핀 자리를 가운데로, 가장자리에서 멈춤
 * - 화면이 이미지보다 좁으면(휴대폰 · 세로 창) 핀들의 가운데를 보여주고, 옆으로 끌어서 둘러봄 (pan)
 */
function worldTransform(vw: number, vh: number, floor: Floor, focus: { x: number; y: number } | null, zoom: number, pan: number) {
  const s0 = Math.max(vw / IMAGE_W, vh / IMAGE_H)
  const clamp = (v: number, min: number) => Math.min(0, Math.max(min, v))
  if (!focus) {
    const xs = floor.sections.map((s) => s.x)
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2
    return { s: s0, tx: clamp(vw / 2 - cx * s0 + pan, vw - IMAGE_W * s0), ty: (vh - IMAGE_H * s0) / 2, canPan: IMAGE_W * s0 > vw + 4 }
  }
  const s = s0 * zoom
  const tx = clamp(vw / 2 - focus.x * s, vw - IMAGE_W * s)
  const ty = clamp(vh / 2 - (focus.y - 40) * s, vh - IMAGE_H * s)
  return { s, tx, ty, canPan: false }
}

/** 밝은 색이면 그 위 글씨는 어둡게 */
function isLight(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  return 0.299 * r + 0.587 * g + 0.114 * b > 150
}

function readHash() {
  const m = location.hash.match(/^#lib\/(\w+)(?:\/(\w+))?/)
  return m ? { floor: m[1], section: m[2] ?? null } : null
}

export default function LibraryApp() {
  return (
    <LibraryStore>
      <Library />
    </LibraryStore>
  )
}

function Library() {
  const init = readHash()
  const [floorId, setFloorId] = useState(init && FLOORS.some((f) => f.id === init.floor) ? init.floor : '1F')
  // 층 제목을 누르면 여는 캘린더: 1F 생활 (#lib/1F/planner) · 2F 강의실 (#lib/2F/calendar)
  const startPlanner: PlannerMode | null = init?.floor === '1F' && init.section && (init.section === 'planner' || init.section in PLANNER_SECTIONS) ? 'life' : init?.floor === '2F' && init.section === 'calendar' ? 'class' : null
  const [section, setSection] = useState<string | null>(startPlanner ? null : (init?.section ?? null))
  const [planner, setPlanner] = useState<PlannerMode | null>(startPlanner)
  const [focus, setFocus] = useState<string | null>(null)
  const [phase, setPhase] = useState<Phase>(init?.section && !startPlanner ? 'open' : 'floor')
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const floor = floorById(floorId)
  const vp = useViewport()

  // 지금 층 · 섹션 (go 안에서 읽기)
  const cur = useRef({ floor: floorId, section })
  useEffect(() => {
    cur.current = { floor: floorId, section }
  }, [floorId, section])

  const go = useCallback<Nav['go']>((f, s = null, item = null) => {
    window.clearTimeout(timer.current)
    const prev = cur.current
    setSwitcherOpen(false)
    // 1F 일정 · 할 일 기록은 캘린더 창으로
    if ((f === '1F' && s && (s === 'planner' || s in PLANNER_SECTIONS)) || (f === '2F' && s === 'calendar')) {
      setFloorId(f)
      setSection(null)
      setPhase('floor')
      setPlanner(f === '2F' ? 'class' : 'life')
      return
    }
    setPlanner(null)
    setFocus(item)
    setFloorId(f)
    setSection(s)
    if (!s) setPhase('floor')
    else if (prev.section && prev.floor === f) setPhase('open') // 같은 층 옆 섹션: 줌 아웃 없이 옆으로 이동
    else {
      setPhase('zooming')
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      timer.current = window.setTimeout(() => setPhase('open'), reduce ? 0 : ZOOM_MS)
    }
  }, [])

  // 옆으로 끌어서 둘러보기 (화면이 이미지보다 좁을 때)
  const [pan, setPan] = useState({ floor: floorId, x: 0 })
  const panX = pan.floor === floorId ? pan.x : 0
  const drag = useRef<{ x0: number; pan0: number; moved: boolean } | null>(null)
  const dragged = useRef(false)
  const [panning, setPanning] = useState(false)

  // 주소창에 위치 기억 (새로고침해도 그 자리)
  useEffect(() => {
    const h = planner ? (planner === 'class' ? '#lib/2F/calendar' : '#lib/1F/planner') : `#lib/${floorId}${section ? '/' + section : ''}`
    if (location.hash !== h) history.replaceState(null, '', h)
  }, [floorId, section, planner])

  // Esc 로 닫기
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && section && !planner) go(floorId, null)
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [section, floorId, go, planner])

  const sec = floor.sections.find((s) => s.key === section) ?? null
  const t = worldTransform(vp.w, vp.h, floor, sec ? { x: sec.x, y: sec.y } : null, sec?.zoom ?? ZOOM, panX)
  // 핀이 화면 오른쪽 끝에 가까우면 이름표를 왼쪽으로
  const labelLeft = (x: number, side?: string) => {
    const sx = t.tx + x * t.s
    if (side === 'left') return sx - 240 > 0
    return sx + 250 > vp.w
  }
  const nav = useMemo<Nav>(() => ({ floor: floorId, section, focus, go }), [floorId, section, focus, go])

  const style = {
    '--main': floor.main,
    '--accent': floor.accent,
    '--g-bg': floor.glass.background,
    '--g-text': floor.glass.text,
    '--g-hl': floor.glass.highlight,
    '--g-bubble': floor.glass.myBubble ?? 'rgba(255,255,255,.9)',
    '--g-onhl': floor.glass.onHighlight ?? (isLight(floor.glass.highlight) ? '#1f1a12' : '#ffffff'),
    '--inv': 1 / t.s,
  } as CSSProperties

  return (
    <NavCtx.Provider value={nav}>
      <div className={`lib lib-${floor.glass.mode} ${floor.glass.style ? `lib-${floor.glass.style}` : ''} ${sec || planner ? 'is-zoomed' : ''}`} style={style}>
        <div
          className={`lib-stage ${t.canPan ? 'can-pan' : ''}`}
          onPointerDown={(e) => {
            if (!t.canPan || sec) return
            drag.current = { x0: e.clientX, pan0: panX, moved: false }
            dragged.current = false
          }}
          onPointerMove={(e) => {
            const d = drag.current
            if (!d) return
            const dx = e.clientX - d.x0
            if (Math.abs(dx) > 6 && !d.moved) {
              d.moved = dragged.current = true
              setPanning(true)
            }
            if (d.moved) {
              const s0 = t.s
              const xs = floor.sections.map((s) => s.x)
              const cx = (Math.min(...xs) + Math.max(...xs)) / 2
              const base = vp.w / 2 - cx * s0
              // 끝을 넘지 않게
              const x = Math.min(-base, Math.max(vp.w - IMAGE_W * s0 - base, d.pan0 + dx))
              setPan({ floor: floorId, x })
            }
          }}
          onPointerUp={() => ((drag.current = null), setPanning(false))}
          onPointerLeave={() => ((drag.current = null), setPanning(false))}
        >
          <div key={floor.id} className={`lib-world ${panning ? 'panning' : ''}`} style={{ width: IMAGE_W, height: IMAGE_H, transform: `translate(${t.tx}px, ${t.ty}px) scale(${t.s})` }}>
            <img className="lib-bg" src={floor.image} alt={`${floor.id} ${floor.name}`} draggable={false} />
            {floor.sections.map((s, i) => (
              <button
                key={s.key}
                className={`lib-pin ${labelLeft(s.x, s.side) ? 'left' : ''}`}
                style={{ left: s.x, top: s.y }}
                onClick={() => !dragged.current && go(floor.id, s.key)}
                aria-label={`${s.name} 열기`}
                tabIndex={sec ? -1 : 0}
              >
                <span className="lib-pin-in">
                  <GlassPin label={i + 1} />
                  <span className="lib-pin-label">{s.name}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="lib-dim" onClick={() => (planner ? setPlanner(null) : sec && go(floor.id, null))} />
        </div>

        {floor.id === '1F' || floor.id === '2F' ? (
          <button className="lib-badge as-button" onClick={() => setPlanner(floor.id === '2F' ? 'class' : 'life')} title={floor.id === '2F' ? '수업 시간표 · 시험 · 과제 열기' : '캘린더 · 할 일 열기'}>
            <b>{floor.id}</b> {floor.name}
            <span className="lib-badge-cal">
              <Icon name="calendar" size={18} /> {floor.id === '2F' ? '시간표' : '캘린더'}
            </span>
          </button>
        ) : (
          <header className="lib-badge">
            <b>{floor.id}</b> {floor.name}
          </header>
        )}
        {t.canPan && !sec && !planner && <p className="lib-pan-hint">← 끌어서 둘러보기 →</p>}

        <AccountChip />
        <JobBadge />

        <FloorSwitcher floors={FLOORS} current={floor} open={switcherOpen} onToggle={() => setSwitcherOpen((o) => !o)} onPick={(id) => go(id, null)} />

        {planner && (floor.id === '1F' || floor.id === '2F') && <Planner key={planner} mode={planner} onClose={() => setPlanner(null)} />}
        {sec && phase === 'open' && <SectionWindow floor={floor} section={sec} key={`${floor.id}-${sec.key}`} />}
      </div>
    </NavCtx.Provider>
  )
}

function FloorSwitcher({ floors, current, open, onToggle, onPick }: { floors: Floor[]; current: Floor; open: boolean; onToggle: () => void; onPick: (id: string) => void }) {
  return (
    <nav className={`lib-floors ${open ? 'open' : ''}`} aria-label="층 이동">
      {[...floors].reverse().map((f) => (
        <button
          key={f.id}
          className={f.id === current.id ? 'on' : ''}
          style={f.id === current.id ? { background: f.main, color: '#fff' } : undefined}
          onClick={() => (f.id === current.id ? onToggle() : onPick(f.id))}
          title={f.name}
          aria-current={f.id === current.id ? 'true' : undefined}
        >
          {f.id}
        </button>
      ))}
    </nav>
  )
}
