import { useMemo, useState } from 'react'
import { DoubleSide, MeshPhysicalMaterial } from 'three'
import { Block } from '../components/Primitives'
import RoomFurniture from '../components/Furniture'
import { roomThemes, softTone } from '../scenes/roomThemes'
import type { RoomId } from '../scenes/roomThemes'
import { ARCH, DEPTH_CENTER, FLOOR_H, WORLD, buildingSize, cellLocal, rotOf, zonePosition } from './campusData'
import type { Zone } from './campusData'
import { BlossomTree, Bench, Planter } from './Nature'

/*
 * 모든 건물이 함께 쓰는 건축 시스템
 *  클레이 받침 + 개방형 복층(앞면이 열린 단면) + 유리 옆벽 + 둥근 유리 볼트 지붕 + 흰 계단
 *  방(칸)은 기존 22개 방의 가구를 그대로 들여놓음
 */

const S = ARCH.cell
const H = ARCH.wallH
const glassCache = new Map<string, MeshPhysicalMaterial>()
export function glass(tint: string, opacity = 0.28) {
  const key = `${tint}|${opacity}`
  let m = glassCache.get(key)
  if (!m) {
    m = new MeshPhysicalMaterial({
      color: tint,
      transparent: true,
      opacity,
      roughness: 0.08,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.6,
      side: DoubleSide,
      depthWrite: false,
    })
    glassCache.set(key, m)
  }
  return m
}

/** 방 한 칸: 원목 바닥 · 옆 칸막이 · 걸레받이 · 간접등 · 가구 */
function RoomCell({
  id,
  position,
  zone,
  active,
  onPick,
  challengeProgress,
}: {
  id: RoomId
  position: [number, number, number]
  zone: Zone
  active: boolean
  onPick: (id: RoomId) => void
  challengeProgress?: number[]
}) {
  const [hover, setHover] = useState(false)
  const theme = roomThemes[id]
  const wallColor = softTone(zone.palette.main, 0.6, WORLD.clay)
  const trim = softTone(zone.palette.main, 0.55, '#9C8676')
  const LW = 1.7 + S / 2
  return (
    <group
      position={position}
      onClick={(e) => {
        e.stopPropagation()
        onPick(id)
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHover(true)
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        setHover(false)
        document.body.style.cursor = ''
      }}
    >
      {/* 원목 마루 (구역 색이 아주 살짝) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]} receiveShadow>
        <planeGeometry args={[S, S]} />
        <meshStandardMaterial color={WORLD.floor} roughness={0.38} />
      </mesh>
      {/* 천장 조명 패널 (따뜻하게 빛남) */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, H - 0.02, -0.4]}>
        <planeGeometry args={[S * 0.7, S * 0.55]} />
        <meshBasicMaterial color="#FFE2A8" transparent opacity={0.75} />
      </mesh>
      {/* 선택 · 마우스 올림 표시: 바닥 테두리가 은은하게 빛남 */}
      {(hover || active) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
          <ringGeometry args={[S * 0.47, S * 0.5, 4, 1, Math.PI / 4]} />
          <meshBasicMaterial color={zone.palette.main} transparent opacity={active ? 0.9 : 0.55} />
        </mesh>
      )}
      {/* 왼쪽 칸막이 벽 */}
      <Block size={[0.18, H, LW]} position={[-S / 2 - 0.09, H / 2, -S / 2 + LW / 2]} color={wallColor} roughness={0.55} />
      {/* 걸레받이 · 간접등 */}
      <Block size={[S, 0.09, 0.03]} position={[0, 0.045, -S / 2 + 0.015]} color={trim} roughness={0.6} />
      <Block size={[0.03, 0.09, LW]} position={[-S / 2 + 0.015, 0.045, -S / 2 + LW / 2]} color={trim} roughness={0.6} />
      <Block size={[S, 0.05, 0.06]} position={[0, H - 0.12, -S / 2 + 0.03]} color="#FFE6BF" emissive={WORLD.glowWarm} emissiveIntensity={3.2} />
      <RoomFurniture id={id} theme={theme} challengeProgress={challengeProgress} />
    </group>
  )
}

