import { useState } from 'react'
import type { CSSProperties, Dispatch, FormEvent, SetStateAction } from 'react'
import { RAINBOW } from '../../scenes/roomThemes'
import { goalProgress, monthKey, monthProgress, uid, yearProgress } from './challengeStore'
import type { ChallengeData } from './challengeStore'
import './ChallengeBoard.css'

interface Props {
  data: ChallengeData
  setData: Dispatch<SetStateAction<ChallengeData>>
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))
const colorVar = (c: string) => ({ '--c': c }) as CSSProperties

export default function ChallengeBoard({ data, setData }: Props) {
  const [month, setMonth] = useState(new Date().getMonth() + 1)
  const mKey = monthKey(data.year, month)

  const [goalTitle, setGoalTitle] = useState('')
  const [goalTarget, setGoalTarget] = useState('10')
  const [goalUnit, setGoalUnit] = useState('개')

  const [taskTitle, setTaskTitle] = useState('')
  const [taskGoal, setTaskGoal] = useState('')
  const [taskAmount, setTaskAmount] = useState('1')

  const year = yearProgress(data)
  const thisMonth = monthProgress(data, mKey)
  const tasks = data.tasks.filter((t) => t.month === mKey)

  const addGoal = (e: FormEvent) => {
    e.preventDefault()
    const target = Number(goalTarget)
    if (!goalTitle.trim() || !(target > 0)) return
    setData((d) => ({
      ...d,
      goals: [
        ...d.goals,
        { id: uid(), title: goalTitle.trim(), target, unit: goalUnit.trim(), note: '', color: RAINBOW[d.goals.length % RAINBOW.length] },
      ],
    }))
    setGoalTitle('')
  }

  const addTask = (e: FormEvent) => {
    e.preventDefault()
    if (!taskTitle.trim()) return
    setData((d) => ({
      ...d,
      tasks: [
        ...d.tasks,
        { id: uid(), month: mKey, title: taskTitle.trim(), goalId: taskGoal || null, amount: taskGoal ? Math.max(0, Number(taskAmount) || 0) : 0, done: false },
      ],
    }))
    setTaskTitle('')
  }

  return (
    <section className="challenge" id="challenge">
      {/* ---------- 상단 요약 ---------- */}
      <div className="ch-hero">
        <div>
          <span className="ch-eyebrow">🌈 CHALLENGE ROOM</span>
          <h2>{data.year} Challenge Board</h2>
          <input
            className="ch-vision"
            value={data.vision}
            placeholder="올해의 비전을 한 줄로 적어 보세요"
            onChange={(e) => setData((d) => ({ ...d, vision: e.target.value }))}
          />
        </div>
        <div className="ch-stats">
          <div className="ch-stat">
            <strong>{fmt(Math.round(year * 10) / 10)}%</strong>
            <span>올해 전체 달성률</span>
          </div>
          <div className="ch-stat">
            <strong>
              {thisMonth.done}/{thisMonth.total}
            </strong>
            <span>{month}월 체크리스트</span>
          </div>
        </div>
        <div className="ch-rainbow-bar">
          <i style={{ width: `${year}%` }} />
        </div>
      </div>

      <div className="ch-grid">
        {/* ---------- 올해 비전 보드 ---------- */}
        <div className="ch-panel">
          <div className="ch-panel-head">
            <h3>올해 목표 · Vision Board</h3>
            <span>월별 체크가 자동으로 누적돼요</span>
          </div>

          <div className="ch-goals">
            {data.goals.map((g) => {
              const { done, pct } = goalProgress(data, g)
              return (
                <article key={g.id} className="ch-goal" style={colorVar(g.color)}>
                  <header>
                    <h4>{g.title}</h4>
                    <button
                      className="ch-x"
                      aria-label="목표 삭제"
                      onClick={() =>
                        setData((d) => ({
                          ...d,
                          goals: d.goals.filter((x) => x.id !== g.id),
                          tasks: d.tasks.map((t) => (t.goalId === g.id ? { ...t, goalId: null } : t)),
                        }))
                      }
                    >
                      ×
                    </button>
                  </header>
                  <div className="ch-goal-num">
                    <strong>{fmt(done)}</strong> / {fmt(g.target)}
                    {g.unit} <em>{pct.toFixed(1)}%</em>
                  </div>
                  <div className="ch-bar">
                    <i style={{ width: `${pct}%` }} />
                  </div>
                  <textarea
                    value={g.note}
                    placeholder="현재 현황을 적어 두세요"
                    rows={2}
                    onChange={(e) =>
                      setData((d) => ({ ...d, goals: d.goals.map((x) => (x.id === g.id ? { ...x, note: e.target.value } : x)) }))
                    }
                  />
                </article>
              )
            })}
          </div>

          <form className="ch-form" onSubmit={addGoal}>
            <input value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} placeholder="새 목표 (예: 책 읽기)" />
            <input value={goalTarget} onChange={(e) => setGoalTarget(e.target.value)} type="number" min="1" className="ch-num" />
            <input value={goalUnit} onChange={(e) => setGoalUnit(e.target.value)} placeholder="단위" className="ch-unit" />
            <button type="submit">+ 목표</button>
          </form>
        </div>

        {/* ---------- 이번 달 체크리스트 ---------- */}
        <div className="ch-panel">
          <div className="ch-panel-head">
            <div className="ch-month-nav">
              <button onClick={() => setMonth((m) => Math.max(1, m - 1))} disabled={month === 1} aria-label="이전 달">
                ‹
              </button>
              <h3>
                {data.year}년 {month}월 챌린지
              </h3>
              <button onClick={() => setMonth((m) => Math.min(12, m + 1))} disabled={month === 12} aria-label="다음 달">
                ›
              </button>
            </div>
            <span>{thisMonth.pct.toFixed(0)}% 완료</span>
          </div>

          <ul className="ch-tasks">
            {tasks.length === 0 && <li className="ch-empty">이번 달 챌린지를 추가해 보세요 ✨</li>}
            {tasks.map((t) => {
              const goal = data.goals.find((g) => g.id === t.goalId)
              const color = goal?.color ?? '#B9AFC7'
              return (
                <li key={t.id} className={t.done ? 'done' : ''} style={colorVar(color)}>
                  <label>
                    <input
                      type="checkbox"
                      checked={t.done}
                      onChange={() => setData((d) => ({ ...d, tasks: d.tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)) }))}
                    />
                    <span className="ch-check" />
                    <span className="ch-task-title">{t.title}</span>
                  </label>
                  {goal && (
                    <span className="ch-chip">
                      +{fmt(t.amount)}
                      {goal.unit} → {goal.title}
                    </span>
                  )}
                  <button className="ch-x" aria-label="항목 삭제" onClick={() => setData((d) => ({ ...d, tasks: d.tasks.filter((x) => x.id !== t.id) }))}>
                    ×
                  </button>
                </li>
              )
            })}
          </ul>

          <form className="ch-form" onSubmit={addTask}>
            <input value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="이번 달 할 일 (예: 책 1권 읽기)" />
            <select value={taskGoal} onChange={(e) => setTaskGoal(e.target.value)}>
              <option value="">목표 연결 안 함</option>
              {data.goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
            {taskGoal && (
              <input value={taskAmount} onChange={(e) => setTaskAmount(e.target.value)} type="number" min="0" className="ch-num" />
            )}
            <button type="submit">+ 추가</button>
          </form>

          <textarea
            className="ch-month-note"
            rows={3}
            placeholder={`${month}월 현황 · 회고를 적어 두세요`}
            value={data.monthNotes[mKey] ?? ''}
            onChange={(e) => setData((d) => ({ ...d, monthNotes: { ...d.monthNotes, [mKey]: e.target.value } }))}
          />

          {/* 12개월 히트맵 */}
          <div className="ch-months">
            {Array.from({ length: 12 }, (_, i) => {
              const p = monthProgress(data, monthKey(data.year, i + 1))
              return (
                <button
                  key={i}
                  className={i + 1 === month ? 'active' : ''}
                  style={{ ...colorVar(RAINBOW[i % RAINBOW.length]), '--p': p.total ? p.pct / 100 : 0 } as CSSProperties}
                  onClick={() => setMonth(i + 1)}
                  title={`${i + 1}월 ${p.done}/${p.total}`}
                >
                  {i + 1}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
