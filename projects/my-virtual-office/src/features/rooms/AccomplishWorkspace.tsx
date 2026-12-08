import { useContext, useState } from 'react'
import type { FormEvent } from 'react'
import { StoragePreview, today, uid, useLocalState } from '../../lib/storage'
import { personalKey } from '../../lib/personal'
import { goalProgress, useChallengeData } from '../challenge/challengeStore'
import { Section } from './common'

/*
 * Accomplish Room — 올해 무엇을 완료하고 해냈는지 한눈에 보는 연도 대시보드 (달력 X, 해 단위)
 * 자동으로 모음: 완료한 과목(Study S · M) · 완독한 책(Library) · 100% 달성한 챌린지 목표
 * 직접 올림: 프로젝트 · 자격증 · 수상 · 기타
 */

type Kind = 'study' | 'book' | 'goal' | 'project' | 'cert' | 'award' | 'etc'
const KIND: Record<Kind, { label: string; icon: string; color: string }> = {
  study: { label: '공부', icon: '🎓', color: '#B197FC' },
  book: { label: '책', icon: '📚', color: '#63B3A6' },
  goal: { label: '챌린지', icon: '🌈', color: '#FF922B' },
  project: { label: '프로젝트', icon: '🛠️', color: '#4DABF7' },
  cert: { label: '자격증', icon: '📜', color: '#E8B04A' },
  award: { label: '수상', icon: '🏅', color: '#F06595' },
  etc: { label: '기타', icon: '✨', color: '#A9A39C' },
}
const MANUAL: Kind[] = ['project', 'cert', 'award', 'study', 'etc']

interface Manual {
  id: string
  title: string
  kind: Kind
  date: string
  note: string
}
interface Entry {
  id: string
  title: string
  kind: Kind
  date: string
  detail: string
  manual?: boolean
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(personalKey(key))
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

interface StudySubject {
  id: string
  name: string
  code: string
  completedAt?: string
  finalGrade?: string
}
interface BookLite {
  id: string
  title: string
  author: string
  status: string
  finished: string
  rating: number
}

export default function AccomplishWorkspace({ accent }: { accent: string }) {
  const preview = useContext(StoragePreview)
  const stored = <T,>(key: string, fallback: T): T => (preview ? fallback : read(key, fallback))
  const [year, setYear] = useState(new Date().getFullYear())
  const [manual, setManual] = useLocalState<Manual[]>('mvo-accomplish', () => [])
  const [challenge] = useChallengeData()
  const [filter, setFilter] = useState<Kind | 'all'>('all')
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<Kind>('project')
  const [date, setDate] = useState(today())
  const [note, setNote] = useState('')

  const y = String(year)
  const studies = [...stored<StudySubject[]>('mvo-study-subjects', []), ...stored<StudySubject[]>('mvo-study-m-subjects', [])]
  const entries: Entry[] = [
    ...studies
      .filter((s) => s.completedAt?.startsWith(y))
      .map((s) => ({ id: `s-${s.id}`, title: s.code ? `${s.code} ${s.name}` : s.name, kind: 'study' as Kind, date: s.completedAt ?? '', detail: s.finalGrade ? `성적 ${s.finalGrade}` : '과목 완료' })),
    ...stored<BookLite[]>('mvo-library', [])
      .filter((b) => b.status === 'finish' && b.finished?.startsWith(y))
      .map((b) => ({ id: `b-${b.id}`, title: b.title, kind: 'book' as Kind, date: b.finished, detail: `${b.author ? `${b.author} · ` : ''}${'★'.repeat(b.rating || 0)}` })),
    ...(!preview && challenge.year === year
      ? challenge.goals
          .filter((g) => goalProgress(challenge, g).pct >= 100)
          .map((g) => ({ id: `g-${g.id}`, title: g.title, kind: 'goal' as Kind, date: `${y}-12-31`, detail: `${g.target}${g.unit} 달성` }))
      : []),
    ...manual.filter((m) => m.date.startsWith(y)).map((m) => ({ id: m.id, title: m.title, kind: m.kind, date: m.date, detail: m.note, manual: true })),
  ].sort((a, b) => b.date.localeCompare(a.date))

  const shown = filter === 'all' ? entries : entries.filter((e) => e.kind === filter)
  const byMonth = Array.from({ length: 12 }, (_, i) => entries.filter((e) => e.kind !== 'goal' && Number(e.date.slice(5, 7)) === i + 1).length)
  const maxMonth = Math.max(1, ...byMonth)
  const counts = (Object.keys(KIND) as Kind[]).map((k) => ({ k, n: entries.filter((e) => e.kind === k).length })).filter((c) => c.n > 0)

  const add = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    setManual([{ id: uid(), title: title.trim(), kind, date, note: note.trim() }, ...manual])
    setTitle('')
    setNote('')
  }

  return (
    <>
      <div className="ac-year">
        <button onClick={() => setYear(year - 1)} aria-label="이전 해">
          ‹
        </button>
        <strong>{year}</strong>
        <button onClick={() => setYear(year + 1)} aria-label="다음 해">
          ›
        </button>
      </div>

      <div className="ac-hero" style={{ ['--a' as string]: accent }}>
        <span>{year}년에 해낸 것</span>
        <strong>{entries.length}</strong>
        <div className="ac-chips">
          {counts.length === 0 && <small>아직 없어요 — 과목을 완료하거나 직접 올려 보세요</small>}
          {counts.map(({ k, n }) => (
            <span key={k} style={{ background: KIND[k].color }}>
              {KIND[k].icon} {KIND[k].label} {n}
            </span>
          ))}
        </div>
      </div>

      <Section title="달마다" hint="완료한 날 기준">
        <div className="ac-bars">
          {byMonth.map((n, i) => (
            <div key={i} title={`${i + 1}월 ${n}개`}>
              <i style={{ height: `${(n / maxMonth) * 100}%`, background: n ? accent : '#EEE8E0' }} />
              <small>{i + 1}</small>
            </div>
          ))}
        </div>
      </Section>

      <Section title="해낸 것들" hint={`${shown.length}개`}>
        <div className="ac-filters">
          <button className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>
            전체
          </button>
          {counts.map(({ k }) => (
            <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>
              {KIND[k].icon} {KIND[k].label}
            </button>
          ))}
        </div>
        <ul className="ac-list">
          {shown.map((e) => (
            <li key={e.id} style={{ ['--c' as string]: KIND[e.kind].color }}>
              <span className="ac-ico">{KIND[e.kind].icon}</span>
              <div>
                <strong>{e.title}</strong>
                <small>
                  {e.kind === 'goal' ? '올해 목표' : e.date} {e.detail && `· ${e.detail}`}
                </small>
              </div>
              {e.manual && (
                <button className="ws-danger" onClick={() => setManual(manual.filter((m) => m.id !== e.id))} aria-label="삭제">
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="직접 올리기" hint="프로젝트 · 자격증 · 수상">
        <form className="ac-form" onSubmit={add}>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="무엇을 해냈나요?" />
          <div className="ws-inline-form">
            <select value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
              {MANUAL.map((k) => (
                <option key={k} value={k}>
                  {KIND[k].icon} {KIND[k].label}
                </option>
              ))}
            </select>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="한 줄 메모 (선택)" />
          <button type="submit" style={{ background: accent }}>
            🏆 올리기
          </button>
        </form>
        <p className="ws-note">완료한 과목(Study Room의 '완료 → Accomplish에 올리기'), 완독한 책, 100% 달성한 챌린지 목표는 자동으로 모여요.</p>
      </Section>
    </>
  )
}
