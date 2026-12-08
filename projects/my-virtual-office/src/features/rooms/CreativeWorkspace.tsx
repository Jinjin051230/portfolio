import { useState } from 'react'
import type { FormEvent } from 'react'
import { today, uid, useLocalState } from '../../lib/storage'
import { ItemList, Section } from './common'
import type { Item } from './common'

/* Creative Studio: 자유 노트 · 오늘 한 것 · 하고 싶은 것 · 연구/연습/관심사 + 진행 과정 */

const NOTE_COLORS = ['#FFE066', '#FFC9DE', '#B2F2BB', '#A5D8FF', '#D0BFFF', '#FFD8A8']
const KINDS = ['연구', '연습', '관심'] as const
const DEFAULT_STAGES = ['탐색', '공부', '실습', '정리', '공유']

interface Note {
  id: string
  text: string
  color: string
}

interface Interest {
  id: string
  title: string
  kind: (typeof KINDS)[number]
  stages: string[]
  current: number
  how: string
  logs: { id: string; text: string; date: string }[]
}

interface CreativeData {
  notes: Note[]
  today: Item[]
  wishes: Item[]
  interests: Interest[]
}

export default function CreativeWorkspace({ accent }: { accent: string }) {
  const [data, setData] = useLocalState<CreativeData>('mvo-creative', () => ({
    notes: [{ id: uid(), text: '떠오르는 아이디어를 자유롭게 붙여 두세요 ✨', color: NOTE_COLORS[0] }],
    today: [],
    wishes: [],
    interests: [],
  }))
  const [noteText, setNoteText] = useState('')
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<Interest['kind']>('연구')
  const [logDraft, setLogDraft] = useState<Record<string, string>>({})

  const patch = (p: Partial<CreativeData>) => setData({ ...data, ...p })
  const updateInterest = (id: string, p: Partial<Interest>) => patch({ interests: data.interests.map((x) => (x.id === id ? { ...x, ...p } : x)) })

  const addNote = (e: FormEvent) => {
    e.preventDefault()
    if (!noteText.trim()) return
    patch({ notes: [...data.notes, { id: uid(), text: noteText.trim(), color: NOTE_COLORS[data.notes.length % NOTE_COLORS.length] }] })
    setNoteText('')
  }
  const addInterest = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    patch({ interests: [...data.interests, { id: uid(), title: title.trim(), kind, stages: DEFAULT_STAGES, current: 0, how: '', logs: [] }] })
    setTitle('')
  }

  return (
    <>
      <Section title="노트 보드" hint="자유롭게 붙이기">
        <div className="ws-notes">
          {data.notes.map((n, i) => (
            <div key={n.id} className="ws-note-card" style={{ background: n.color, rotate: `${((i % 5) - 2) * 1.2}deg` }}>
              <textarea value={n.text} onChange={(e) => patch({ notes: data.notes.map((x) => (x.id === n.id ? { ...x, text: e.target.value } : x)) })} />
              <button className="ws-x" aria-label="노트 삭제" onClick={() => patch({ notes: data.notes.filter((x) => x.id !== n.id) })}>
                ×
              </button>
            </div>
          ))}
        </div>
        <form onSubmit={addNote} className="ws-inline-form">
          <input value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="새 노트" />
          <button type="submit" style={{ background: accent }}>
            붙이기
          </button>
        </form>
      </Section>

      <div className="ws-columns two">
        <Section title="오늘 한 것" hint={today()}>
          <ItemList items={data.today} onChange={(v) => patch({ today: v })} placeholder="오늘 한 일" checkable={false} />
        </Section>
        <Section title="하고 싶은 것">
          <ItemList items={data.wishes} onChange={(v) => patch({ wishes: v })} placeholder="해 보고 싶은 것" />
        </Section>
      </div>

      <Section title="지금 빠져 있는 것" hint="연구 · 연습 · 관심">
        {data.interests.map((it) => (
          <article key={it.id} className="ws-interest" style={{ ['--c' as string]: accent }}>
            <header>
              <span className="ws-kind">{it.kind}</span>
              <strong>{it.title}</strong>
              <button className="ws-x" aria-label="삭제" onClick={() => patch({ interests: data.interests.filter((x) => x.id !== it.id) })}>
                ×
              </button>
            </header>
            <div className="ws-stages small">
              {it.stages.map((s, i) => (
                <button key={s} className={i <= it.current ? 'on' : ''} onClick={() => updateInterest(it.id, { current: i })}>
                  {s}
                </button>
              ))}
            </div>
            <textarea className="ws-textarea" rows={2} value={it.how} placeholder="지금 어떻게 하고 있는지 (방법 · 루틴 · 자료)" onChange={(e) => updateInterest(it.id, { how: e.target.value })} />
            <ul className="ws-log">
              {it.logs.map((l) => (
                <li key={l.id}>
                  <time>{l.date.slice(5)}</time> {l.text}
                </li>
              ))}
            </ul>
            <form
              className="ws-inline-form"
              onSubmit={(e) => {
                e.preventDefault()
                const t = (logDraft[it.id] ?? '').trim()
                if (!t) return
                updateInterest(it.id, { logs: [{ id: uid(), text: t, date: today() }, ...it.logs] })
                setLogDraft({ ...logDraft, [it.id]: '' })
              }}
            >
              <input value={logDraft[it.id] ?? ''} onChange={(e) => setLogDraft({ ...logDraft, [it.id]: e.target.value })} placeholder="진행 기록 추가" />
              <button type="submit">기록</button>
            </form>
          </article>
        ))}
        <form onSubmit={addInterest} className="ws-inline-form">
          <select value={kind} onChange={(e) => setKind(e.target.value as Interest['kind'])} className="ws-short">
            {KINDS.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="예: Three.js 셰이더, 드로잉 연습" />
          <button type="submit" style={{ background: accent }}>
            + 추가
          </button>
        </form>
      </Section>
    </>
  )
}
