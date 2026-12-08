import { useState } from 'react'
import { sectionOf } from './floors'
import { useNav, type Item } from './store'

export const sectionName = (floor: string, key: string) => sectionOf(floor, key)?.name ?? key

/** 섹션 안 검색 */
export function matches(it: Item, q: string) {
  if (!q.trim()) return true
  const h = [it.title, it.body, it.source, it.group, ...Object.values(it.fields ?? {})].join(' ').toLowerCase()
  return q.toLowerCase().split(/\s+/).every((w) => h.includes(w))
}

/** 지금 보고 있는 항목 — 사서 칩 등으로 들어오면 그 항목을 연다 */
export function useSelected(list: Item[]) {
  const { focus } = useNav()
  const has = (id: string | null) => !!id && list.some((i) => i.id === id)
  const [sel, setSel] = useState<string | null>(() => (has(focus) ? focus : null))
  const [seen, setSeen] = useState(focus)
  if (focus !== seen) {
    setSeen(focus)
    if (has(focus)) setSel(focus)
  }
  const current = list.find((i) => i.id === sel) ?? null
  return [current, setSel] as const
}

/** 영어 읽어 주기 (브라우저 음성) */
export function speak(text: string, rate = 0.9) {
  if (!text || !('speechSynthesis' in window)) return
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'en-US'
  u.rate = rate
  speechSynthesis.speak(u)
}
