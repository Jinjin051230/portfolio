import type { FileMeta } from '../lib/storage'
import type { Item } from './store'
import type { ClassStage } from './ai'

/*
 * 2F 수업 노트 — 과목 · 주차 · 자료 이어 주기
 * 주차 자료: 과목(2F courses) 항목의 files 에 두고, 어느 주차인지는 fields.materials = {"파일 id": 주차} (JSON)
 */

export const STAGES: { key: ClassStage; name: string; make: string }[] = [
  { key: 'before', name: '예습', make: '예습 만들기' },
  { key: 'during', name: '수업 중 노트', make: '수업 노트 만들기' },
  { key: 'after', name: '복습', make: '복습 만들기' },
]

/** 사서 없이 만들 때 쓰는 틀 (문서 창 "새로 쓰기"와 같음) */
export const TEMPLATE: Record<string, string> = {
  before: '■ 이번 주 한눈에\n\n■ 배울 내용 개요\n1. \n  1-1. \n\n■ 핵심 용어 (→ 3F 단어장)\n\n■ 수업에서 확인할 질문\n1.\n2.\n3.\n',
  during: '',
  after: '■ 필기 정리\n\n■ ★ 모르는 것 풀이\n\n■ 연습 문제 · 오답\n',
}
export const DURING_SKELETON = '■ 필기\n- \n💬 \n\n■ ★ 모르는 것 (줄 앞에 ★)\n💬 \n\n■ 교수님이 강조한 것\n💬 \n'

export function weekMap(course: Item): Record<string, number> {
  try {
    const m = JSON.parse(course.fields?.materials || '{}')
    return m && typeof m === 'object' ? m : {}
  } catch {
    return {}
  }
}

export const weekFiles = (course: Item, week: number): FileMeta[] => {
  const m = weekMap(course)
  return (course.files ?? []).filter((f) => m[f.id] === week)
}
/** 주차가 안 정해진 과목 파일 (강의 계획서 · 교재 등) */
export const generalFiles = (course: Item): FileMeta[] => {
  const m = weekMap(course)
  return (course.files ?? []).filter((f) => !m[f.id])
}

export function classNote(items: Item[], course: string, week: number, stage: ClassStage) {
  return items.find((it) => it.floor === '2F' && it.section === stage && it.group === course && it.week === week)
}

/** 계획서가 만든 예습 제목 "과목 3주차 · 주제" → 주제 */
export function weekTopic(items: Item[], course: string, week: number) {
  const b = classNote(items, course, week, 'before')
  if (!b) return ''
  if (b.fields?.topic) return b.fields.topic
  const names = new Set(STAGES.map((x) => x.name))
  return b.title.split(' · ').slice(1).filter((p) => !names.has(p.trim())).join(' · ')
}

export function weekCount(items: Item[], course: Item) {
  const n = Number(course.fields?.weeks)
  if (n > 0) return Math.min(n, 30)
  const weeks = [
    ...items.filter((it) => it.floor === '2F' && it.group === course.title && it.week).map((it) => it.week!),
    ...Object.values(weekMap(course)),
  ]
  return Math.max(16, ...weeks)
}
