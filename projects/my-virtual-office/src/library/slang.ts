import type { SlangCard } from './ai'
import type { Item } from './store'
import { localDate } from '../lib/storage'

/* 3F 슬랭 사전 — 카드 읽기 · 말투 이름 · 4F 주간 리캡에 넣을 줄 */

export const TONE: Record<string, string> = {
  friendly: '누구에게나 무난',
  casual: '친구끼리',
  'very-casual': '아주 편한 사이 · 인터넷',
  rude: '무례할 수 있음',
  offensive: '쓰지 않기',
}

export function parseSlang(it: Item): SlangCard | null {
  try {
    const c = JSON.parse(it.fields?.card ?? '') as SlangCard
    return c && typeof c.term === 'string' ? c : null
  } catch {
    return null
  }
}

/** 그 주(월요일부터 7일)에 저장한 슬랭 → 리캡 글 몇 줄 (없으면 빈 배열) */
export function slangRecapLines(items: Item[], week: string) {
  const end = new Date(week + 'T00:00:00')
  end.setDate(end.getDate() + 7)
  const endS = localDate(end)
  const list = items
    .filter((it) => it.floor === '3F' && it.section === 'slang')
    .filter((it) => {
      const d = (it.date ?? it.createdAt).slice(0, 10)
      return d >= week && d < endS
    })
    .sort((a, b) => (a.date ?? a.createdAt).localeCompare(b.date ?? b.createdAt))
  if (!list.length) return []
  const lines = ['', `■ 이번 주 슬랭 (${list.length})`]
  for (const it of list) {
    const c = parseSlang(it)
    const ko = c?.ko || it.fields?.ko || ''
    lines.push(`  · ${it.fields?.star === '1' ? '★ ' : ''}${it.title}${ko ? ` — ${ko}` : ''}${c ? ` (${TONE[c.tone] ?? ''})` : ''}`)
    if (c?.meaning) lines.push(`      ${c.meaning.split(/(?<=[.!?。])\s/)[0]}`)
    const ex = c?.examples[0]
    if (ex) lines.push(`      예) ${ex.slang}`, `      표준) ${ex.standard}`)
  }
  return lines
}

/** 사서 없이 바로 저장하는 빈 슬랭 카드 (단어장처럼 — 칸은 직접 채움) */
export const blankSlang = (term: string): SlangCard => ({
  term,
  meaning: '',
  ko: '',
  koNote: '',
  when: '',
  tone: 'casual',
  caution: '',
  origin: '',
  examples: [],
  mine: { slang: '', ok: true, fix: '', standard: '', ko: '' },
  related: [],
})

/** 카드에서 아직 비어 있는 칸 (사서에게 채워 달라고 할 칸) */
export const emptySlang = (c: SlangCard) => {
  const keys: (keyof SlangCard)[] = []
  for (const k of ['meaning', 'ko', 'when', 'origin', 'caution', 'koNote'] as const) if (!c[k].trim()) keys.push(k)
  if (!c.examples.some((e) => e.slang.trim())) keys.push('examples')
  if (!c.related.length) keys.push('related')
  return keys
}

/** 카드 → 슬랭 항목 칸 (제목 · 본문 · 말투 태그 · 리캡용 한국어) */
export const slangPatch = (it: Item, c: SlangCard) => ({
  title: c.term,
  body: c.meaning,
  tags: [c.tone],
  fields: { ...it.fields, ko: c.ko, card: JSON.stringify(c) },
})
