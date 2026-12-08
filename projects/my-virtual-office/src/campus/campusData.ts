import { roomThemes, softTone } from '../scenes/roomThemes'
import type { RoomId } from '../scenes/roomThemes'

/*
 * My Virtual Office Campus
 * 중앙 Main Hub + 기능별 건물 5개(Zone) + 22개 Room
 * 모든 건물은 같은 건축 언어(클레이 + 유리, 둥근 모서리, 개방형 복층)를 쓰고, 구역 색은 포인트로만 씀
 */

export type ZoneId = 'study' | 'work' | 'personal' | 'communication' | 'life'

export interface ZonePalette {
  /** 메인 포인트 색 */
  main: string
  /** 두 번째 포인트 색 */
  accent: string
  /** 아주 옅은 바탕 */
  soft: string
  /** 유리 색조 */
  glass: string
  /** 은은한 발광 */
  glow: string
}

export interface Zone {
  id: ZoneId
  name: string
  /** 한 줄 소개 */
  tagline: string
  /** 우측 패널 설명 */
  description: string
  activities: string[]
  palette: ZonePalette
  /** 1층 · 2층 방 (왼쪽부터) */
  floors: RoomId[][]
  /** 캠퍼스에서의 자리 (화면 기준: x 오른쪽, y 안쪽) */
  spot: [number, number]
}

export const ZONES: Zone[] = [
  {
    id: 'study',
    name: 'Study & Knowledge',
    tagline: '학습, 연구, 탐구, 기록을 위한 지식 공간',
    description: '공부, 연구, 독서, 글쓰기를 통해 지식을 확장하고 깊이 있는 학습을 할 수 있는 구역입니다.',
    activities: ['학습 및 시험 준비', '자료 조사 및 연구', '독서 및 지식 확장', '글쓰기 및 기록', '집중 학습 (Deep Focus)'],
    palette: { main: '#F29BC2', accent: '#C3A4F0', soft: '#FBE1EE', glass: '#F7C9E0', glow: '#FFD0E4' },
    floors: [
      ['studyM', 'study', 'library'],
      ['research', 'writing', 'focus'],
    ],
    spot: [-1.05, 0.55],
  },
  {
    id: 'work',
    name: 'Work & Technology',
    tagline: '프로젝트, 데이터, 제작, 협업을 위한 실무 공간',
    description: '데이터 분석, 프로젝트 수행, 제작과 창작 등 실질적인 작업을 진행하는 실무 중심 구역입니다.',
    activities: ['프로젝트 기획 및 실행', '데이터 분석 및 시각화', '금융 · 자산 관리', '제작 및 실험 (Maker)', '아이디어 창작 및 디자인'],
    palette: { main: '#8EA9F2', accent: '#B9B2EE', soft: '#E3E8FB', glass: '#C9D5FA', glow: '#CFE0FF' },
    floors: [
      ['dataLab', 'project', 'maker'],
      ['creative', 'finance'],
    ],
    spot: [1.05, 0.5],
  },
  {
    id: 'personal',
    name: 'Personal Development',
    tagline: '성장, 목표, 전략, 도전을 위한 자기계발 공간',
    description: '목표 달성부터 진로 설계, 전략 수립, 회고까지 꾸준한 성장을 돕는 구역입니다.',
    activities: ['목표 관리 및 성취 기록', '진로 탐색 및 커리어 설계', '전략 수립 및 계획 실행', '도전 과제 참여', '회고 및 성장 기록'],
    palette: { main: '#EDC37A', accent: '#E3A95C', soft: '#FBEFD8', glass: '#F7E2B8', glow: '#FFE0A0' },
    floors: [
      ['challenge', 'career', 'strategy'],
      ['accomplish', 'reflection'],
    ],
    spot: [0, 1.1],
  },
  {
    id: 'communication',
    name: 'Communication',
    tagline: '회의, 발표, 협업, 교류를 위한 소통 공간',
    description: '회의, 발표, 협업, 그리고 방문자와의 교류를 통해 아이디어를 공유하는 구역입니다.',
    activities: ['팀 회의 및 의사결정', '발표 및 피드백', '외부 방문자와의 교류'],
    palette: { main: '#D79BE6', accent: '#A984EC', soft: '#F3E0F8', glass: '#E6CDF5', glow: '#EED1FF' },
    floors: [['meeting', 'presentation'], ['visit']],
    spot: [0.95, -0.62],
  },
  {
    id: 'life',
    name: 'Life & Wellness',
    tagline: '휴식, 회복, 웰빙을 위한 라이프 공간',
    description: '휴식과 회복, 묵상, 그리고 몸과 마음의 균형을 돌보는 구역입니다.',
    activities: ['휴식 및 리프레시', '묵상 및 QT', '건강 관리 및 웰빙 습관'],
    palette: { main: '#9FD39A', accent: '#E8D49A', soft: '#E9F5DF', glass: '#CDEBC8', glow: '#E6F7CF' },
    floors: [['lounge', 'wellness'], ['qt']],
    spot: [-0.95, -0.62],
  },
]

export const zoneById = (id: ZoneId) => ZONES.find((z) => z.id === id) as Zone
export const zoneOfRoom = (room: RoomId): Zone => ZONES.find((z) => z.floors.some((f) => f.includes(room))) ?? ZONES[0]
export const ALL_ROOMS: RoomId[] = ZONES.flatMap((z) => z.floors.flat())

/* ---------------- 하나의 파스텔 세계: 공통 재료 ---------------- */

