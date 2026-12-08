import raw from '../../docs/plan/floors.json'
import img1F from '../../docs/plan/floors/original/1F.webp'
import img2F from '../../docs/plan/floors/original/2F.webp'
import img3F from '../../docs/plan/floors/original/3F.webp'
import img4F from '../../docs/plan/floors/original/4F.webp'
import img5F from '../../docs/plan/floors/original/5F.webp'
import img6F from '../../docs/plan/floors/original/6F.webp'
import img7F from '../../docs/plan/floors/original/7F.webp'
import img8F from '../../docs/plan/floors/original/8F.webp'

/*
 * 층 · 섹션 설정 — 원본은 docs/plan/floors.json (기획서와 같은 파일)
 * 층을 추가하려면 floors.json 에 한 줄 + 이미지 한 장을 넣으면 된다.
 */

export type WindowType = '대화' | '체크리스트' | '목록' | '문서' | '카드 덱' | '벽' | '달력 · 타임라인' | '갤러리' | '보드' | '문장 연습' | '슬랭' | '프로젝트'

export interface Section {
  key: string
  name: string
  icon: string
  x: number
  y: number
  side?: 'left' | 'right'
  window: WindowType
  zoom?: number
}

export interface Glass {
  mode: 'light' | 'dark'
  /** frost: 흐린 유리 + 크림색 테두리 · 가장자리 빛 · 크림색 알약 버튼 (3F · 8F) */
  style?: 'frost'
  background: string
  text: string
  highlight: string
  /** 강조색 위 글자색 (없으면 강조색 밝기로 자동) */
  onHighlight?: string
  myBubble?: string
}

export interface Floor {
  id: string
  name: string
  main: string
  accent: string
  sections: Section[]
  glass: Glass
  image: string
}

/** 층 이미지 원본 크기 (핀 좌표 기준) */
export const IMAGE_W = 1672
export const IMAGE_H = 941

const IMAGES: Record<string, string> = { '1F': img1F, '2F': img2F, '3F': img3F, '4F': img4F, '5F': img5F, '6F': img6F, '7F': img7F, '8F': img8F }

export const FLOORS: Floor[] = (raw as Omit<Floor, 'image'>[]).map((f) => ({ ...f, image: IMAGES[f.id] ?? '' }))

export const floorById = (id: string) => FLOORS.find((f) => f.id === id) ?? FLOORS[0]
export const sectionOf = (floorId: string, key: string) => floorById(floorId).sections.find((s) => s.key === key)

/** "2F 강의실 › 수업 후 · 복습" */
/** 핀 없는 1F 캘린더 칸 (planner.ts) */
const HIDDEN: Record<string, string> = { schedule: '캘린더 › 일정', tasks: '캘린더 › 할 일' }

export function placeLabel(floorId: string, key: string) {
  const f = floorById(floorId)
  const s = sectionOf(floorId, key)
  const hidden = floorId === '1F' ? HIDDEN[key] : undefined
  return `${f.id} ${f.name}${s ? ` › ${s.name}` : hidden ? ` › ${hidden}` : ''}`
}

/** 모든 섹션 (위치 바꾸기 목록용) */
export const ALL_PLACES = FLOORS.flatMap((f) => f.sections.map((s) => ({ floor: f.id, section: s.key, label: placeLabel(f.id, s.key) })))
