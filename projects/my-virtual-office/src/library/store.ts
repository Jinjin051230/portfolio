import { createContext, useContext, useMemo } from 'react'
import { localDate, today, type FileMeta } from '../lib/storage'

/*
 * 도서관 기록 — 모든 층 · 섹션이 같은 "항목(Item)" 하나로 저장된다 (기획서 §6)
 * useLocalState('mvo-…') 를 쓰므로 로그인하면 계정에도 저장되고 다른 기기와 이어진다.
 */

export interface Version {
  at: string
  body: string
  files?: FileMeta[]
}

export interface Item {
  id: string
  floor: string
  section: string
  title: string
  body: string
  /** 받은 원문 (뉴스 · 말씀 · 공고 등) */
  source?: string
  /** 섹션별 추가 칸 (단어 카드 · 해결 기록 · 지원 정보 …) */
  fields?: Record<string, string>
  /** 묶음: 과목 · 분야 · 회사 */
  group?: string
  week?: number
  /** 보드의 칸 */
  status?: string
  /** 기록 날짜 / 일정 날짜 (YYYY-MM-DD) */
  date?: string
  due?: string
  tags?: string[]
  /** 벽에서 이어진 항목 */
  links?: string[]
  pos?: { x: number; y: number }
  versions?: Version[]
  files?: FileMeta[]
  review?: { next: string; step: number; level?: Level }
  final?: boolean
  /** 지운 표시 (다른 기기와 합칠 때 되살아나지 않게 잠시 남겨 둠 · 화면에는 안 보임) */
  deleted?: boolean
  createdAt: string
  updatedAt: string
}

export type Level = '모름' | '헷갈림' | '앎'
export type NewItem = Omit<Item, 'id' | 'createdAt' | 'updatedAt'>

export interface Settings {
  /** 일기를 사서 검색 · 리캡에 넣을지 (기본: 넣지 않음) */
  diaryForLibrarian: boolean
}

export interface Store {
  items: Item[]
  settings: Settings
  setSettings: (s: Settings) => void
  add: (item: NewItem) => Item
  addMany: (items: NewItem[]) => Item[]
  update: (id: string, patch: Partial<Item>) => void
  /** 여러 항목을 한 번에 고침 (단어장 가져오기처럼 많을 때) */
  updateMany: (patches: { id: string; patch: Partial<Item> }[]) => void
  remove: (id: string) => void
  review: (id: string, level: Level) => void
}

export const StoreCtx = createContext<Store | null>(null)

export const STEPS = [1, 3, 7, 14, 30]
export const addDays = (d: string, n: number) => {
  const t = new Date(d + 'T00:00:00')
  t.setDate(t.getDate() + n)
  return localDate(t)
}
/** 오늘 복습할지 */
export const isDue = (it: Item) => !!it.review && it.review.next <= today()

export function useLibrary() {
  const s = useContext(StoreCtx)
  if (!s) throw new Error('LibraryStore 밖에서 사용함')
  return s
}

/** 한 섹션의 항목들 (최근 것 먼저) */
export function useSectionItems(floor: string, section: string) {
  const { items } = useLibrary()
  return useMemo(() => items.filter((it) => it.floor === floor && it.section === section), [items, floor, section])
}

/** 화면 이동 (층 · 섹션 · 항목) */
export interface Nav {
  floor: string
  section: string | null
  focus: string | null
  go: (floor: string, section?: string | null, focus?: string | null) => void
}
export const NavCtx = createContext<Nav | null>(null)
export function useNav() {
  const n = useContext(NavCtx)
  if (!n) throw new Error('NavCtx 밖에서 사용함')
  return n
}

export const fmtDate = (iso?: string) => {
  if (!iso) return ''
  const d = new Date(iso.length === 10 ? iso + 'T00:00:00' : iso)
  return `${d.getMonth() + 1}월 ${d.getDate()}일`
}
