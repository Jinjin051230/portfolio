import type { RoomId } from './roomThemes'

/* ------------------------------------------------------------------
 * 떠 있는 파스텔 플레이트 구조 (아이소메트릭)
 * Lounge가 가운데 허브 — 모든 방문자는 Lounge에서 시작
 *
 *        Project(3.0)      Study(3.0)
 *                \\        /        \\
 *                Lounge(1.5)      Challenge(1.5)
 *                /        \\
 *        Meeting(0)      Creative(0)
 * ------------------------------------------------------------------ */

export const ROOM_SIZE: [number, number] = [5.5, 5.5]
export const WALL_THICKNESS = 0.18
export const WALL_HEIGHT = 2.8
export const PLATE_THICKNESS = 0.35
/** 왼쪽 벽은 뒤쪽부터 이 z까지만 (앞쪽은 열려 있음) */
export const LEFT_WALL_END = 1.7
export const START_ROOM: RoomId = 'lounge'

export interface DoorLayout {
  side: 'back' | 'left'
  /** 벽을 따라간 위치 (back: 방 기준 x, left: 방 기준 z) */
  at: number
  width: number
}

export interface RoomLayout {
  id: RoomId
  /** 방 내부 중심 (x, 0, z) */
  position: [number, number, number]
  size: [number, number]
  /** 바닥 높이 */
  elevation: number
  description: string
  doors: DoorLayout[]
}

const P = 8.6 // 방 중심 간 거리 (간격 3.1)

/** 격자 칸(i: 오른쪽, j: 앞쪽) → 위치 · 높이. 뒤·왼쪽일수록 높아짐 */
function cell(id: RoomId, i: number, j: number, description: string, doors: DoorLayout[] = []): RoomLayout {
  return { id, position: [i * P, 0, j * P], size: ROOM_SIZE, elevation: 1.5 - 1.5 * (i + j), description, doors }
}

export const roomLayouts: RoomLayout[] = [
  cell('lounge', 0, 0, 'Start here · People', [{ side: 'back', at: -0.5, width: 1.2 }, { side: 'left', at: -0.4, width: 1.2 }]),
  cell('accomplish', -2, -2, 'This year · what I achieved'),
  cell('focus', -1, -2, 'Pomodoro · one key task', [{ side: 'left', at: 0.6, width: 1.1 }]),
  cell('writing', -2, -1, 'Essays · drafts · final'),
  cell('studyM', -1, -1, 'Subjects · syllabus · plans', [{ side: 'back', at: 2.1, width: 1.0 }, { side: 'left', at: 1.2, width: 1.0 }]),
  cell('research', 0, -2, 'Papers · reading list · sources'),
  cell('study', 0, -1, 'Subjects · syllabus · plans', [{ side: 'left', at: 1.2, width: 1.0 }, { side: 'back', at: 2.1, width: 1.0 }]),
  cell('career', 1, -2, 'Resume · applications · interviews'),
  cell('strategy', 2, -2, 'Daily news · my arguments', [{ side: 'left', at: -0.7, width: 1.0 }]),
  cell('challenge', 1, -1, 'Goals · vision board', [{ side: 'left', at: 1, width: 1.1 }, { side: 'back', at: -0.5, width: 1.1 }]),
  cell('reflection', 2, -1, 'Daily review · insights', [{ side: 'left', at: -1.5, width: 1.0 }]),
  cell('dataLab', -2, 0, 'Python · R · SQL · experiments'),
  cell('project', -1, 0, 'Projects · boards · sites', [{ side: 'left', at: 2, width: 1.0 }]),
  cell('creative', 1, 0, 'Notes · interests · process', [{ side: 'left', at: -1, width: 1.1 }]),
  cell('finance', 2, 0, 'Markets · budget · spending', [{ side: 'left', at: 2, width: 1.0 }]),
  cell('maker', -2, 1, 'Prototypes · hardware · 3D print', [{ side: 'back', at: 0, width: 1.1 }]),
  cell('presentation', -1, 1, 'Slides · rehearsal · talks', [{ side: 'back', at: -0.7, width: 1.1 }]),
  cell('meeting', 0, 1, 'Team table & screen', [{ side: 'back', at: 2, width: 1.1 }]),
  cell('visit', 1, 1, 'Visit friends · who is online', [{ side: 'left', at: 1.5, width: 1.0 }]),
  cell('library', -2, 2, 'Books · ING / FINISH / WISH'),
  cell('qt', -1, 2, 'Daily Word · KO / EN · my words', [{ side: 'back', at: 0.5, width: 1.1 }, { side: 'left', at: -1.6, width: 1.0 }]),
  cell('wellness', 0, 2, 'Sleep · exercise · habits', [{ side: 'back', at: 0, width: 1.1 }]),
]

export type StairDirection = 'x+' | 'x-' | 'z+' | 'z-'

export interface StairLayout {
  id: string
  /** 위쪽 방 바닥 가장자리 (x, z) */
  top: [number, number]
  /** 올라가는 방향 */
  direction: StairDirection
  fromY: number
  toY: number
  width: number
  length: number
}

const E = ROOM_SIZE[0] / 2
const RUN = P - ROOM_SIZE[0] - WALL_THICKNESS

const stair = (id: string, top: [number, number], direction: StairDirection, toY: number, width = 1.0): StairLayout => ({
  id,
  top,
  direction,
  fromY: toY - 1.5,
  toY,
  width,
  length: RUN,
})

export const stairLayouts: StairLayout[] = [
  stair('accomplish-focus', [-2 * P + E, -2 * P + 0.6], 'x-', 7.5, 1.1),
  stair('study-lounge', [-0.5, -P + E], 'z-', 3, 1.1),
  stair('project-lounge', [-P + E, -0.4], 'x-', 3, 1.1),
  stair('lounge-creative', [E, -1], 'x-', 1.5),
  stair('lounge-meeting', [2, E], 'z-', 1.5),
  stair('study-challenge', [E, -P + 1], 'x-', 3),
  stair('studyM-study', [-P + E, -P + 1.2], 'x-', 4.5, 0.95),
  stair('dataLab-project', [-2 * P + E, 2], 'x-', 4.5),
  stair('research-study', [2.1, -2 * P + E], 'z-', 4.5),
  stair('focus-studyM', [-P + 2.1, -2 * P + E], 'z-', 6),
  stair('career-challenge', [P - 0.5, -2 * P + E], 'z-', 3),
  stair('challenge-reflection', [P + E, -P - 1.5], 'x-', 1.5),
  stair('creative-finance', [P + E, 2], 'x-', 0),
  stair('meeting-visit', [E, P + 1.5], 'x-', 0),
  stair('meeting-wellness', [0, P + E], 'z-', 0),
  stair('project-presentation', [-P - 0.7, E], 'z-', 3),
  stair('dataLab-maker', [-2 * P, E], 'z-', 4.5),
  stair('writing-studyM', [-2 * P + E, -P + 1.2], 'x-', 6, 0.95),
  stair('library-qt', [-2 * P + E, 2 * P - 1.6], 'x-', 1.5),
  stair('presentation-qt', [-P + 0.5, P + E], 'z-', 1.5),
  stair('career-strategy', [P + E, -2 * P - 0.7], 'x-', 3),
]

/** 화면 전체 범위 계산용 */
export const SCENE_CENTER: [number, number, number] = [-P / 4, 2.2, -P / 4]
