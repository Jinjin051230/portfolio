import { LEFT_WALL_END, PLATE_THICKNESS, WALL_HEIGHT, WALL_THICKNESS } from '../scenes/RoomLayout'
import type { DoorLayout, RoomLayout } from '../scenes/RoomLayout'
import { roomThemes, softTone } from '../scenes/roomThemes'
import { plasterTexture, woodFloorTexture } from '../scenes/textures'
import { useContext } from 'react'
import { InteractionContext, floorTap } from '../scenes/interaction'
import RoomFurniture from './Furniture'
import { Block } from './Primitives'
import type { Vec3 } from './Primitives'

interface RoomProps {
  layout: RoomLayout
  challengeProgress?: number[]
  onSelect?: (layout: RoomLayout) => void
}

const T = WALL_THICKNESS
const H = WALL_HEIGHT
const DOOR_HEIGHT = 2.2

/** 문 자리를 비워 둔 벽 */
function Wall({
  side,
  from,
  to,
  fixed,
  doors,
  color,
}: {
  side: 'back' | 'left'
  from: number
  to: number
  fixed: number
  doors: DoorLayout[]
  color: string
}) {
  const place = (along: number, y: number): Vec3 => (side === 'back' ? [along, y, fixed] : [fixed, y, along])
  const dims = (len: number, h: number): Vec3 => (side === 'back' ? [len, h, T] : [T, h, len])
  const gaps = doors
    .filter((d) => d.side === side)
    .map((d) => [d.at - d.width / 2, d.at + d.width / 2] as const)
    .sort((a, b) => a[0] - b[0])
  const segments: [number, number][] = []
  let cursor = from
  for (const [g0, g1] of gaps) {
    if (g0 > cursor) segments.push([cursor, g0])
    cursor = Math.max(cursor, g1)
  }
  if (cursor < to) segments.push([cursor, to])
  const plaster = plasterTexture()
  return (
    <>
      {segments.map(([a, b]) => (
        <Block key={`s${a}`} map={plaster} size={dims(b - a, H)} position={place((a + b) / 2, H / 2)} color={color} roughness={0.95} />
      ))}
      {gaps.map(([a, b]) => (
        <Block key={`d${a}`} map={plaster} size={dims(b - a, H - DOOR_HEIGHT)} position={place((a + b) / 2, DOOR_HEIGHT + (H - DOOR_HEIGHT) / 2)} color={color} />
      ))}
    </>
  )
}

/** 하나의 방 = 떠 있는 파스텔 플레이트 + 뒷벽 · 짧은 왼쪽 벽 + 가구 */
export default function Room({ layout, challengeProgress, onSelect }: RoomProps) {
  const theme = roomThemes[layout.id]
  const [w, d] = layout.size
  const [x, , z] = layout.position
  const wall = softTone(theme.wall, 0.7, '#FFFFFF')
  const ictx = useContext(InteractionContext)

  return (
    <group
      position={[x, layout.elevation, z]}
      onClick={(e) => {
        // 열린 방이면 바닥 탭 → 걷기, 아니면 방 열기
        if (ictx) return floorTap(e, layout, ictx)
        e.stopPropagation()
        onSelect?.(layout)
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        document.body.style.cursor = ''
      }}
    >
      {/* 플레이트 */}
      <Block
        size={[w + T, PLATE_THICKNESS, d + T]}
        position={[-T / 2, -PLATE_THICKNESS / 2, -T / 2]}
        color={theme.plate}
        roughness={0.5}
      />
      <Block size={[w + T, 0.06, d + T]} position={[-T / 2, -PLATE_THICKNESS - 0.03, -T / 2]} color={softTone(theme.plate, 0.25, '#000000')} />

      {/* 원목 마루 (방 색을 살짝 입힘) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial map={woodFloorTexture()} color={softTone(theme.floor, 0.72, '#FFFFFF')} roughness={0.55} metalness={0} />
      </mesh>

      {/* 걸레받이 + 천장 쪽 은은한 간접등 (코브 라이트) */}
      <Block size={[w, 0.09, 0.03]} position={[0, 0.045, -d / 2 + 0.015]} color={softTone(wall, 0.12, '#8A6A4E')} roughness={0.6} />
      <Block size={[0.03, 0.09, LEFT_WALL_END + d / 2]} position={[-w / 2 + 0.015, 0.045, (LEFT_WALL_END - d / 2) / 2]} color={softTone(wall, 0.12, '#8A6A4E')} roughness={0.6} />
      <Block size={[w, 0.04, 0.05]} position={[0, H - 0.1, -d / 2 + 0.03]} color="#FFE6BF" emissive="#FFD69A" emissiveIntensity={2.2} />
      <Block size={[0.05, 0.04, LEFT_WALL_END + d / 2]} position={[-w / 2 + 0.03, H - 0.1, (LEFT_WALL_END - d / 2) / 2]} color="#FFE6BF" emissive="#FFD69A" emissiveIntensity={2.2} />

      <Wall side="back" from={-w / 2 - T} to={w / 2} fixed={-d / 2 - T / 2} doors={layout.doors} color={wall} />
      <Wall side="left" from={-d / 2} to={LEFT_WALL_END} fixed={-w / 2 - T / 2} doors={layout.doors} color={softTone(wall, 0.05, '#000000')} />

      <RoomFurniture id={layout.id} theme={theme} challengeProgress={challengeProgress} />
      <pointLight position={[0.5, 2.6, 0.8]} color={softTone(theme.lighting, 0.5, '#FFE2BE')} intensity={4.5} distance={7.5} decay={2} />

    </group>
  )
}
