import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AGENT_BY_ID, faceOf, type AgentId } from './agents'
import type { Task, TaskStatus } from './useOffice'
import { chainTime, fmtAbout, fmtDur, typicalTimes, useNow, workTime } from './time'

/** 보드 칸: 보고(범팀장 → 사장님) / 맡긴 일 / 진행 중 / 확인 대기(사장님 선택 · 팀장 확인 중) / 완료 */
type ColId = 'report' | TaskStatus
const COLUMNS: { id: ColId; title: string; empty: string }[] = [
  { id: 'report', title: '📣 보고', empty: '범팀장 보고가 아직 없어요' },
  { id: 'queued', title: '맡긴 일', empty: '줄 선 일이 없어요' },
  { id: 'running', title: '진행 중', empty: '지금 하는 일이 없어요' },
  { id: 'review', title: '확인 대기', empty: '확인할 결과가 없어요' },
  { id: 'done', title: '완료', empty: '아직 끝낸 일이 없어요' },
]

const needsBoss = (t: Task) => t.approvals?.some((a) => a.status === 'pending') || t.questions?.some((q) => q.status === 'pending')

/** 확인 대기 카드: 지금 누가 확인하고 있는지 */
function stageOf(t: Task, all: Task[]) {
  const root = all.find((x) => x.id === (t.rootId ?? t.id)) ?? t
  if (root.reported) return '범팀장 보고 끝남'
  return root.stage ?? (root.from || root.kind === 'legacy' ? undefined : '범팀장 확인 기다리는 중')
}

const WIDTH_KEY = 'ocean-office:board-width'
const FOLD_KEY = 'ocean-office:board-folded'
const MIN_W = 220
const MAX_W = 520

const read = <T,>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(key)
    return v ? (JSON.parse(v) as T) : fallback
  } catch {
    return fallback
  }
}
const write = (key: string, v: unknown) => {
  try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* 저장 못 해도 괜찮아요 */ }
}

const hhmm = (ms: number | null) =>
  ms ? new Date(ms).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false }) : ''

/** 앞 순서 일 중 아직 안 끝난 사람 이름들 */
function waitingFor(t: Task, all: Task[]) {
  if (t.status !== 'queued' || !t.deps?.length) return undefined
  const names = t.deps
    .map((id) => all.find((x) => x.id === id))
    .filter((d): d is Task => !!d && (d.status === 'queued' || d.status === 'running'))
    .map((d) => AGENT_BY_ID[d.agentId].name)
  return names.length ? [...new Set(names)].join('·') : undefined
}

