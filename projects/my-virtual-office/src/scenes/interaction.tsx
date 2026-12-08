import { createContext, useContext, useRef } from 'react'
import type { ReactNode } from 'react'
import { Plane, Vector3 } from 'three'
import type { Group } from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { ROOM_SIZE, roomLayouts } from './RoomLayout'
import type { RoomLayout } from './RoomLayout'
import type { P3 } from './navigation'
import type { RoomId } from './roomThemes'
import type { ActionId } from '../features/avatar/actions'

/*
 * 방 안에서 터치로 움직이기 · 가구와 상호작용
 * - 열린 방의 바닥을 누르면 그 자리로 걸어감
 * - 의자 · 소파 · 안락의자를 누르면 가서 앉음 (책 읽는 방에서는 앉아서 책 읽기)
 * - 책장을 누르면 가서 책을 꺼내 읽음
 * - 책상 · 모니터 = 일하기, 화분 = 물 주기, 벽 보드 = 들여다보기,
 *   침대 = 눕기, 요가 매트 = 스트레칭, 러닝머신 = 달리기, 명상 쿠션 = 명상, 연단 = 발표, 기도 의자 = 기도
 */

export type SpotAct = ActionId | null

/** 내 캐릭터가 갈 자리 (다른 사람에게도 공유) */
export interface Spot {
  room: RoomId
  /** 최종 위치 (앉을 때는 의자 높이만큼 올라감) */
  p: P3
  /** 바라보는 방향 */
  heading: number
  /** 앉기 전에 서는 바닥 지점 */
  approach?: P3
  act: SpotAct
  seq: number
}

/** 책 읽는 방 — 여기서 앉으면 책을 펴고 읽음 */
const READING_ROOMS: RoomId[] = ['library', 'research', 'qt', 'writing', 'study', 'studyM']

const E = ROOM_SIZE[0] / 2
const MARGIN = 0.3

export function roomAtPoint(x: number, y: number, z: number): RoomLayout | null {
  let best: RoomLayout | null = null
  for (const l of roomLayouts) {
    if (Math.abs(l.position[0] - x) > E + 0.3 || Math.abs(l.position[2] - z) > E + 0.3) continue
    if (y < l.elevation - 0.3 || y > l.elevation + 3) continue
    if (!best || l.elevation > best.elevation) best = l
  }
  return best
}

interface Ctx {
  /** 지금 열려 있는 방 (이 방 안에서만 상호작용, 다른 방은 누르면 열기) */
  focusId: RoomId | null
  select: (layout: RoomLayout) => void
  go: (spot: Omit<Spot, 'seq'>) => void
}
export const InteractionContext = createContext<Ctx | null>(null)

/** 드래그(카메라 돌리기)는 무시하고 짧은 탭만 */
const isTap = (e: ThreeEvent<MouseEvent>) => e.delta <= 8

/** 바닥 탭 → 그 자리로 걷기 (방 안쪽으로 맞춤) */
export function floorTap(e: ThreeEvent<MouseEvent>, layout: RoomLayout, ctx: Ctx | null) {
  if (!ctx || !isTap(e)) return
  e.stopPropagation()
  if (ctx.focusId !== layout.id) return ctx.select(layout)
  const hit = e.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -layout.elevation), new Vector3())
  if (!hit) return
  const [cx, , cz] = layout.position
  const x = Math.min(cx + E - MARGIN, Math.max(cx - E + MARGIN, hit.x))
  const z = Math.min(cz + E - MARGIN, Math.max(cz - E + MARGIN, hit.z))
  ctx.go({ room: layout.id, p: [x, layout.elevation, z], heading: Math.PI / 4, act: null })
}

/**
 * 가구 감싸기 — 가구 그룹 안(같은 좌표계)에 넣어서 씀
 * place: 누른 지점(가구 기준 좌표) → 설 자리 · 바라볼 방향 (가구 기준)
 */
export interface Place {
  pos: Vector3
  face: Vector3
  /** 바닥에서 올라가는 높이 (의자 · 침대 · 무대 등) */
  lift?: number
}