/** 양 끝의 둥근 유리 벽 (반원통) + 굵은 프레임 + 위쪽 반구 지붕 */
function RoundEnd({ side, radius, height, y0, tint, frame, floors }: { side: 1 | -1; radius: number; height: number; y0: number; tint: string; frame: string; floors: number }) {
  const start = side > 0 ? 0 : Math.PI
  const ribs = 7
  return (
    <group>
      {/* 바닥판 (각 층) */}
      {Array.from({ length: floors }, (_, f) => (
        <mesh key={f} position={[0, y0 + f * FLOOR_H + 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[radius - 0.05, 40, side > 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI]} />
          <meshStandardMaterial color={WORLD.floor} roughness={0.38} />
        </mesh>
      ))}
      {Array.from({ length: floors - 1 }, (_, f) => (
        <mesh key={`s${f}`} position={[0, y0 + (f + 1) * FLOOR_H - ARCH.slab / 2, 0]}>
          <cylinderGeometry args={[radius - 0.05, radius - 0.05, ARCH.slab, 40, 1, false, start, Math.PI]} />
          <meshStandardMaterial color={WORLD.clay} roughness={0.55} />
        </mesh>
      ))}
      {/* 반원통 유리 */}
      <mesh position={[0, y0 + height / 2, 0]} material={glass(tint, 0.24)}>
        <cylinderGeometry args={[radius, radius, height, 48, 1, true, start, Math.PI]} />
      </mesh>
      {/* 세로 프레임 */}
      {Array.from({ length: ribs }, (_, i) => {
        const t = start + (i / (ribs - 1)) * Math.PI
        return <Block key={i} size={[0.16, height, 0.16]} position={[Math.sin(t) * radius, y0 + height / 2, Math.cos(t) * radius]} color={frame} roughness={0.45} />
      })}
      {/* 층마다 가로 띠 */}
      {Array.from({ length: floors + 1 }, (_, f) => (
        <group key={`b${f}`} position={[0, y0 + Math.min(height, f * FLOOR_H), 0]} rotation={[0, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[radius, 0.08, 8, 40, Math.PI]} />
            <meshStandardMaterial color={frame} roughness={0.45} />
          </mesh>
        </group>
      ))}
      {/* 반구 지붕 */}
      <mesh position={[0, y0 + height, 0]} material={glass(tint, 0.28)}>
        <sphereGeometry args={[radius, 40, 20, side > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI, 0, Math.PI / 2]} />
      </mesh>
      {[-0.9, 0, 0.9].map((k) => (
        <mesh key={k} position={[0, y0 + height, 0]} rotation={[0, (side > 0 ? 0 : Math.PI) + k, 0]}>
          <torusGeometry args={[radius, 0.07, 8, 32, Math.PI / 2]} />
          <meshStandardMaterial color={frame} roughness={0.45} />
        </mesh>
      ))}
    </group>
  )
}

/** 정면에서 2층까지 이어지는 넓은 중앙 계단과 유리 난간 */
function EntranceStair({ frontZ }: { frontZ: number }) {
  const count = 11
  const rise = FLOOR_H / count
  const run = 0.3
  const length = count * run
  const startZ = frontZ + length
  const handrail = glass('#FFFFFF', 0.42)
  return (
    <group>
      {Array.from({ length: count }, (_, i) => (
        <group key={i}>
          <Block
            size={[2.5, rise * (i + 1), run]}
            position={[0, ARCH.plinth + rise * (i + 1) / 2, startZ - run * (i + 0.5)]}
            color={WORLD.stair}
            roughness={0.42}
          />
          <Block
            size={[2.52, 0.035, 0.045]}
            position={[0, ARCH.plinth + rise * (i + 1) + 0.015, startZ - run * (i + 0.5)]}
            color="#FFFFFF"
            roughness={0.35}
          />
        </group>
      ))}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh
            position={[side * 1.34, ARCH.plinth + FLOOR_H / 2 + 0.42, frontZ + length / 2]}
            rotation={[Math.atan2(FLOOR_H, length), 0, 0]}
            material={handrail}
          >
            <boxGeometry args={[0.055, 0.82, Math.hypot(FLOOR_H, length)]} />
          </mesh>
          <Block
            size={[0.08, 0.08, Math.hypot(FLOOR_H, length)]}
            position={[side * 1.34, ARCH.plinth + FLOOR_H + 0.82, frontZ + length / 2]}
            rotation={[Math.atan2(FLOOR_H, length), 0, 0]}
            color="#FFF9F6"
            roughness={0.4}
          />
        </group>
      ))}
    </group>
  )
}

