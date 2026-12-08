import { useState } from 'react'
import { today, useLocalState } from '../../lib/storage'
import { Section } from './common'

/* QT Room: 날짜별 말씀 — 본문 범위, 한국어 · 영어 본문 붙여넣기, 나의 말(묵상 · 적용 · 기도) */

interface QTEntry {
  reference: string
  title: string
  ko: string
  en: string
  reflection: string
  prayer: string
}

type QTData = Record<string, QTEntry>

const empty = (): QTEntry => ({ reference: '', title: '', ko: '', en: '', reflection: '', prayer: '' })
const hasContent = (e?: QTEntry) => !!e && (e.ko.trim() !== '' || e.en.trim() !== '' || e.reflection.trim() !== '')
const ymd = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`

function streak(data: QTData) {
  let n = 0
  const d = new Date()
  if (!hasContent(data[today()])) d.setDate(d.getDate() - 1)
  for (;;) {
    const key = ymd(d.getFullYear(), d.getMonth(), d.getDate())
    if (!hasContent(data[key])) return n
    n += 1
    d.setDate(d.getDate() - 1)
  }
}

export default function QTWorkspace({ accent }: { accent: string }) {
  const [data, setData] = useLocalState<QTData>('mvo-qt', () => ({}))
  const [selected, setSelected] = useState(today())
  const [lang, setLang] = useState<'ko' | 'en' | 'both'>('ko')
  const [view, setView] = useState(() => {
    const d = new Date()
    return { y: d.getFullYear(), m: d.getMonth() }
  })

  const entry = data[selected] ?? empty()
  const set = (p: Partial<QTEntry>) => setData({ ...data, [selected]: { ...entry, ...p } })
  const first = new Date(view.y, view.m, 1).getDay()
  const days = new Date(view.y, view.m + 1, 0).getDate()
  const monthKey = ymd(view.y, view.m, 1).slice(0, 7)
  const monthCount = Object.entries(data).filter(([k, e]) => k.startsWith(monthKey) && hasContent(e)).length
  const shift = (d: number) => {
    const dt = new Date(view.y, view.m + d, 1)
    setView({ y: dt.getFullYear(), m: dt.getMonth() })
  }

  const passage = (key: 'ko' | 'en') => (
    <textarea
      className="ws-textarea ws-scripture"
      rows={8}
      value={entry[key]}
      onChange={(e) => set({ [key]: e.target.value })}
      placeholder={key === 'ko' ? '오늘 읽은 말씀 (한국어) 붙여넣기' : "Today's passage (English) — paste here"}
      lang={key}
    />
  )

  return (
    <>
      <div className="ws-stats" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        <div>
          <strong>{monthCount}</strong>
          <span>이번 달 QT</span>
        </div>
        <div>
          <strong>{streak(data)}일</strong>
          <span>연속</span>
        </div>
        <div>
          <strong>{Object.values(data).filter(hasContent).length}</strong>
          <span>전체 기록</span>
        </div>
      </div>

      <Section title="QT 달력" hint="날짜를 눌러 그날의 말씀 열기">
        <div className="ws-month-nav">
          <button onClick={() => shift(-1)} aria-label="이전 달">
            ‹
          </button>
          <strong>
            {view.y}년 {view.m + 1}월
          </strong>
          <button onClick={() => shift(1)} aria-label="다음 달">
            ›
          </button>
        </div>
        <div className="ws-cal">
          {['일', '월', '화', '수', '목', '금', '토'].map((w) => (
            <span key={w} className="ws-cal-w">
              {w}
            </span>
          ))}
          {Array.from({ length: first }, (_, i) => (
            <span key={`b${i}`} />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const key = ymd(view.y, view.m, i + 1)
            const done = hasContent(data[key])
            return (
              <button
                key={key}
                className={`ws-cal-d${key === selected ? ' sel' : ''}${key === today() ? ' today' : ''}`}
                style={{ ['--c' as string]: accent, ['--p' as string]: done ? 1 : 0 }}
                onClick={() => setSelected(key)}
                title={data[key]?.reference || undefined}
              >
                {i + 1}
                {done && <small>✝</small>}
              </button>
            )
          })}
        </div>
      </Section>

      <Section title={`${selected} 말씀`}>
        <div className="ws-inline-form" style={{ marginTop: 0 }}>
          <input value={entry.reference} onChange={(e) => set({ reference: e.target.value })} placeholder="본문 (예: 요한복음 15:1-11 / John 15:1-11)" />
        </div>
        <div className="ws-inline-form">
          <input value={entry.title} onChange={(e) => set({ title: e.target.value })} placeholder="오늘의 제목 (선택)" />
        </div>
        <div className="ws-seg" style={{ margin: '12px 0 8px' }}>
          {(
            [
              ['ko', '한국어'],
              ['en', 'English'],
              ['both', '나란히 보기'],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" className={lang === id ? 'on' : ''} onClick={() => setLang(id)}>
              {label}
              {id !== 'both' && entry[id].trim() && ' ✓'}
            </button>
          ))}
        </div>
        {lang === 'both' ? (
          <div className="ws-columns">
            {passage('ko')}
            {passage('en')}
          </div>
        ) : (
          passage(lang)
        )}
      </Section>

      <Section title="나의 말 · 묵상" hint="읽고 나서">
        <textarea className="ws-textarea" rows={5} value={entry.reflection} onChange={(e) => set({ reflection: e.target.value })} placeholder="오늘 말씀을 읽고 느낀 것, 나에게 하시는 말씀" />
      </Section>
      <Section title="적용 · 기도">
        <textarea className="ws-textarea" rows={3} value={entry.prayer} onChange={(e) => set({ prayer: e.target.value })} placeholder="오늘 하루 붙잡을 한 가지, 기도" />
      </Section>
    </>
  )
}