export function Interactive({
  act,
  sit = false,
  place,
  children,
}: {
  /** 도착해서 할 동작 */
  act: ActionId
  /** 앞에 섰다가 올라앉기 (의자 · 소파 · 침대 등) */
  sit?: boolean
  place: (local: Vector3) => Place
  children: ReactNode
}) {
  const ctx = useContext(InteractionContext)
  const ref = useRef<Group>(null)
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    const g = ref.current
    if (!ctx || !g || !isTap(e)) return
    e.stopPropagation()
    const local = g.worldToLocal(e.point.clone())
    const { pos, face, lift = 0 } = place(local)
    const floor = g.localToWorld(pos.clone())
    const layout = roomAtPoint(floor.x, floor.y, floor.z)
    if (!layout) return
    if (ctx.focusId !== layout.id) return ctx.select(layout)
    const dir = face.clone().transformDirection(g.matrixWorld)
    const heading = Math.atan2(dir.x, dir.z)
    const y = layout.elevation
    // 방 바닥 안쪽으로 (구석 가구 앞자리가 바닥 밖으로 나가지 않게)
    const [cx, , cz] = layout.position
    floor.x = Math.min(cx + E - MARGIN, Math.max(cx - E + MARGIN, floor.x))
    floor.z = Math.min(cz + E - MARGIN, Math.max(cz - E + MARGIN, floor.z))
    if (!sit) {
      ctx.go({ room: layout.id, p: [floor.x, y + lift, floor.z], heading, act })
      return
    }
    // 앞 바닥에 섰다가 → 올라앉기 (책 읽는 방의 의자는 앉아서 책 읽기)
    const approach: P3 = [floor.x + dir.x * 0.5, y, floor.z + dir.z * 0.5]
    ctx.go({ room: layout.id, p: [floor.x, y + lift, floor.z], heading, approach, act: act === 'sit' && READING_ROOMS.includes(layout.id) ? 'sitread' : act })
  }
  return (
    <group
      ref={ref}
      onClick={onClick}
      onPointerOver={(e) => {
        if (ctx?.focusId) {
          e.stopPropagation()
          document.body.style.cursor = 'pointer'
        }
      }}
      onPointerOut={() => {
        document.body.style.cursor = ''
      }}
    >
      {children}
    </group>
  )
}

/* 가구별 자리 (가구 기준 좌표) */
const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const clamp = (n: number, a: number) => Math.min(a, Math.max(-a, n))
/** 의자: -z 쪽을 보고 앉음 */
export const chairSeat = (): Place => ({ pos: v(0, 0, 0), face: v(0, 0, -1), lift: 0.36 })
/** 안락의자: +z 쪽을 보고 앉음 */
export const armchairSeat = (): Place => ({ pos: v(0, 0, 0.05), face: v(0, 0, 1), lift: 0.36 })
/** 소파: 누른 쪽 자리에 앉음 */
export const sofaSeat = (length: number) => (local: Vector3): Place => ({ pos: v(clamp(local.x, Math.max(0, length / 2 - 0.45)), 0, 0.08), face: v(0, 0, 1), lift: 0.34 })
/** 책장: 앞(+z)에 서서 책장을 봄 */
export const shelfSpot = (local: Vector3): Place => ({ pos: v(clamp(local.x, 0.4), 0, 0.75), face: v(0, 0, -1) })
/** 탁자: 누른 쪽 긴 변 앞에 서서 탁자를 봄 */
export const tableSpot = (w: number, d: number) => (local: Vector3): Place => {
  if (w >= d) {
    const s = local.z >= 0 ? 1 : -1
    return { pos: v(clamp(local.x, w / 2 - 0.25), 0, s * (d / 2 + 0.35)), face: v(0, 0, -s) }
  }
  const s = local.x >= 0 ? 1 : -1
  return { pos: v(s * (w / 2 + 0.35), 0, clamp(local.z, d / 2 - 0.25)), face: v(-s, 0, 0) }
}
/** 모니터: 화면(+z) 앞 */
export const monitorSpot = (): Place => ({ pos: v(0, 0, 0.75), face: v(0, 0, -1) })
/** 화분: 앞쪽 비스듬히 서서 물 주기 */
export const plantSpot = (scale: number) => (): Place => {
  const r = (0.45 + 0.3) / scale
  return { pos: v(r * 0.7, 0, r * 0.7), face: v(-1, 0, -1).normalize() }
}
/** 벽 보드: 앞(+z)에 서서 들여다봄 (보드 높이와 상관없이 바닥에 섬) */
export const boardSpot = (w: number) => (local: Vector3): Place => ({ pos: v(clamp(local.x, Math.max(0, w / 2 - 0.3)), 0, 0.9), face: v(0, 0, -1) })
/** 고정된 자리 (방 기준 좌표) */
export const fixedSpot = (x: number, z: number, face: [number, number], lift = 0) => (): Place => ({ pos: v(x, 0, z), face: v(face[0], 0, face[1]).normalize(), lift })
