import { ROOM_SIZE, roomLayouts, stairLayouts } from './RoomLayout'
import type { StairDirection } from './RoomLayout'
import type { RoomId } from './roomThemes'

/* 방 ↔ 계단 연결 그래프 + 걸어갈 경로 계산 */

export type P3 = [number, number, number]
export interface WayPoint {
  p: P3
  /** 이 지점에 도착하면 들어와 있는 방 */
  room: RoomId
}

const DIRS: Record<StairDirection, [number, number]> = { 'x+': [1, 0], 'x-': [-1, 0], 'z+': [0, 1], 'z-': [0, -1] }
const E = ROOM_SIZE[0] / 2

function roomAt(x: number, z: number, y: number): RoomId | null {
  const r = roomLayouts.find((l) => Math.abs(l.position[0] - x) <= E + 0.5 && Math.abs(l.position[2] - z) <= E + 0.5 && Math.abs(l.elevation - y) < 0.2)
  return r ? r.id : null
}

interface Edge {
  to: RoomId
  pts: WayPoint[]
}
const graph = new Map<RoomId, Edge[]>()
for (const s of stairLayouts) {
  const [dx, dz] = DIRS[s.direction]
  const top: [number, number] = s.top
  const bottom: [number, number] = [top[0] - dx * s.length, top[1] - dz * s.length]
  const upper = roomAt(top[0] + dx * 0.6, top[1] + dz * 0.6, s.toY)
  const lower = roomAt(bottom[0] - dx * 0.6, bottom[1] - dz * 0.6, s.fromY)
  if (!upper || !lower) continue
  const upIn: P3 = [top[0] + dx * 0.7, s.toY, top[1] + dz * 0.7]
  const upEdge: P3 = [top[0], s.toY, top[1]]
  const lowEdge: P3 = [bottom[0], s.fromY, bottom[1]]
  const lowIn: P3 = [bottom[0] - dx * 0.7, s.fromY, bottom[1] - dz * 0.7]
  const down: WayPoint[] = [
    { p: upIn, room: upper },
    { p: upEdge, room: lower },
    { p: lowEdge, room: lower },
    { p: lowIn, room: lower },
  ]
  const up: WayPoint[] = [
    { p: lowIn, room: lower },
    { p: lowEdge, room: upper },
    { p: upEdge, room: upper },
    { p: upIn, room: upper },
  ]
  graph.set(upper, [...(graph.get(upper) ?? []), { to: lower, pts: down }])
  graph.set(lower, [...(graph.get(lower) ?? []), { to: upper, pts: up }])
}

/** 방 안에서 사람이 서 있을 자리 (앞쪽 빈 바닥) */
const SPOTS: [number, number][] = [
  [-0.6, 2.0], // 내 자리: 앞 왼쪽 (작업 패널에 가리지 않게)
  [1.2, 1.5],
  [1.9, 0.6],
  [0.3, 2.0],
  [2.0, 2.0],
  [-0.6, 1.9],
  [1.9, -0.4],
  [0.8, 0.6],
  [-1.2, 1.2],
]

export function roomSpot(room: RoomId, slot: number): P3 {
  const l = roomLayouts.find((r) => r.id === room) ?? roomLayouts[0]
  const [ox, oz] = SPOTS[slot % SPOTS.length]
  return [l.position[0] + ox, l.elevation, l.position[2] + oz]
}

/** from 방에서 to 방까지 계단을 따라가는 지점들 (마지막은 도착 방의 자리) */
export function planPath(from: RoomId, to: RoomId, slot: number, spot?: P3, approach?: P3): WayPoint[] {
  const tail: WayPoint[] = [...(approach ? [{ p: approach, room: to }] : []), { p: spot ?? roomSpot(to, slot), room: to }]
  if (from === to) return tail
  const prev = new Map<RoomId, { from: RoomId; edge: Edge }>()
  const queue: RoomId[] = [from]
  const seen = new Set<RoomId>([from])
  while (queue.length) {
    const cur = queue.shift() as RoomId
    if (cur === to) break
    for (const e of graph.get(cur) ?? []) {
      if (seen.has(e.to)) continue
      seen.add(e.to)
      prev.set(e.to, { from: cur, edge: e })
      queue.push(e.to)
    }
  }
  if (!prev.has(to)) return tail
  const edges: Edge[] = []
  for (let r: RoomId = to; r !== from; ) {
    const step = prev.get(r)
    if (!step) break
    edges.unshift(step.edge)
    r = step.from
  }
  return [...edges.flatMap((e) => e.pts), ...tail]
}

/** Meeting Room 의자 6개 (그룹 자리 번호 0~5) — 앞줄 3개는 -z 를, 뒷줄 3개는 +z 를 봄 */
const SEATS: [number, number, number][] = [
  [-0.9, 1.4, Math.PI],
  [-0.1, 1.4, Math.PI],
  [0.7, 1.4, Math.PI],
  [-0.9, -0.6, 0],
  [-0.1, -0.6, 0],
  [0.7, -0.6, 0],
]
export const SEAT_LIFT = 0.36
export function meetingSeat(i: number): { p: P3; heading: number } {
  const l = roomLayouts.find((r) => r.id === 'meeting') ?? roomLayouts[0]
  const [x, z, h] = SEATS[((i % 6) + 6) % 6]
  return { p: [l.position[0] + x, l.elevation + SEAT_LIFT, l.position[2] + z], heading: h }
}
