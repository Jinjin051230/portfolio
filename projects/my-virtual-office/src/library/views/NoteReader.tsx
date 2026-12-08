import { Fragment } from 'react'
import './notes.css'

/*
 * 2F 노트 읽기 화면 — 예습 개요 · 수업 중 노트를 칸(■)마다 카드로
 *   💬 줄 = 내 댓글 (카드 안에서 바로 씀) · 줄을 누르면 ★ (모르는 것)
 *   저장은 본문 글 그대로 (■ · - · 💬 · ★) → 원문 편집 · 복습 만들기와 같은 글
 */

const C = '💬'
const isComment = (l: string) => l.trimStart().startsWith(C)
const commentText = (l: string) => l.trimStart().slice(C.length).replace(/^ /, '')
const isHead = (l: string) => /^\s*■/.test(l)

type Block =
  | { kind: 'line'; i: number }
  | { kind: 'comment'; from: number; to: number } // [from, to] 줄 (이어진 💬 줄은 한 칸)
type Section = { head: number | null; blocks: Block[]; end: number }

function parse(lines: string[]): Section[] {
  const out: Section[] = [{ head: null, blocks: [], end: -1 }]
  lines.forEach((l, i) => {
    let s = out[out.length - 1]
    if (isHead(l)) {
      s = { head: i, blocks: [], end: i }
      out.push(s)
      return
    }
    if (isComment(l)) {
      const last = s.blocks[s.blocks.length - 1]
      if (last?.kind === 'comment' && last.to === i - 1) last.to = i
      else s.blocks.push({ kind: 'comment', from: i, to: i })
    } else if (l.trim()) s.blocks.push({ kind: 'line', i })
    else return
    s.end = i
  })
  return out.filter((s) => s.head !== null || s.blocks.length)
}

/** [p12] · [p3-5] 은 쪽 표시로 */
function Rich({ text }: { text: string }) {
  const parts = text.split(/(\[p[\d\s,\-–~]+\])/g)
  return (
    <>
      {parts.map((p, i) =>
        /^\[p[\d\s,\-–~]+\]$/.test(p) ? (
          <span key={i} className="nr-p">
            {p.slice(1, -1)}
          </span>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  )
}

export function NoteReader({ body, onChange, stars = true }: { body: string; onChange: (body: string) => void; stars?: boolean }) {
  const lines = body.replace(/\r/g, '').split('\n')
  const sections = parse(lines)
  const commented = sections.flatMap((s) => s.blocks).filter((b) => b.kind === 'comment' && lines.slice(b.from, b.to + 1).some((l) => commentText(l).trim())).length
  const starred = lines.filter((l) => /^\s*(-\s*)?★/.test(l)).length

  const set = (next: string[]) => onChange(next.join('\n'))
  const setComment = (from: number, to: number, text: string) => {
    const rows = text.split('\n').map((t) => `${C} ${t}`)
    set([...lines.slice(0, from), ...rows, ...lines.slice(to + 1)])
  }
  const removeComment = (from: number, to: number) => set([...lines.slice(0, from), ...lines.slice(to + 1)])
  const addComment = (after: number) => set([...lines.slice(0, after + 1), `${C} `, ...lines.slice(after + 1)])
  const toggleStar = (i: number) => {
    const l = lines[i]
    const m = l.match(/^(\s*(?:[-·•]\s+)?)(★\s*)?(.*)$/)!
    const next = [...lines]
    next[i] = m[2] ? `${m[1]}${m[3]}` : `${m[1]}★ ${m[3]}`
    set(next)
  }

  return (
    <div className="nr">
      <div className="nr-meta">
        <span>💬 댓글 {commented}</span>
        {stars && <span>★ 모르는 것 {starred}</span>}
        <small>{stars ? '줄을 누르면 ★ · 칸마다 💬 에 바로 쓰세요' : '칸마다 💬 에 바로 쓰세요'}</small>
      </div>
      {sections.map((s, si) => {
        const head = s.head !== null ? lines[s.head] : ''
        const big = /^\s*■■/.test(head)
        return (
          <section key={s.head ?? `top${si}`} className={`nr-sec ${big ? 'big' : ''} ${s.head === null ? 'top' : ''}`}>
            {s.head !== null && (
              <h5>
                <Rich text={head.replace(/^\s*■+\s*/, '')} />
              </h5>
            )}
            {s.blocks.map((b) =>
              b.kind === 'line' ? (
                <Line key={b.i} text={lines[b.i]} onStar={stars ? () => toggleStar(b.i) : undefined} />
              ) : (
                <CommentBox
                  key={`c${b.from}`}
                  value={lines
                    .slice(b.from, b.to + 1)
                    .map(commentText)
                    .join('\n')}
                  onChange={(t) => setComment(b.from, b.to, t)}
                  onRemove={() => removeComment(b.from, b.to)}
                />
              ),
            )}
            {s.head !== null && !big && !s.blocks.some((b) => b.kind === 'comment') && (
              <button className="nr-add" onClick={() => addComment(s.end)}>
                💬 댓글 달기
              </button>
            )}
          </section>
        )
      })}
    </div>
  )
}

function Line({ text, onStar }: { text: string; onStar?: () => void }) {
  const indent = Math.min(4, Math.floor((text.match(/^\s*/)![0].replace(/\t/g, '  ').length + 1) / 2))
  const t = text.trim()
  const bullet = /^[-·•]\s+/.test(t)
  const body = bullet ? t.replace(/^[-·•]\s+/, '') : t
  const star = body.startsWith('★')
  const num = body.match(/^(\d+(?:[-.]\d+)*\.?)\s+(.*)$/)
  const cls = `nr-line ${bullet ? 'li' : ''} ${star ? 'star' : ''} ${num ? 'num' : ''} ${/^※/.test(body) ? 'warn' : ''}`
  const inner = num ? (
    <>
      <b className="nr-n">{num[1]}</b>
      <span>
        <Rich text={num[2]} />
      </span>
    </>
  ) : (
    <span>
      <Rich text={body} />
    </span>
  )
  return onStar ? (
    <button className={cls} style={{ paddingLeft: 8 + indent * 18 }} onClick={onStar} title={star ? '★ 빼기' : '★ 모르는 것으로 표시'}>
      {inner}
    </button>
  ) : (
    <div className={cls} style={{ paddingLeft: 8 + indent * 18 }}>
      {inner}
    </div>
  )
}

function CommentBox({ value, onChange, onRemove }: { value: string; onChange: (v: string) => void; onRemove: () => void }) {
  return (
    <div className={`nr-c ${value.trim() ? 'filled' : ''}`}>
      <span className="nr-c-ic" aria-hidden>
        💬
      </span>
      <textarea rows={1} value={value} placeholder="내 댓글 · 필기 (교수님 설명, 떠오른 질문…)" onChange={(e) => onChange(e.target.value)} aria-label="내 댓글" />
      <button className="nr-c-x" onClick={onRemove} title="이 댓글 칸 지우기" aria-label="댓글 칸 지우기">
        ×
      </button>
    </div>
  )
}
