import { useSyncExternalStore } from 'react'
import type { ClassStage, ReviewBook, StudyFormula, StudyTerm } from './ai'

/*
 * 사서에게 시킨 노트 만들기 (예습 · 수업 중 · 복습)
 *   창(과목 서가 · 노트)을 닫거나 다른 층으로 가도 계속 만들고, 다 되면 초안을 여기 보관
 *   초안은 저장하거나 버릴 때까지 남음 (새로고침해도) — 저장은 여전히 허락받은 뒤
 *   만드는 중에 페이지를 닫으면 요청이 끊기므로 브라우저가 한 번 물어봄
 */

export type Draft = {
  stage: ClassStage
  title: string
  body: string
  reply: string
  skipped: string[]
  book?: ReviewBook
  terms?: StudyTerm[]
  formulas?: StudyFormula[]
}

export type Job = {
  courseId: string
  course: string
  week: number
  busy: ClassStage[]
  drafts: Draft[]
  tab: ClassStage | null
  msg: string
  /** 다 된 초안을 그 주차 화면에서 봤는지 (못 봤으면 도서관 어디서든 알림) */
  seen: boolean
}

const KEY = 'mvo-lib-drafts'
const subs = new Set<() => void>()
const open = new Map<string, number>() // 지금 화면에 떠 있는 주차 (key → 개수)

export const jobKey = (courseId: string, week: number) => `${courseId}:${week}`

function load(): Record<string, Job> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}') as Record<string, Job>
    for (const j of Object.values(raw)) {
      // 만드는 중에 페이지가 닫혔으면 그 요청은 끊김
      if (j.busy?.length) j.msg = `페이지를 닫아서 만들던 ${j.busy.length}개가 멈췄어요 — 다시 만들어 주세요.`
      j.busy = []
    }
    return raw
  } catch {
    return {}
  }
}

let jobs: Record<string, Job> = load()

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(jobs))
  } catch {
    // 저장 공간이 가득 차면 화면에만 남김
  }
}

function emit() {
  save()
  subs.forEach((f) => f())
}

const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f))

export function patchJob(key: string, meta: Pick<Job, 'courseId' | 'course' | 'week'>, fn: (j: Job) => Partial<Job>) {
  const cur = jobs[key] ?? { ...meta, busy: [], drafts: [], tab: null, msg: '', seen: true }
  const next = { ...cur, ...fn(cur) }
  const empty = !next.busy.length && !next.drafts.length && !next.msg
  const { [key]: _drop, ...rest } = jobs
  void _drop
  jobs = empty ? rest : { ...jobs, [key]: next }
  emit()
}

export function useJob(key: string): Job | undefined {
  return useSyncExternalStore(subscribe, () => jobs[key])
}

export function useJobs(): Record<string, Job> {
  return useSyncExternalStore(subscribe, () => jobs)
}

/** 그 주차 화면이 떠 있는 동안 (다 된 초안을 바로 본 것으로) */
export function watchJob(key: string) {
  open.set(key, (open.get(key) ?? 0) + 1)
  if (jobs[key] && !jobs[key].seen) jobs = { ...jobs, [key]: { ...jobs[key], seen: true } }
  emit()
  return () => {
    const n = (open.get(key) ?? 1) - 1
    if (n > 0) open.set(key, n)
    else open.delete(key)
    emit()
  }
}

/** 그 주차 화면이 지금 떠 있나 (알림을 겹쳐 띄우지 않게) */
export const isWatched = (key: string) => open.has(key)

/** 여러 단계를 동시에 — 화면이 사라져도 끝까지 (결과는 이 보관함으로) */
export async function runJob(key: string, meta: Pick<Job, 'courseId' | 'course' | 'week'>, list: ClassStage[], build: (s: ClassStage) => Promise<Draft | string>, order: ClassStage[], name: (s: ClassStage) => string) {
  patchJob(key, meta, (j) => ({ busy: [...new Set([...j.busy, ...list])], msg: '' }))
  const res = await Promise.all(
    list.map(async (s) => {
      let d: Draft | string
      try {
        d = await build(s)
      } catch (e) {
        d = e instanceof Error ? e.message : '알 수 없는 문제가 생겼어요.'
      }
      // 하나 끝날 때마다 바로 보이게
      patchJob(key, meta, (j) => ({
        busy: j.busy.filter((x) => x !== s),
        ...(typeof d === 'string'
          ? {}
          : {
              drafts: [...j.drafts.filter((x) => x.stage !== s), d].sort((a, b) => order.indexOf(a.stage) - order.indexOf(b.stage)),
              tab: j.tab && j.drafts.some((x) => x.stage === j.tab) ? j.tab : s,
              seen: open.has(key),
            }),
      }))
      return d
    }),
  )
  const fail = list.filter((_, i) => typeof res[i] === 'string')
  if (fail.length) patchJob(key, meta, () => ({ msg: `${withObj(fail.map(name).join(' · '))} 만들지 못했어요. ${res.find((d) => typeof d === 'string')}` }))
}

/** 이름 끝 글자에 받침이 있으면 '을', 없으면 '를' */
export function withObj(names: string) {
  const c = names.charCodeAt(names.length - 1) - 0xac00
  return `${names}${c >= 0 && c < 11172 && c % 28 ? '을' : '를'}`
}

// 만드는 중에 페이지를 닫으려 하면 한 번 물어봄
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', (e) => {
    if (Object.values(jobs).some((j) => j.busy.length)) e.preventDefault()
  })
}

/* 알림에서 "보기"를 누르면 그 주차를 열도록 */
const want = new Map<string, { week: number; seq: number }>()
let seq = 0
export function wantWeek(courseId: string, week: number) {
  want.set(courseId, { week, seq: ++seq })
  emit()
}
export function useWantWeek(courseId: string) {
  return useSyncExternalStore(subscribe, () => want.get(courseId))
}

/** 주차 단추에 표시할 상태: 만드는 중 · 초안 있음 */
export function useWeekJobState(courseId: string) {
  const all = useJobs()
  return (w: number) => {
    const j = all[jobKey(courseId, w)]
    return j?.busy.length ? 'busy' : j?.drafts.length ? 'draft' : ''
  }
}