export const WORLD = {
  // 참고 이미지: 라벤더 · 핑크빛 바닥, 따뜻한 크림 클레이, 선명한 연두 잎, 진한 벚꽃 분홍
  ground: '#E7D5E0',
  plaza: '#F7E4EE',
  paving: '#E8CFDC',
  clay: '#FFF4EE',
  clayShade: '#F3DCE2',
  wood: '#EBC594',
  floor: '#EDCB9A',
  stair: '#FFF9F6',
  grass: '#9BCB69',
  leaf: '#78B64E',
  leafLight: '#B8DC84',
  blossom: '#F28EB7',
  blossomLight: '#FCD3E2',
  water: '#BFE6FB',
  crystal: '#D6C2FF',
  glowWarm: '#FFD58C',
}

/**
 * 방마다 색을 따로 칠하지 않고, 구역 팔레트로 통일 (이름은 그대로)
 * — 3D 가구의 포인트 색과 작업 패널의 강조색이 모두 구역 색을 따라감
 */
export function applyCampusPalette() {
  ZONES.forEach((z) => {
    z.floors.flat().forEach((id, i) => {
      const t = roomThemes[id]
      const p = z.palette
      const primary = i % 2 === 0 ? p.main : p.accent
      Object.assign(t, {
        primary,
        secondary: p.soft,
        accent: softTone(p.main, 0.25, '#5A4A55'),
        floor: WORLD.floor,
        wall: softTone(p.soft, 0.3, WORLD.clay),
        furniture: softTone(primary, 0.5, WORLD.clay),
        lighting: '#FFE2B8',
        base: softTone(p.main, 0.3, '#8A7A80'),
        glow: p.glow,
        plate: softTone(p.main, 0.6, WORLD.clay),
      })
    })
  })
}
applyCampusPalette()

/* ---------------- 건축 치수 (모든 건물 공통) ---------------- */

export const ARCH = {
  /** 방 한 칸 (기존 가구 좌표계와 같음) */
  cell: 5.5,
  gap: 0.2,
  wallH: 3.3,
  slab: 0.42,
  plinth: 0.6,
  stairBay: 2.6,
  margin: 0.5,
  backWall: 0.25,
  frontLip: 2.25,
}
export const FLOOR_H = ARCH.wallH + ARCH.slab

export function buildingSize(z: Zone) {
  const cols = Math.max(...z.floors.map((f) => f.length))
  const width = cols * ARCH.cell + (cols - 1) * ARCH.gap + ARCH.stairBay + ARCH.margin * 2
  const depth = ARCH.cell + ARCH.backWall + ARCH.frontLip
  // 양 끝이 둥근 유리 반원통이라 바깥 폭은 깊이만큼 더 넓음
  return { cols, width, depth, outerWidth: width + depth, height: ARCH.plinth + FLOOR_H * z.floors.length }
}
/** 건물 깊이의 가운데 (뒷벽 ~ 앞 가장자리) */
export const DEPTH_CENTER = (ARCH.frontLip - ARCH.backWall) / 2

/** 건물 안 방 칸의 위치 (건물 좌표, 바닥 중심) */
export function cellLocal(z: Zone, floor: number, col: number): [number, number, number] {
  const { width } = buildingSize(z)
  const x0 = -width / 2 + ARCH.margin + ARCH.cell / 2
  return [x0 + col * (ARCH.cell + ARCH.gap), ARCH.plinth + floor * FLOOR_H, 0]
}

/* ---------------- 캠퍼스 배치 ---------------- */

/** 화면 기준 방향 (아이소메트릭 카메라에서 오른쪽 / 안쪽) */
const RIGHT: [number, number] = [Math.SQRT1_2, -Math.SQRT1_2]
const AWAY: [number, number] = [-Math.SQRT1_2, -Math.SQRT1_2]
export const CAMPUS_R = 25
/** 모든 건물이 카메라 쪽을 보도록 (앞면이 열린 단면) */
export const BUILDING_ROT = Math.PI / 4
/** 건물마다 살짝 비틀어 3/4 각도로 보이게 (둥근 지붕 · 유리 옆면이 보임) */
export const rotOf = (z: Zone) => BUILDING_ROT - Math.sign(z.spot[0]) * 0.42 * Math.min(1, Math.abs(z.spot[0]))

export function screenToWorld(sx: number, sy: number, r = CAMPUS_R): [number, number] {
  return [(RIGHT[0] * sx + AWAY[0] * sy) * r, (RIGHT[1] * sx + AWAY[1] * sy) * r]
}

export function zonePosition(z: Zone): [number, number, number] {
  const [x, zz] = screenToWorld(z.spot[0], z.spot[1])
  return [x, 0, zz]
}

/** 건물 좌표 → 월드 좌표 */
export function toWorld(z: Zone, local: [number, number, number]): [number, number, number] {
  const [px, , pz] = zonePosition(z)
  const r = rotOf(z)
  const c = Math.cos(r)
  const s = Math.sin(r)
  return [px + local[0] * c + local[2] * s, local[1], pz - local[0] * s + local[2] * c]
}

export interface RoomPlace {
  id: RoomId
  zone: ZoneId
  floor: number
  col: number
  local: [number, number, number]
  world: [number, number, number]
}

export const ROOM_PLACES: RoomPlace[] = ZONES.flatMap((z) =>
  z.floors.flatMap((ids, floor) =>
    ids.map((id, col) => {
      const local = cellLocal(z, floor, col)
      return { id, zone: z.id, floor, col, local, world: toWorld(z, local) }
    }),
  ),
)
export const placeOf = (id: RoomId) => ROOM_PLACES.find((p) => p.id === id) as RoomPlace
