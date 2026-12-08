import { useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { Icon } from '../icons'
import { useLibrary, useNav, type Item } from '../store'
import { BlobImage, Empty, type ViewProps } from './shared'

/*
 * 벽: 3F 문장 구성 배우기 · 4F 생각 지도 · 8F 아이디어 보드
 * 카드를 끌어 놓고, "잇기"로 두 카드를 실로 연결
 * 생각 지도는 4F 생각 노트의 생각들이 카드가 되고, 같은 분야끼리는 옅은 실로 자동 연결
 */

const FIELD_COLORS = ['#D9B8F0', '#F4D58D', '#9ED8C3', '#F2A7A0', '#A9C5F2', '#F6C28B', '#C9E39B', '#E3C1D9']

export function Wall({ floor, section }: ViewProps) {
  const { items, add, update, remove } = useLibrary()
  const { go } = useNav()
  const isMap = section.key === 'map'
  const cards = useMemo(() => items.filter((it) => (isMap ? it.section === 'thoughts' : it.floor === floor.id && it.section === section.key)), [items, isMap, floor.id, section.key])
  const fields = useMemo(() => [...new Set(cards.map((c) => c.group ?? '기타'))], [cards])
  const colorOf = (it: Item) => FIELD_COLORS[fields.indexOf(it.group ?? '기타') % FIELD_COLORS.length]

  // 위치가 없으면 분야별로 모아 자동 배치
  const posOf = (it: Item, i: number) => {
    if (it.pos) return it.pos
    if (isMap) {
      const f = fields.indexOf(it.group ?? '기타')
      const inField = cards.filter((c) => (c.group ?? '기타') === (it.group ?? '기타')).indexOf(it)
      return { x: 40 + (f % 4) * 230 + (inField % 2) * 70, y: 40 + Math.floor(f / 4) * 230 + inField * 46 }
    }
    return { x: 40 + (i % 5) * 180, y: 40 + Math.floor(i / 5) * 120 }
  }

  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number; x: number; y: number } | null>(null)
  const [linkFrom, setLinkFrom] = useState<string | null>(null)
  const [linking, setLinking] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [text, setText] = useState('')
  const wallRef = useRef<HTMLDivElement>(null)

  const posMap = new Map(cards.map((c, i) => [c.id, drag?.id === c.id ? { x: drag.x, y: drag.y } : posOf(c, i)]))

  const down = (e: RPointerEvent, it: Item) => {
    if (linking) {
      if (!linkFrom) setLinkFrom(it.id)
      else if (linkFrom !== it.id) {
        const a = cards.find((c) => c.id === linkFrom)!
        const has = a.links?.includes(it.id)
        update(a.id, { links: has ? a.links!.filter((l) => l !== it.id) : [...(a.links ?? []), it.id] })
        setLinkFrom(null)
      }
      return
    }
    const p = posMap.get(it.id)!
    const r = wallRef.current!.getBoundingClientRect()
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
    setDrag({ id: it.id, dx: e.clientX - r.left + wallRef.current!.scrollLeft - p.x, dy: e.clientY - r.top + wallRef.current!.scrollTop - p.y, x: p.x, y: p.y })
  }
  const move = (e: RPointerEvent) => {
    if (!drag) return
    const r = wallRef.current!.getBoundingClientRect()
    setDrag({ ...drag, x: Math.max(0, e.clientX - r.left + wallRef.current!.scrollLeft - drag.dx), y: Math.max(0, e.clientY - r.top + wallRef.current!.scrollTop - drag.dy) })
  }
  const up = () => {
    if (!drag) return
    const it = cards.find((c) => c.id === drag.id)
    const p = posOf(it!, 0)
    if (Math.abs(p.x - drag.x) + Math.abs(p.y - drag.y) < 4) setOpen(drag.id)
    else update(drag.id, { pos: { x: Math.round(drag.x), y: Math.round(drag.y) } })
    setDrag(null)
  }

  const lines: { a: string; b: string; auto?: boolean }[] = []
  for (const c of cards) for (const l of c.links ?? []) if (posMap.has(l)) lines.push({ a: c.id, b: l })
  if (isMap)
    for (const f of fields) {
      const same = cards.filter((c) => (c.group ?? '기타') === f)
      for (let i = 1; i < same.length; i++) lines.push({ a: same[i - 1].id, b: same[i].id, auto: true })
    }

  const opened = cards.find((c) => c.id === open)
  const W = 150
  const H = 64

  return (
    <div className="lw-wall-wrap">
      <div className="lw-toolbar">
        {!isMap && (
          <form
            className="lw-mini-form"
            onSubmit={(e) => {
              e.preventDefault()
              if (!text.trim()) return
              add({ floor: floor.id, section: section.key, title: text.trim(), body: '', pos: { x: 40 + Math.random() * 300, y: 30 + Math.random() * 120 } })
              setText('')
            }}
          >
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder={section.key === 'patterns' ? '+ 단어 · 구 카드 (예: allocate / A / to B)' : '+ 아이디어 카드'} />
          </form>
        )}
        <button className={`lw-btn ${linking ? '' : 'ghost'}`} onClick={() => (setLinking((l) => !l), setLinkFrom(null))}>
          <Icon name="link" size={15} /> {linking ? (linkFrom ? '이을 카드를 누르세요' : '첫 카드를 누르세요') : '잇기'}
        </button>
        {isMap && (
          <div className="lw-legend">
            {fields.map((f) => (
              <span key={f}>
                <i style={{ background: FIELD_COLORS[fields.indexOf(f) % FIELD_COLORS.length] }} /> {f}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="lw-wall" ref={wallRef} onPointerMove={move} onPointerUp={up}>
        {!cards.length && <Empty>{isMap ? '4F 생각 노트에 쓴 생각이 여기 카드로 붙고, 같은 분야끼리 실로 이어져요.' : '카드를 추가해서 자유롭게 놓아 보세요.'}</Empty>}
        <svg className="lw-wall-lines" width={2000} height={1400}>
          {lines.map((l, i) => {
            const a = posMap.get(l.a)!
            const b = posMap.get(l.b)!
            return <line key={i} x1={a.x + W / 2} y1={a.y + H / 2} x2={b.x + W / 2} y2={b.y + H / 2} className={l.auto ? 'auto' : ''} />
          })}
        </svg>
        {cards.map((c) => {
          const p = posMap.get(c.id)!
          return (
            <div
              key={c.id}
              className={`lw-note-card ${linkFrom === c.id ? 'picked' : ''} ${drag?.id === c.id ? 'dragging' : ''}`}
              style={{ left: p.x, top: p.y, width: W, minHeight: H, ...(isMap ? { borderTopColor: colorOf(c) } : {}) }}
              onPointerDown={(e) => down(e, c)}
            >
              {c.files?.[0]?.type.startsWith('image/') && <BlobImage file={c.files[0]} className="lw-note-img" />}
              <span>{c.title}</span>
            </div>
          )
        })}
      </div>
      {opened && (
        <div className="lw-pop">
          <b>{opened.title}</b>
          {isMap ? <p>{opened.body}</p> : <textarea rows={4} value={opened.body} placeholder="메모" onChange={(e) => update(opened.id, { body: e.target.value })} />}
          {!!opened.links?.length && <small>이어진 카드 {opened.links.length}개</small>}
          <div className="lw-actions">
            {isMap && (
              <button className="lw-btn small" onClick={() => go('4F', 'thoughts', opened.id)}>
                생각 노트에서 열기
              </button>
            )}
            {!isMap && (
              <button className="lw-link danger" onClick={() => (remove(opened.id), setOpen(null))}>
                지우기
              </button>
            )}
            <button className="lw-btn small ghost" onClick={() => setOpen(null)}>
              닫기
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
