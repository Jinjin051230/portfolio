import { useEffect, useState } from 'react'
import { today, uid, useLocalState } from '../../lib/storage'
import { Section } from './common'

/* Deep Focus Room: 오늘의 핵심 작업 하나 + 뽀모도로 타이머 + 집중 시간 기록 */

interface Session {
  id: string
  date: string
  minutes: number
  task: string
}

interface FocusData {
  date: string
  mainTask: string
  mainDone: boolean
  workMin: number
  breakMin: number
  sessions: Session[]
}

const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

export default function FocusWorkspace({ accent }: { accent: string }) {
  const [data, setData] = useLocalState<FocusData>('mvo-focus', () => ({ date: today(), mainTask: '', mainDone: false, workMin: 25, breakMin: 5, sessions: [] }))
  const [mode, setMode] = useState<'work' | 'break'>('work')
  const [remaining, setRemaining] = useState(data.workMin * 60)
  const [running, setRunning] = useState(false)
  const [notice, setNotice] = useState('')

  const isToday = data.date === today()
  const mainTask = isToday ? data.mainTask : ''
  const mainDone = isToday && data.mainDone

  useEffect(() => {
    if (!running) return
    const t = setInterval(() => setRemaining((r) => r - 1), 1000)
    return () => clearInterval(t)
  }, [running])

  useEffect(() => {
    if (remaining > 0 || !running) return
    setRunning(false)
    if (mode === 'work') {
      setData((d) => ({ ...d, sessions: [{ id: uid(), date: today(), minutes: d.workMin, task: d.date === today() ? d.mainTask : '' }, ...d.sessions] }))
      setMode('break')
      setRemaining(data.breakMin * 60)
      setNotice('🍅 집중 1회 완료! 잠깐 쉬어요')
    } else {
      setMode('work')
      setRemaining(data.workMin * 60)
      setNotice('☕ 휴식 끝 — 다시 집중해 볼까요?')
    }
  }, [remaining, running, mode, data.breakMin, data.workMin, setData])

  useEffect(() => {
    if (!running) return
    const prev = document.title
    document.title = `${fmt(Math.max(0, remaining))} · ${mode === 'work' ? '집중' : '휴식'}`
    return () => {
      document.title = prev
    }
  }, [remaining, running, mode])

  const total = (mode === 'work' ? data.workMin : data.breakMin) * 60
  const progress = 1 - Math.max(0, remaining) / total
  const todaySessions = data.sessions.filter((s) => s.date === today())
  const weekFrom = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10)
  const weekMinutes = data.sessions.filter((s) => s.date >= weekFrom).reduce((a, s) => a + s.minutes, 0)

  const reset = (m: 'work' | 'break' = mode) => {
    setRunning(false)
    setMode(m)
    setRemaining((m === 'work' ? data.workMin : data.breakMin) * 60)
  }

  return (
    <>
      <Section title="오늘의 핵심 작업 하나" hint={today()}>
        <div className={`ws-main-task${mainDone ? ' done' : ''}`}>
          <input type="checkbox" checked={mainDone} aria-label="완료" onChange={() => setData({ ...data, date: today(), mainTask, mainDone: !mainDone })} />
          <input
            value={mainTask}
            placeholder="오늘 이것 하나만은 끝낸다"
            onChange={(e) => setData({ ...data, date: today(), mainTask: e.target.value, mainDone: isToday ? data.mainDone : false })}
          />
        </div>
      </Section>

      <Section title="뽀모도로">
        <div className="ws-timer" style={{ ['--p' as string]: progress, ['--c' as string]: mode === 'work' ? accent : '#40C057' }}>
          <div className="ws-timer-ring">
            <div>
              <strong>{fmt(Math.max(0, remaining))}</strong>
              <span>{mode === 'work' ? '집중' : '휴식'}</span>
            </div>
          </div>
          <div className="ws-actions" style={{ justifyContent: 'center' }}>
            <button style={{ background: accent, color: '#fff' }} onClick={() => setRunning(!running)}>
              {running ? '일시정지' : remaining < total ? '계속' : '시작'}
            </button>
            <button onClick={() => reset()}>처음부터</button>
            <button onClick={() => reset(mode === 'work' ? 'break' : 'work')}>{mode === 'work' ? '휴식으로' : '집중으로'}</button>
          </div>
          {notice && <p className="ws-note" style={{ textAlign: 'center' }}>{notice}</p>}
          <div className="ws-timer-settings">
            <label>
              집중
              <input type="number" min={5} max={90} value={data.workMin} onChange={(e) => setData({ ...data, workMin: Math.max(1, Number(e.target.value) || 25) })} />분
            </label>
            <label>
              휴식
              <input type="number" min={1} max={30} value={data.breakMin} onChange={(e) => setData({ ...data, breakMin: Math.max(1, Number(e.target.value) || 5) })} />분
            </label>
          </div>
        </div>
      </Section>

      <div className="ws-stats" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        <div>
          <strong>{todaySessions.length}</strong>
          <span>오늘 🍅</span>
        </div>
        <div>
          <strong>{todaySessions.reduce((a, s) => a + s.minutes, 0)}분</strong>
          <span>오늘 집중</span>
        </div>
        <div>
          <strong>{Math.round((weekMinutes / 60) * 10) / 10}h</strong>
          <span>7일 집중</span>
        </div>
      </div>

      <Section title="집중 기록">
        {data.sessions.length === 0 && <p className="ws-empty">타이머를 끝까지 마치면 자동으로 기록돼요</p>}
        <ul className="ws-log">
          {data.sessions.slice(0, 15).map((s) => (
            <li key={s.id}>
              <time>{s.date.slice(5)}</time> 🍅 {s.minutes}분 {s.task && `· ${s.task}`}
            </li>
          ))}
        </ul>
      </Section>
    </>
  )
}
