import { useLocalState } from '../../lib/storage'
import { RAINBOW } from '../../scenes/roomThemes'

/* 챌린지 데이터: 올해 목표(비전 보드) + 월별 체크리스트
 * 월별 항목을 올해 목표에 연결하면, 체크할 때 그 양만큼 올해 목표에 누적됨.
 * 예) 이번 달 "책 1권 읽기"(+1권) 체크 → 올해 "책 15권 읽기" 1/15 = 6.7% */

export interface YearGoal {
  id: string
  title: string
  target: number
  unit: string
  /** 현재 현황 메모 */
  note: string
  color: string
}

export interface MonthTask {
  id: string
  /** 'YYYY-MM' */
  month: string
  title: string
  goalId: string | null
  /** 체크 시 목표에 더해지는 양 */
  amount: number
  done: boolean
}

export interface ChallengeData {
  year: number
  vision: string
  goals: YearGoal[]
  tasks: MonthTask[]
  monthNotes: Record<string, string>
}

const STORAGE_KEY = 'mvo-challenge-v1'

export const uid = () => Math.random().toString(36).slice(2, 10)

export function monthKey(year: number, month: number) {
  return `${year}-${String(month).padStart(2, '0')}`
}

function seedData(): ChallengeData {
  const now = new Date()
  const year = now.getFullYear()
  const m = monthKey(year, now.getMonth() + 1)
  return {
    year,
    vision: '꾸준히 읽고, 만들고, 기록하는 한 해',
    goals: [
      { id: 'books', title: '책 읽기', target: 15, unit: '권', note: '', color: RAINBOW[0] },
      { id: 'workout', title: '운동하기', target: 120, unit: '회', note: '', color: RAINBOW[1] },
      { id: 'blog', title: '개발 블로그 글', target: 24, unit: '개', note: '', color: RAINBOW[3] },
      { id: 'project', title: '사이드 프로젝트 완성', target: 3, unit: '개', note: 'My Virtual Office 진행 중', color: RAINBOW[4] },
      { id: 'words', title: '영어 단어', target: 1000, unit: '개', note: '', color: RAINBOW[6] },
    ],
    tasks: [
      { id: uid(), month: m, title: '책 1권 읽기', goalId: 'books', amount: 1, done: false },
      { id: uid(), month: m, title: '운동 10회', goalId: 'workout', amount: 10, done: false },
      { id: uid(), month: m, title: '블로그 글 2개 쓰기', goalId: 'blog', amount: 2, done: false },
      { id: uid(), month: m, title: '영어 단어 100개', goalId: 'words', amount: 100, done: false },
      { id: uid(), month: m, title: '책상 정리하기', goalId: null, amount: 0, done: false },
    ],
    monthNotes: {},
  }
}

function load(): ChallengeData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return JSON.parse(raw) as ChallengeData
  } catch {
    /* 저장소를 쓸 수 없으면 기본값 */
  }
  return seedData()
}

export function useChallengeData() {
  // 내 계정에 저장되는 저장소를 씀 (다른 기기에서도 같은 챌린지)
  return useLocalState<ChallengeData>(STORAGE_KEY, load)
}

/** 올해 목표의 누적량과 달성률(%) */
export function goalProgress(data: ChallengeData, goal: YearGoal) {
  const done = data.tasks
    .filter((t) => t.done && t.goalId === goal.id && t.month.startsWith(`${data.year}-`))
    .reduce((sum, t) => sum + t.amount, 0)
  const pct = goal.target > 0 ? Math.min(100, (done / goal.target) * 100) : 0
  return { done, pct }
}

export function monthProgress(data: ChallengeData, month: string) {
  const list = data.tasks.filter((t) => t.month === month)
  const done = list.filter((t) => t.done).length
  return { total: list.length, done, pct: list.length ? (done / list.length) * 100 : 0 }
}

export function yearProgress(data: ChallengeData) {
  if (!data.goals.length) return 0
  return data.goals.reduce((s, g) => s + goalProgress(data, g).pct, 0) / data.goals.length
}
