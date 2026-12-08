/* 캐릭터 동작 (참고 이미지의 포즈들) — 누르면 잠깐 동작, '앉기'는 움직이기 전까지 유지 */

export type ActionId = 'wave' | 'cheer' | 'think' | 'point' | 'shy' | 'dance' | 'jump' | 'sit' | 'bow' | 'heart' | 'read' | 'sitread' | 'work' | 'water' | 'look' | 'present' | 'stretch' | 'run' | 'meditate' | 'lie' | 'pray'

export const ACTIONS: { id: ActionId; label: string; emoji: string; duration: number; hidden?: boolean }[] = [
  { id: 'wave', label: '손 흔들기', emoji: '👋', duration: 2.6 },
  { id: 'cheer', label: '만세', emoji: '🙌', duration: 2.4 },
  { id: 'heart', label: '하트', emoji: '💗', duration: 2.6 },
  { id: 'think', label: '생각 중', emoji: '🤔', duration: 3.5 },
  { id: 'point', label: '가리키기', emoji: '👉', duration: 2.4 },
  { id: 'shy', label: '부끄부끄', emoji: '☺️', duration: 3 },
  { id: 'bow', label: '꾸벅 인사', emoji: '🙇', duration: 1.8 },
  { id: 'dance', label: '춤추기', emoji: '🎵', duration: 4 },
  { id: 'jump', label: '점프', emoji: '✨', duration: 1.6 },
  { id: 'sit', label: '앉기', emoji: '🪑', duration: Infinity },
  // 가구를 눌렀을 때만 (메뉴에는 안 보임)
  { id: 'read', label: '책 읽기', emoji: '📖', duration: Infinity, hidden: true },
  { id: 'sitread', label: '앉아서 책 읽기', emoji: '📖', duration: Infinity, hidden: true },
  { id: 'work', label: '일하기', emoji: '💻', duration: Infinity, hidden: true },
  { id: 'water', label: '물 주기', emoji: '💧', duration: Infinity, hidden: true },
  { id: 'look', label: '들여다보기', emoji: '👀', duration: Infinity, hidden: true },
  { id: 'present', label: '발표하기', emoji: '🎤', duration: Infinity, hidden: true },
  { id: 'stretch', label: '스트레칭', emoji: '🧘', duration: Infinity, hidden: true },
  { id: 'run', label: '달리기', emoji: '🏃', duration: Infinity, hidden: true },
  { id: 'meditate', label: '명상', emoji: '🕊️', duration: Infinity, hidden: true },
  { id: 'lie', label: '눕기', emoji: '💤', duration: Infinity, hidden: true },
  { id: 'pray', label: '기도', emoji: '🙏', duration: Infinity, hidden: true },
]

/** 책을 들고 있는 동작 */
export const holdsBook = (id: ActionId | null | undefined) => id === 'read' || id === 'sitread'

export interface ActionPlay {
  id: ActionId
  /** 같은 동작을 다시 눌러도 새로 재생되도록 하는 번호 */
  seq: number
}

export interface Pose {
  /** 팔: x = 앞으로 들기(음수), z = 옆으로 들기(바깥쪽 양수) */
  arm: Record<number, { x: number; z: number }>
  leg: Record<number, number>
  y: number
  tiltX: number
  spin: number
  headX: number
  headZ: number
}

export const restPose = (): Pose => ({ arm: { [-1]: { x: 0, z: 0 }, 1: { x: 0, z: 0 } }, leg: { [-1]: 0, 1: 0 }, y: 0, tiltX: 0, spin: 0, headX: 0, headZ: 0 })

