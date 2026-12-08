import { useSyncExternalStore } from 'react'
import { parseBook, parseList, type ReviewBook, type StudyFormula, type StudyTerm } from './ai'
import type { Item } from './store'

/*
 * 2F 스터디 기록 — 문제 O/X, 카드 "알아요 / 다시"
 *   이 기기에만 (localStorage) — 화면을 닫아도 남음
 */

type Rec = { rec: Record<string, 0 | 1>; known: string[]; again: string[] }
const KEY = 'mvo-study'
const subs = new Set<() => void>()

function load(): Rec {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}')
    return { rec: v.rec ?? {}, known: v.known ?? [], again: v.again ?? [] }
  } catch {
    return { rec: {}, known: [], again: [] }
  }
}
let data = load()

function set(next: Rec) {
  data = next
  try {
    localStorage.setItem(KEY, JSON.stringify(data))
  } catch {
    // 저장 공간이 가득 차면 화면에만
  }
  subs.forEach((f) => f())
}
const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f))

export const useStudy = () => useSyncExternalStore(subscribe, () => data)

export function grade(id: string, ok: boolean) {
  set({ ...data, rec: { ...data.rec, [id]: ok ? 1 : 0 } })
}
export function clearGrades(ids: string[]) {
  const rec = { ...data.rec }
  ids.forEach((id) => delete rec[id])
  set({ ...data, rec })
}
export function markCard(id: string, know: boolean) {
  const known = data.known.filter((x) => x !== id)
  const again = data.again.filter((x) => x !== id)
  set({ ...data, known: know ? [...known, id] : known, again: know ? again : [...again, id] })
}
export function clearCards(ids: string[]) {
  const drop = new Set(ids)
  set({ ...data, known: data.known.filter((x) => !drop.has(x)), again: data.again.filter((x) => !drop.has(x)) })
}

/* ---------- 한 주의 스터디 모으기 ---------- */

const same = (a?: string, b?: string) => (a ?? '').trim() === (b ?? '').trim()
export const weekNote = (items: Item[], group: string | undefined, week: number | undefined, section: string) =>
  week ? items.find((x) => x.floor === '2F' && x.section === section && same(x.group, group) && x.week === week) : undefined

export const noteTerms = (it?: Item) => parseList<StudyTerm>(it?.fields?.terms)
export const noteFormulas = (it?: Item) => parseList<StudyFormula>(it?.fields?.formulas)

/** 복습 책 용어 → 카드 모양 */
export const bookTerms = (b: ReviewBook | null): StudyTerm[] =>
  (b?.terms ?? []).map((t) => ({ en: t.en, ko: t.ko, sec: '', tag: t.tag, dk: t.def, de: '', use: t.meaning, ex: t.example, no: '', tip: t.tip }))

/** 이름이 같은 것은 한 번만 (앞쪽 우선) */
export function uniq<T>(list: T[], key: (x: T) => string) {
  const seen = new Set<string>()
  return list.filter((x) => {
    const k = key(x).trim().toLowerCase()
    if (!k || seen.has(k)) return false
    seen.add(k)
    return true
  })
}

/** 교재 절 번호 순서 ("0.2" < "5.1" < "10.1"), 번호가 없으면 뒤로 */
export function secOrder(a: string, b: string) {
  const n = (s: string) => s.match(/\d+/g)?.map(Number) ?? [Infinity]
  const x = n(a)
  const y = n(b)
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0)
    if (d) return d
  }
  return a.localeCompare(b)
}

/** 이 노트를 스터디 화면으로 보여 줄 것이 있나 */
export function hasStudy(it: Item, book: ReviewBook | null) {
  if (it.section === 'before') return noteTerms(it).length > 0
  if (it.section === 'during') return noteFormulas(it).length > 0
  return it.section === 'after' && !!book
}

/* ---------- 주차 스터디 파일 (용어 · 공식 · 복습 책) ---------- */

export type StudyPack = { terms: StudyTerm[]; formulas: StudyFormula[]; book: ReviewBook | null }

/** {terms, formulas, book} 또는 복습 책 하나 → 스터디 파일 (아니면 null) */
export function readPack(raw: unknown): StudyPack | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const book = parseBook(JSON.stringify(r.book ?? r))
  const terms = Array.isArray(r.terms) ? (r.terms as StudyTerm[]) : []
  const formulas = Array.isArray(r.formulas) ? (r.formulas as StudyFormula[]) : []
  return book || terms.length || formulas.length ? { terms, formulas, book } : null
}

/** 복습 책에 한국어 설명이 하나라도 있나 (슬라이드만 옮긴 책은 없음) */
export const hasKorean = (b: ReviewBook | null) => !!b && (b.sections.some((s) => s.explain.trim()) || !!b.summary?.trim())

/** 앱에 같이 들어 있는 주차 스터디 파일 (public/study) — 과목 코드(CS241) · 주차로 찾음 */
export async function bundledPack(course: string, week: number): Promise<StudyPack | null> {
  const code = course.replace(/\s+/g, '').toUpperCase()
  try {
    const list = (await (await fetch('/study/index.json')).json()) as { code: string; week: number; file: string }[]
    const hit = list.find((x) => x.week === week && code.includes(x.code.toUpperCase()))
    if (!hit) return null
    return readPack(await (await fetch(`/study/${hit.file}`)).json())
  } catch {
    return null
  }
}

/** 용어 → 예습 노트 글 */
export const termsText = (terms: StudyTerm[]) => ['■ 핵심 용어', ...terms.map((t) => `- ${t.en} (${t.ko}) — ${t.dk}`)].join('\n')
/** 공식 → 수업 중 노트 글 */
export const formulasText = (formulas: StudyFormula[]) => ['■ 이번 주 공식', ...formulas.map((x) => `- ${x.ko || x.name}: ${x.f}`), '💬 '].join('\n')
