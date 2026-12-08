import { today } from '../lib/storage'
import type { Item, NewItem } from './store'

/*
 * 1F 일정 · 할 일 (캘린더) — 핀 없는 숨은 섹션 두 개에 저장
 *   1F schedule  일정: date · fields.start/end (HH:MM) · fields.weekly ('1') · fields.until · fields.where · group(과목 · 묶음)
 *   1F tasks     할 일: due · fields.kind ('과제' | '할 일') · group · status '완료'
 *   일정 fields.kind: '수업' | '퀴즈' | '시험' | '' — 2F 강의실 캘린더는 수업 · 퀴즈 · 시험 · 과제만 보여 줌
 */

export const SCHEDULE = 'schedule'
export const TASKS = 'tasks'
export const PLANNER_SECTIONS: Record<string, string> = { [SCHEDULE]: '일정', [TASKS]: '할 일' }

export const isEvent = (it: Item) => it.floor === '1F' && it.section === SCHEDULE
export const isTask = (it: Item) => it.floor === '1F' && it.section === TASKS
export const isDone = (it: Item) => it.status === '완료'

const weekday = (d: string) => new Date(d + 'T00:00:00').getDay()

/** 그 날에 있는 일정인지 (매주 반복 포함) */
export function occursOn(it: Item, d: string) {
  if (!it.date) return false
  if (it.date === d) return true
  const f = it.fields ?? {}
  if (f.weekly !== '1' || d < it.date) return false
  if (f.until && d > f.until) return false
  if (f.skip?.split(',').includes(d)) return false
  return weekday(d) === weekday(it.date)
}

/** 시간 순 (하루 종일 먼저) */
export const byTime = (a: Item, b: Item) => (a.fields?.start ?? '').localeCompare(b.fields?.start ?? '') || a.title.localeCompare(b.title)

export function eventsOn(items: Item[], d: string) {
  return items.filter((it) => isEvent(it) && occursOn(it, d)).sort(byTime)
}

/** "13:30" → "오후 1:30" */
export function fmtTime(t?: string) {
  if (!t) return ''
  const [h, m] = t.split(':').map(Number)
  if (Number.isNaN(h)) return t
  return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${String(m || 0).padStart(2, '0')}`
}

export const toMin = (t?: string) => {
  if (!t) return NaN
  const [h, m] = t.split(':').map(Number)
  return h * 60 + (m || 0)
}

/** "월 · 수 11:30–12:45" 처럼 수업 시간 요약 */
export function meetingSummary(evs: Item[]) {
  const byTime = new Map<string, Set<number>>()
  for (const e of evs) {
    const k = `${fmtTime(e.fields?.start)}${e.fields?.end ? `–${fmtTime(e.fields.end)}` : ''}`
    if (!byTime.has(k)) byTime.set(k, new Set())
    if (e.date) byTime.get(k)!.add(weekday(e.date))
  }
  return [...byTime.entries()].map(([t, ds]) => `${[...ds].sort().map((d) => DOW[d]).join('·')} ${t}`).join(' / ')
}

/** 묶음(과목)마다 같은 색 */
// 빨강(퀴즈 · 시험) · 주황(과제)과 헷갈리지 않는 색만
const COLORS = ['#7FB3E8', '#9ED8A8', '#B99BE8', '#7FD6D0', '#E8C77F', '#A9C5F2', '#C3E39B', '#D9B8F0']
export const EXAM_RED = '#F2545B'
export const TASK_ORANGE = '#F39237'
export const EVENT_KINDS = ['수업', '퀴즈', '시험'] as const
export const kindOf = (it: Item) => it.fields?.kind ?? ''
export const isExam = (it: Item) => isEvent(it) && (kindOf(it) === '퀴즈' || kindOf(it) === '시험')
export const isAssignment = (it: Item) => isTask(it) && kindOf(it) === '과제'
/** 2F 강의실 캘린더에 보일 것 */
export const isClassItem = (it: Item) => (isEvent(it) && (EVENT_KINDS as readonly string[]).includes(kindOf(it))) || isAssignment(it)
export const eventColor = (it: Item) => (isExam(it) ? EXAM_RED : colorFor(it.group))
export const taskColor = (it: Item) => (isAssignment(it) ? TASK_ORANGE : colorFor(it.group))
export function colorFor(group?: string) {
  if (!group) return '#C9A24A'
  let h = 0
  for (const c of group) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return COLORS[h % COLORS.length]
}

export const DOW = ['일', '월', '화', '수', '목', '금', '토']
export const dowOf = (d: string) => DOW[weekday(d)]

/** 마감 상태 */
export function dueLabel(due?: string) {
  if (!due) return ''
  const t = today()
  const days = Math.round((new Date(due + 'T00:00:00').getTime() - new Date(t + 'T00:00:00').getTime()) / 86400000)
  if (days < 0) return `${-days}일 지남`
  if (days === 0) return '오늘 마감'
  if (days === 1) return '내일 마감'
  return `D-${days}`
}

export function newEvent(p: { title: string; date: string; start?: string; end?: string; weekly?: boolean; until?: string; where?: string; group?: string; kind?: string }): NewItem {
  const fields: Record<string, string> = {}
  if (p.kind && (EVENT_KINDS as readonly string[]).includes(p.kind)) fields.kind = p.kind
  if (p.start) fields.start = p.start
  if (p.end) fields.end = p.end
  if (p.weekly) fields.weekly = '1'
  if (p.until) fields.until = p.until
  if (p.where) fields.where = p.where
  return { floor: '1F', section: SCHEDULE, title: p.title, body: '', date: p.date, fields, ...(p.group ? { group: p.group } : {}) }
}

export function newTask(p: { title: string; due?: string; kind?: string; group?: string; note?: string }): NewItem {
  return { floor: '1F', section: TASKS, title: p.title, body: p.note ?? '', status: '할 일', fields: { kind: p.kind === '과제' ? '과제' : '할 일' }, ...(p.due ? { due: p.due } : {}), ...(p.group ? { group: p.group } : {}) }
}