/** τ: 동작 시작 후 초, walk: 걷는 중 */
export function poseFor(id: ActionId | null, tau: number, walking: boolean, t: number): Pose {
  const p = restPose()
  if (walking) {
    const w = Math.sin(t * 9)
    p.leg[-1] = w * 0.6
    p.leg[1] = -w * 0.6
    p.arm[-1].x = -w * 0.5
    p.arm[1].x = w * 0.5
    return p
  }
  if (!id) return p
  const ease = Math.min(1, tau * 4)
  switch (id) {
    case 'wave':
      p.arm[-1].z = 2.55 * ease + Math.sin(tau * 11) * 0.35 * ease
      p.headZ = 0.12 * ease
      break
    case 'cheer':
      p.arm[-1].z = p.arm[1].z = 2.75 * ease
      p.y = Math.abs(Math.sin(tau * 6)) * 0.14
      break
    case 'heart':
      p.arm[-1].x = p.arm[1].x = -2.75 * ease
      p.arm[-1].z = p.arm[1].z = -0.45 * ease
      p.headZ = Math.sin(tau * 3) * 0.12
      break
    case 'think':
      p.arm[-1].x = -2.1 * ease
      p.arm[-1].z = -0.55 * ease
      p.arm[1].x = -0.7 * ease
      p.arm[1].z = -0.55 * ease
      p.headZ = 0.22 * ease
      p.headX = -0.08 * ease
      break
    case 'point':
      p.arm[-1].x = -1.55 * ease
      p.arm[-1].z = 0.25 * ease
      p.spin = -0.25 * ease
      break
    case 'shy':
      p.arm[-1].x = p.arm[1].x = -0.95 * ease
      p.arm[-1].z = p.arm[1].z = -0.5 * ease
      p.headX = 0.25 * ease
      p.spin = Math.sin(tau * 3) * 0.25
      p.leg[1] = -0.25 * ease
      break
    case 'bow':
      p.tiltX = Math.sin(Math.min(1, tau / 1.5) * Math.PI) * 0.5
      p.arm[-1].z = p.arm[1].z = -0.15
      break
    case 'dance': {
      const b = tau * 7
      p.arm[-1].z = 1.6 + Math.sin(b) * 0.9
      p.arm[1].z = 1.6 - Math.sin(b) * 0.9
      p.leg[-1] = Math.max(0, Math.sin(b)) * -0.5
      p.leg[1] = Math.max(0, -Math.sin(b)) * -0.5
      p.spin = Math.sin(tau * 3.5) * 0.7
      p.y = Math.abs(Math.sin(b)) * 0.08
      p.headZ = Math.sin(b) * 0.15
      break
    }
    case 'jump': {
      const air = Math.max(0, Math.sin(Math.min(tau, 1.2) / 1.2 * Math.PI))
      p.y = air * 0.55
      p.arm[-1].z = p.arm[1].z = 0.4 + air * 2.2
      p.leg[-1] = p.leg[1] = -air * 0.5
      break
    }
    case 'work': {
      // 책상에서 키보드 두드리기
      p.arm[-1].x = -1.15 * ease + Math.sin(tau * 14) * 0.06
      p.arm[1].x = -1.15 * ease + Math.sin(tau * 14 + 1.5) * 0.06
      p.arm[-1].z = p.arm[1].z = -0.3 * ease
      p.headX = 0.15 * ease
      p.tiltX = 0.12 * ease
      break
    }
    case 'water':
      p.arm[-1].x = -1.0 * ease
      p.arm[-1].z = 0.15 * ease + Math.sin(tau * 2.5) * 0.08
      p.tiltX = 0.18 * ease
      p.headX = 0.25 * ease
      break
    case 'look':
      p.arm[-1].z = p.arm[1].z = -0.25 * ease
      p.arm[-1].x = p.arm[1].x = 0.35 * ease
      p.headX = -0.12 * ease
      p.headZ = Math.sin(tau * 0.7) * 0.12
      break
    case 'present':
      p.arm[-1].x = -1.4 * ease + Math.sin(tau * 2) * 0.25
      p.arm[-1].z = 0.4 * ease + Math.sin(tau * 1.3) * 0.2
      p.arm[1].x = -0.7 * ease
      p.spin = Math.sin(tau * 0.8) * 0.25
      break
    case 'stretch': {
      const s = Math.sin(tau * 1.6)
      p.arm[-1].z = p.arm[1].z = 2.8 * ease
      p.spin = 0
      p.headZ = s * 0.15
      p.tiltX = -0.08 * ease
      p.y = Math.max(0, s) * 0.03
      break
    }
    case 'run': {
      const w = Math.sin(tau * 13)
      p.leg[-1] = w * 0.85
      p.leg[1] = -w * 0.85
      p.arm[-1].x = -w * 0.8 - 0.3
      p.arm[1].x = w * 0.8 - 0.3
      p.y = Math.abs(w) * 0.06
      p.tiltX = 0.1
      break
    }
    case 'meditate':
      p.leg[-1] = p.leg[1] = -1.55 * ease
      p.y = -0.18 * ease + Math.sin(tau * 1.2) * 0.01
      p.arm[-1].x = p.arm[1].x = -0.6 * ease
      p.arm[-1].z = p.arm[1].z = 0.35 * ease
      p.headX = 0.12 * ease
      break
    case 'lie':
      // 발끝을 축으로 뒤로 누움 (머리는 등 뒤쪽 = 베개 쪽)
      p.tiltX = -1.5 * ease
      p.arm[-1].z = p.arm[1].z = 0.15 * ease
      p.headX = -0.1 * ease
      break
    case 'pray':
      p.leg[-1] = p.leg[1] = 1.3 * ease
      p.y = -0.16 * ease
      p.arm[-1].x = p.arm[1].x = -1.5 * ease
      p.arm[-1].z = p.arm[1].z = -0.55 * ease
      p.headX = 0.35 * ease
      break
    case 'read':
      p.arm[-1].x = p.arm[1].x = -1.25 * ease
      p.arm[-1].z = p.arm[1].z = -0.42 * ease
      p.headX = 0.32 * ease
      p.headZ = Math.sin(tau * 0.8) * 0.04
      break
    case 'sitread':
      p.leg[-1] = p.leg[1] = -1.5 * ease
      p.y = -0.12 * ease
      p.arm[-1].x = p.arm[1].x = -1.25 * ease
      p.arm[-1].z = p.arm[1].z = -0.42 * ease
      p.headX = 0.32 * ease
      break
    case 'sit':
      p.leg[-1] = p.leg[1] = -1.5 * ease
      p.y = -0.12 * ease
      p.arm[-1].x = p.arm[1].x = -0.9 * ease
      p.arm[-1].z = p.arm[1].z = -0.35 * ease
      p.headX = 0.08 * ease
      break
  }
  return p
}

/** 현재 동작이 아직 재생 중인지 */
export const actionLive = (id: ActionId | null | undefined, tau: number) => {
  if (!id) return false
  const a = ACTIONS.find((x) => x.id === id)
  return !!a && tau < a.duration
}