function startOfToday() {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** 카드 아래 시간 한 줄: 맡긴 지 / 몇 분째 / 걸린 시간 (+ 보통 걸리는 시간) */
function timeLine(t: Task, all: Task[], now: number, typical: ReturnType<typeof typicalTimes>) {
  const usual = typical[t.agentId]
  const usualText = usual && t.kind !== 'review' ? ` · 보통 ${fmtAbout(usual.ms)}` : ''
  if (t.status === 'queued') return `⏳ 맡긴 지 ${fmtDur(now - t.createdAt)}${usualText}`
  const work = workTime(t, now)
  if (work == null) return ''
  if (t.status === 'running') {
    const slow = usual && work > usual.ms * 3 && work > 60000 ? ' · 평소보다 오래 걸려요' : ''
    return `⏱ ${fmtDur(work)}째${usualText}${slow}`
  }
  // 최종 검수(위에 팀장이 없는 검수)는 처음 부탁부터 전체 시간도
  const anchor = t.kind === 'review' ? all.find((x) => x.id === t.branchOf) : undefined
  const isFinal = !!anchor && !anchor.from // 사장님이 직접 맡긴 일의 검수 = 최종 검수
  const chain = isFinal ? chainTime(t, all, now) : null
  return `⏱ ${fmtDur(work)} 걸림${chain && !chain.running ? ` · 처음 부탁부터 ${fmtDur(chain.ms)}` : ''}`
}

function Card({ t, time, onOpen, onAck }: { t: Task & { waitingFor?: string; stage?: string }; time: string; onOpen: (id: AgentId) => void; onAck: (taskId: string) => void }) {
  const a = AGENT_BY_ID[t.agentId]
  const boss = needsBoss(t)
  let meta = ''
  if (t.status === 'queued') meta = t.waitingFor ? `⏳ ${t.waitingFor} 끝나면 시작` : `${hhmm(t.createdAt)} 맡김 · 순서 기다리는 중`
  else if (t.status === 'running') meta = t.approvals?.some((a) => a.status === 'pending') ? '🙋 사장님 허락이 필요해요 (눌러서 확인)'
    : t.questions?.some((q) => q.status === 'pending') ? '❓ 사장님 선택이 필요해요 (눌러서 고르기)'
    : `${t.activity ?? '일하는 중'}…`
  else if (t.status === 'review' && t.isReport) meta = `${hhmm(t.finishedAt)} 보고${t.error ? ' · ⚠️ 문제 있음' : ''}`
  else if (t.status === 'review') meta = `${t.error ? '⚠️ 문제 · ' : ''}${t.stage ? `🔎 ${t.stage}` : `${hhmm(t.finishedAt)} 끝남`}${t.files.some((f) => f.image) ? ' · 🖼' : t.files.length ? ' · 📄' : ''}`
  else meta = t.error ? t.error.slice(0, 30) : `${hhmm(t.finishedAt)} 완료`
  return (
    <li className={`card ${t.status} ${t.error ? 'err' : ''} ${boss ? 'ask' : ''} ${t.isReport ? 'report' : ''}`} style={{ '--agent': a.color } as React.CSSProperties}>
      <button className="card-main" onClick={() => onOpen(t.agentId)} title={`${a.name}에게 맡긴 일: ${t.text}`}>
        <span className="card-who">
          <img className="face tiny" src={faceOf(a.id)} alt="" />
          <b>{a.name}</b>
          <span className="card-role">{a.role}</span>
          {t.from && <span className="card-from" title={`${AGENT_BY_ID[t.from].name}이 맡긴 일`}>← {AGENT_BY_ID[t.from].name}</span>}
        </span>
        <span className="card-text">
          {t.isReport ? `📣 ${(t.reply || '').replace(/[#*`>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 90) || '보고'}`
            : t.kind === 'review' ? `🔍 팀원 결과 검수 (${t.round ?? 1}번째)`
            : t.kind === 'check' ? `📨 보고 전 확인 (자동)`
            : t.kind === 'look' ? `🎨 제작물 미감 확인 (자동)`
            : `${t.draftFirst ? '🎨 ' : ''}${t.text}`}
        </span>
        <span className="card-meta">{meta}</span>
        {time && <span className="card-time">{time}</span>}
      </button>
      {t.status === 'review' && (t.isReport || !t.stage) && (
        <button className="card-ack" onClick={() => onAck(t.id)} title={t.isReport ? '보고 확인했어요 (완료로)' : '확인했어요 (완료로 옮기기)'}>✓</button>
      )}
    </li>
  )
}

interface Props {
  tasks: Task[]
  onOpen: (id: AgentId) => void
  onAck: (taskId: string) => void
  open: boolean
  onClose: () => void
}

export function WorkBoard({ tasks, onOpen, onAck, open, onClose }: Props) {
  const [width, setWidth] = useState(() => read(WIDTH_KEY, 290))
  const [folded, setFolded] = useState<Partial<Record<ColId, boolean>>>(() => read(FOLD_KEY, {}))
  const dragging = useRef(false)

  // 오늘 맡긴 일 + 아직 안 끝난 예전 일
  const today = startOfToday()
  const byCol = useMemo(() => {
    const out: Record<ColId, Task[]> = { report: [], queued: [], running: [], review: [], done: [] }
    for (const t of tasks) {
      if (t.kind === 'summary') continue // 대화 요약 표시는 보드에 안 올려요
      if (!(t.createdAt >= today || t.status !== 'done')) continue
      if (t.status === 'review' && t.isReport) out.report.push(t) // 범팀장 → 사장님 보고
      else if (t.status === 'running' && needsBoss(t)) out.review.push(t) // 사장님 선택이 필요하면 확인 대기에 걸어요
      else out[t.status].push(t)
    }
    out.done.reverse() // 최근 완료가 위로
    out.review.reverse()
    out.report.reverse()
    return out
  }, [tasks, today])

  const toggle = (id: ColId) =>
    setFolded((f) => {
      const next = { ...f, [id]: !f[id] }
      write(FOLD_KEY, next)
      return next
    })

  // 폭 조절: 오른쪽 끝을 끌어요.
  const onPointerDown = useCallback((e: React.PointerEvent) => {
    dragging.current = true
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
    document.body.classList.add('resizing')
  }, [])
  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (!dragging.current) return
    const left = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect().left
    setWidth(Math.round(Math.min(MAX_W, Math.max(MIN_W, e.clientX - left))))
  }, [])
  const onPointerUp = useCallback(() => {
    if (!dragging.current) return
    dragging.current = false
    document.body.classList.remove('resizing')
  }, [])
  useEffect(() => { write(WIDTH_KEY, width) }, [width])

  const total = COLUMNS.reduce((n, c) => n + byCol[c.id].length, 0)
  // 진행 중이거나 기다리는 일이 있으면 1초마다 시간을 새로 그려요.
  const now = useNow(byCol.running.length + byCol.queued.length > 0)
  const typical = useMemo(() => typicalTimes(tasks), [tasks])

  return (
    <aside className={`board win ${open ? 'open' : ''}`} style={{ width }} aria-label="작업 보드">
      <header className="board-head">
        <h2>📋 오늘의 작업 보드</h2>
        <span className="board-count">{total}개</span>
        <button className="btn small icon board-close" onClick={onClose} aria-label="작업 보드 닫기">✕</button>
      </header>
      <div className="board-cols">
        {COLUMNS.map((c) => {
          const items = byCol[c.id]
          const isFolded = !!folded[c.id]
          return (
            <section key={c.id} className={`col col-${c.id} ${isFolded ? 'folded' : ''}`}>
              <button className="col-head" onClick={() => toggle(c.id)} aria-expanded={!isFolded}>
                <span className="col-caret">{isFolded ? '▸' : '▾'}</span>
                <span className="col-title">{c.title}</span>
                <span className="col-count">{items.length}</span>
              </button>
              {!isFolded && (
                items.length ? (
                  <ul className="cards">
                    {items.map((t) => (
                      <Card key={t.id} t={{ ...t, waitingFor: waitingFor(t, tasks), stage: t.status === 'review' && !t.isReport ? stageOf(t, tasks) : undefined }} time={timeLine(t, tasks, now, typical)} onOpen={onOpen} onAck={onAck} />
                    ))}
                  </ul>
                ) : (
                  <p className="col-empty">{c.empty}</p>
                )
              )}
            </section>
          )
        })}
      </div>
      <div
        className="board-resize"
        role="separator"
        aria-orientation="vertical"
        aria-label="보드 폭 조절"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={() => setWidth(290)}
      />
    </aside>
  )
}
