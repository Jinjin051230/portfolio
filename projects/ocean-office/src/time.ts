import { useEffect, useState } from 'react'
import type { AgentId } from './agents'
import type { Task } from './useOffice'

/** 3초 / 45초 / 2분 10초 / 1시간 5분 */
export function fmtDur(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}초`
  const m = Math.floor(s / 60)
  if (m < 60) return s % 60 ? `${m}분 ${s % 60}초` : `${m}분`
  const h = Math.floor(m / 60)
  return m % 60 ? `${h}시간 ${m % 60}분` : `${h}시간`
}

/** 대략적인 시간: 약 40초 / 약 2분 */
export function fmtAbout(ms: number) {
  const s = Math.round(ms / 1000)
  if (s < 60) return `약 ${Math.max(5, Math.round(s / 5) * 5)}초`
  return `약 ${Math.round(s / 60)}분`
}

/** 지금 시각 (active 일 때만 1초마다 갱신) */
export function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [active])
  return now
}

/** 일한 시간 (시작~끝). 진행 중이면 지금까지 */
export function workTime(t: Task, now: number) {
  if (!t.startedAt) return null
  return (t.finishedAt ?? now) - t.startedAt
}

/** 직원별 '보통 걸리는 시간': 최근에 문제없이 끝난 일(검수 제외) 최대 10개의 가운데값 */
export function typicalTimes(tasks: Task[]) {
  const by: Partial<Record<AgentId, number[]>> = {}
  for (const t of tasks) {
    if (!t.startedAt || !t.finishedAt || t.error || t.stopped || t.kind === 'review') continue
    ;(by[t.agentId] ??= []).push(t.finishedAt - t.startedAt)
  }
  const out: Partial<Record<AgentId, { ms: number; n: number }>> = {}
  for (const [id, list] of Object.entries(by) as [AgentId, number[]][]) {
    const recent = list.slice(-10).sort((a, b) => a - b)
    const mid = recent[Math.floor(recent.length / 2)]
    out[id] = { ms: mid, n: recent.length }
  }
  return out
}

/** 팀장에게 맡긴 전체 흐름: 처음 부탁부터 지금(또는 마지막 일 끝)까지 */
export function chainTime(t: Task, all: Task[], now: number) {
  const rootId = t.rootId ?? t.id
  const chain = all.filter((x) => (x.rootId ?? x.id) === rootId)
  if (chain.length < 2) return null
  const root = chain.find((x) => x.id === rootId)
  if (!root) return null
  const running = chain.some((x) => x.status === 'queued' || x.status === 'running')
  const end = running ? now : Math.max(...chain.map((x) => x.finishedAt ?? 0))
  return { ms: end - root.createdAt, count: chain.length, running }
}