/** 둥근 유리 볼트 지붕 + 갈비 프레임 */
function VaultRoof({ width, depth, y, tint, rib }: { width: number; depth: number; y: number; tint: string; rib: string }) {
  const r = depth / 2
  const ribs = Math.max(3, Math.round(width / 2.6) + 1)
  return (
    <group position={[0, y, DEPTH_CENTER]}>
      <mesh rotation={[0, 0, Math.PI / 2]} material={glass(tint, 0.24)}>
        <cylinderGeometry args={[r, r, width, 40, 1, true, 0, Math.PI]} />
      </mesh>
      {Array.from({ length: ribs }, (_, i) => (
        <mesh key={i} position={[-width / 2 + (i * width) / (ribs - 1), 0, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
          <torusGeometry args={[r, 0.07, 10, 40, Math.PI]} />
          <meshStandardMaterial color={rib} roughness={0.45} />
        </mesh>
      ))}
      {/* 용마루 */}
      <mesh position={[0, r, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.08, 0.08, width, 12]} />
        <meshStandardMaterial color={rib} roughness={0.45} />
      </mesh>
    </group>
  )
}

/** 건물 안 계단 (오른쪽 칸, 1층 앞 → 2층 뒤) */
function InnerStair({ x, y0 }: { x: number; y0: number }) {
  const steps = 10
  const rise = FLOOR_H / steps
  const run = (S - 0.6) / steps
  return (
    <group position={[x, y0, 0]}>
      {Array.from({ length: steps }, (_, i) => (
        <Block key={i} size={[1.4, rise * (i + 1), run]} position={[0, (rise * (i + 1)) / 2, S / 2 - 0.3 - run * (i + 0.5)]} color={WORLD.stair} roughness={0.5} />
      ))}
      {/* 유리 난간 */}
      <mesh position={[0.74, FLOOR_H / 2 + 0.5, 0]} rotation={[Math.atan2(FLOOR_H, S - 0.6), 0, 0]} material={glass('#FFFFFF', 0.25)}>
        <boxGeometry args={[0.03, 0.8, Math.hypot(FLOOR_H, S - 0.6)]} />
      </mesh>
    </group>
  )
}

export function ZoneBuilding({
  zone,
  activeRoom,
  onPickRoom,
  onPickZone,
  campusMode,
  challengeProgress,
}: {
  zone: Zone
  activeRoom: RoomId | null
  onPickRoom: (id: RoomId) => void
  onPickZone: (z: Zone) => void
  campusMode: boolean
  challengeProgress: number[]
}) {
  const { width, depth, cols } = buildingSize(zone)
  const p = zone.palette
  const floors = zone.floors.length
  const H2 = floors * FLOOR_H
  const topY = ARCH.plinth + H2
  const frame = softTone(p.main, 0.24, '#FFFFFF')
  const plinthColor = softTone(p.main, 0.2, WORLD.clay)
  const glassTint = softTone(p.main, 0.15, '#FFFFFF')
  const position = useMemo(() => zonePosition(zone), [zone])
  const stairX = width / 2 - ARCH.margin - ARCH.stairBay / 2
  const R = depth / 2
  const zc = DEPTH_CENTER
  const pick = (id: RoomId) => (campusMode ? onPickZone(zone) : onPickRoom(id))

  return (
    <group
      position={position}
      rotation={[0, rotOf(zone), 0]}
      onClick={(e) => {
        if (!campusMode) return
        e.stopPropagation()
        onPickZone(zone)
      }}
    >
      {/* 둥근 클레이 받침 (양 끝 반원) + 앞 계단 */}
      <Block size={[width, ARCH.plinth, depth + 1.6]} position={[0, ARCH.plinth / 2, zc]} color={plinthColor} roughness={0.55} />
      {[-1, 1].map((sd) => (
        <mesh key={sd} position={[(sd * width) / 2, ARCH.plinth / 2, zc]} castShadow receiveShadow>
          <cylinderGeometry args={[R + 0.8, R + 0.85, ARCH.plinth, 48, 1, false, sd > 0 ? 0 : Math.PI, Math.PI]} />
          <meshStandardMaterial color={plinthColor} roughness={0.55} />
        </mesh>
      ))}
      <Block size={[width + depth + 1.4, 0.08, 0.12]} position={[0, ARCH.plinth - 0.04, zc + depth / 2 + 0.78]} color={frame} emissive={p.glow} emissiveIntensity={0.6} />
      {[0, 1, 2].map((i) => (
        <Block key={i} size={[3.6, ARCH.plinth - i * 0.2, 0.45]} position={[0, (ARCH.plinth - i * 0.2) / 2, depth / 2 + 1.0 + i * 0.45]} color={WORLD.stair} roughness={0.5} />
      ))}

      {/* 뒷벽 (두 층 높이) */}
      <Block size={[width, H2, ARCH.backWall]} position={[0, ARCH.plinth + H2 / 2, -S / 2 - ARCH.backWall / 2]} color={softTone(p.main, 0.34, WORLD.clay)} roughness={0.5} />
      <Block size={[width, 0.3, ARCH.backWall + 0.04]} position={[0, topY - 0.15, -S / 2 - ARCH.backWall / 2]} color={p.main} roughness={0.45} />

      {/* 층 사이 슬래브 + 앞 가장자리 간접등 + 유리 난간 */}
      {Array.from({ length: floors - 1 }, (_, f) => {
        const y = ARCH.plinth + (f + 1) * FLOOR_H
        const upperCols = zone.floors[f + 1].length
        const front = depth / 2 - ARCH.backWall / 2 - 0.1 + zc - 0.33
        return (
          <group key={f}>
            <Block size={[width, ARCH.slab, depth - ARCH.backWall]} position={[0, y - ARCH.slab / 2, (ARCH.frontLip - ARCH.backWall) / 2]} color={softTone(p.soft, 0.4, WORLD.clay)} roughness={0.5} />
            <Block size={[width + 0.02, ARCH.slab * 0.6, 0.07]} position={[0, y - ARCH.slab / 2, front + 0.08]} color={frame} roughness={0.4} />
            <Block size={[width, 0.05, 0.06]} position={[0, y - ARCH.slab - 0.03, front]} color="#FFE6BF" emissive={WORLD.glowWarm} emissiveIntensity={3.6} />
            <mesh position={[0, y + 0.5, front]} material={glass('#FFFFFF', 0.25)}>
              <boxGeometry args={[width, 1, 0.04]} />
            </mesh>
            <Block size={[width, 0.07, 0.12]} position={[0, y + 1.02, front]} color={frame} />
            {upperCols < cols &&
              Array.from({ length: cols - upperCols }, (_, k) => {
                const [cx] = cellLocal(zone, f + 1, upperCols + k)
                return (
                  <group key={k} position={[cx, y, 0]}>
                    <Bench position={[0, 0, 0.6]} />
                    <Planter position={[-1.6, 0, -1.6]} />
                    <Planter position={[1.6, 0, -1.6]} />
                    <BlossomTree position={[0, 0, -1.8]} scale={0.6} />
                  </group>
                )
              })}
          </group>
        )
      })}

      {/* 둥근 양 끝 (반원 유리벽 + 반구 지붕) */}
      {[-1, 1].map((sd) => (
        <group key={sd} position={[(sd * width) / 2, 0, zc]}>
          <RoundEnd side={sd as 1 | -1} radius={R} height={H2} y0={ARCH.plinth} tint={glassTint} frame={frame} floors={floors} />
        </group>
      ))}
      {/* 둥근 끝 안: 화분 · 계단 쪽 나무 */}
      <BlossomTree position={[width / 2 + R * 0.45, ARCH.plinth, zc]} scale={0.7} />
      <Planter position={[-width / 2 - R * 0.45, ARCH.plinth, zc + 0.8]} />
      <Planter position={[-width / 2 - R * 0.45, ARCH.plinth, zc - 1.2]} />

      <VaultRoof width={width} depth={depth} y={topY} tint={glassTint} rib={frame} />
      {/* 정면 유리 파빌리온 프레임: 방 칸마다 가는 기둥을 세워 복층 깊이가 읽히게 함 */}
      {Array.from({ length: cols + 1 }, (_, i) => {
        const firstRoomX = -width / 2 + ARCH.margin + S / 2
        const x = firstRoomX - S / 2 + i * (S + ARCH.gap)
        return (
          <Block
            key={`front-post-${i}`}
            size={[0.2, H2, 0.2]}
            position={[x, ARCH.plinth + H2 / 2, zc + depth / 2 - 0.12]}
            color={frame}
            roughness={0.38}
          />
        )
      })}
      {[-1, 1].map((side) => (
        <Block
          key={`front-corner-${side}`}
          size={[0.28, H2, 0.28]}
          position={[side * (width / 2 - 0.1), ARCH.plinth + H2 / 2, zc + depth / 2 - 0.12]}
          color={frame}
          roughness={0.38}
        />
      ))}
      {zone.floors.map((_, f) => (
        <pointLight key={f} position={[0, ARCH.plinth + f * FLOOR_H + ARCH.wallH - 0.4, 2.2]} color="#FFC98A" intensity={18} distance={width * 0.9} decay={2} />
      ))}

      {/* 정면 중앙 계단: 열린 입면에서 2층 연결이 한눈에 보이도록 */}
      {floors > 1 && <EntranceStair frontZ={zc + depth / 2 - 0.1} />}
      {/* 계단 칸 (모든 층 연결) */}
      {Array.from({ length: floors - 1 }, (_, f) => (
        <InnerStair key={f} x={stairX} y0={ARCH.plinth + f * FLOOR_H} />
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[stairX, ARCH.plinth + 0.005, 0]} receiveShadow>
        <planeGeometry args={[ARCH.stairBay, S]} />
        <meshStandardMaterial color={WORLD.floor} roughness={0.38} />
      </mesh>

      {/* 방 칸 */}
      {zone.floors.map((ids, f) =>
        ids.map((id, c) => (
          <RoomCell
            key={id}
            id={id}
            zone={zone}
            position={cellLocal(zone, f, c)}
            active={activeRoom === id}
            onPick={pick}
            challengeProgress={id === 'challenge' ? challengeProgress : undefined}
          />
        )),
      )}
    </group>
  )
}
