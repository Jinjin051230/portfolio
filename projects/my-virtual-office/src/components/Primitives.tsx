import type { ReactNode } from 'react'
import { Interactive, boardSpot, chairSeat, plantSpot, tableSpot } from '../scenes/interaction'
import type { Texture } from 'three'
import { cityViewTexture } from '../scenes/textures'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export type Vec3 = [number, number, number]

interface BlockProps {
  map?: Texture
  size: Vec3
  position?: Vec3
  rotation?: Vec3
  color: string
  roughness?: number
  emissive?: string
  emissiveIntensity?: number
  opacity?: number
}

/** 중심 기준 박스 */
/* 모든 상자를 모서리가 둥근 상자로 — 같은 크기는 형상을 공유 */
const boxCache = new Map<string, RoundedBoxGeometry>()
export function roundedBox([w, h, d]: Vec3) {
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}`
  const hit = boxCache.get(key)
  if (hit) return hit
  const r = Math.min(0.07, Math.min(w, h, d) * 0.32)
  const g = new RoundedBoxGeometry(w, h, d, 3, r)
  boxCache.set(key, g)
  return g
}

export function Block({
  map,
  size,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  color,
  roughness = 0.85,
  emissive,
  emissiveIntensity = 0,
  opacity,
}: BlockProps) {
  const transparent = opacity !== undefined && opacity < 1
  return (
    <mesh position={position} rotation={rotation} castShadow={!transparent} receiveShadow>
      <primitive object={roundedBox(size)} attach="geometry" />
      <meshStandardMaterial
        map={map ?? null}
        color={color}
        roughness={roughness}
        emissive={emissive ?? '#000000'}
        emissiveIntensity={emissiveIntensity}
        transparent={transparent}
        opacity={opacity ?? 1}
        depthWrite={!transparent}
      />
    </mesh>
  )
}

interface CylProps {
  radius: number
  radiusBottom?: number
  height: number
  position?: Vec3
  rotation?: Vec3
  color: string
  roughness?: number
  emissive?: string
  emissiveIntensity?: number
}

export function Cyl({
  radius,
  radiusBottom,
  height,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  color,
  roughness = 0.8,
  emissive,
  emissiveIntensity = 0,
}: CylProps) {
  return (
    <mesh position={position} rotation={rotation} castShadow receiveShadow>
      <cylinderGeometry args={[radius, radiusBottom ?? radius, height, 40]} />
      <meshStandardMaterial
        color={color}
        roughness={roughness}
        emissive={emissive ?? '#000000'}
        emissiveIntensity={emissiveIntensity}
      />
    </mesh>
  )
}

interface BallProps {
  radius: number
  position?: Vec3
  scale?: Vec3
  color: string
}

export function Ball({ radius, position = [0, 0, 0], scale = [1, 1, 1], color }: BallProps) {
  return (
    <mesh position={position} scale={scale} castShadow receiveShadow>
      <sphereGeometry args={[radius, 36, 24]} />
      <meshStandardMaterial color={color} roughness={0.9} />
    </mesh>
  )
}

/** 의자: 기본적으로 -z 방향을 바라봄(등받이가 +z) */
export function Chair({
  position,
  rotation = 0,
  color,
  seatColor,
}: {
  position: Vec3
  rotation?: number
  color: string
  seatColor: string
}) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <Interactive act="sit" sit place={chairSeat}>
        <Cyl radius={0.22} height={0.04} position={[0, 0.02, 0]} color={color} />
        <Cyl radius={0.04} height={0.4} position={[0, 0.22, 0]} color={color} />
        <Block size={[0.5, 0.1, 0.5]} position={[0, 0.47, 0]} color={seatColor} />
        <Block size={[0.5, 0.55, 0.08]} position={[0, 0.78, 0.22]} color={seatColor} />
      </Interactive>
    </group>
  )
}

export function Table({
  position,
  size,
  height = 0.75,
  color,
  legColor,
}: {
  position: Vec3
  size: [number, number]
  height?: number
  color: string
  legColor: string
}) {
  const [w, d] = size
  const legH = height - 0.03
  const lx = w / 2 - 0.08
  const lz = d / 2 - 0.08
  return (
    <group position={position}>
      <Interactive act="work" place={tableSpot(w, d)}>
      <Block size={[w, 0.06, d]} position={[0, height, 0]} color={color} />
      {[
        [-lx, -lz],
        [lx, -lz],
        [-lx, lz],
        [lx, lz],
      ].map(([x, z]) => (
        <Block key={`${x}-${z}`} size={[0.06, legH, 0.06]} position={[x, legH / 2, z]} color={legColor} />
      ))}
      </Interactive>
    </group>
  )
}

export function Rug({
  position,
  size,
  color,
  round = false,
}: {
  position: Vec3
  size: [number, number]
  color: string
  round?: boolean
}) {
  // 겹친 러그끼리 깜빡임(z-fighting)이 없도록 position[1]만큼 확실히 띄움
  const y = 0.012 + position[1]
  if (round) {
    return <Cyl radius={size[0] / 2} height={0.02} position={[position[0], y, position[2]]} color={color} roughness={1} />
  }
  return <Block size={[size[0], 0.02, size[1]]} position={[position[0], y, position[2]]} color={color} roughness={1} />
}

export function Plant({
  position,
  scale = 1,
  potColor = '#E8DCCB',
}: {
  position: Vec3
  scale?: number
  potColor?: string
}) {
  return (
    <group position={position} scale={[scale, scale, scale]}>
      <Interactive act="water" place={plantSpot(scale)}>
        <Cyl radius={0.22} radiusBottom={0.17} height={0.45} position={[0, 0.225, 0]} color={potColor} />
        <Ball radius={0.38} position={[0, 0.78, 0]} color="#8FAE88" />
        <Ball radius={0.27} position={[0.16, 1.02, -0.06]} color="#A3BF95" />
        <Ball radius={0.22} position={[-0.15, 0.98, 0.1]} color="#7E9F78" />
      </Interactive>
    </group>
  )
}

export function FloorLamp({ position, shade }: { position: Vec3; shade: string }) {
  return (
    <group position={position}>
      <Cyl radius={0.18} height={0.04} position={[0, 0.02, 0]} color="#8C7B68" />
      <Cyl radius={0.025} height={1.5} position={[0, 0.77, 0]} color="#8C7B68" />
      <Cyl
        radius={0.14}
        radiusBottom={0.24}
        height={0.3}
        position={[0, 1.55, 0]}
        color={shade}
        emissive={shade}
        emissiveIntensity={0.6}
      />
    </group>
  )
}

/* ---------------- 캐릭터 (복셀 스타일) ---------------- */

interface CharacterProps {
  position: Vec3
  rotation?: number
  pose?: 'stand' | 'sit'
  arms?: 'down' | 'forward' | 'point'
  shirt: string
  pants?: string
  hair?: string
  skin?: string
}

/** 사실적인 스타일에서는 복셀 캐릭터를 숨김 (true로 바꾸면 다시 표시) */
const SHOW_CHARACTERS = false

/** 기본적으로 +z 방향을 바라봄 */
export function Character({
  position,
  rotation = 0,
  pose = 'stand',
  arms,
  shirt,
  pants = '#4A5568',
  hair = '#3B2A20',
  skin = '#F2C9A0',
}: CharacterProps) {
  if (!SHOW_CHARACTERS) return null
  const sit = pose === 'sit'
  const hip = sit ? 0.55 : 0.5
  const armPose = arms ?? (sit ? 'forward' : 'down')
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {sit ? (
        <>
          <Block size={[0.15, 0.14, 0.42]} position={[-0.1, hip, 0.16]} color={pants} />
          <Block size={[0.15, 0.14, 0.42]} position={[0.1, hip, 0.16]} color={pants} />
          <Block size={[0.15, 0.5, 0.15]} position={[-0.1, 0.27, 0.34]} color={pants} />
          <Block size={[0.15, 0.5, 0.15]} position={[0.1, 0.27, 0.34]} color={pants} />
        </>
      ) : (
        <>
          <Block size={[0.15, 0.5, 0.16]} position={[-0.1, 0.25, 0]} color={pants} />
          <Block size={[0.15, 0.5, 0.16]} position={[0.1, 0.25, 0]} color={pants} />
        </>
      )}
      <Block size={[0.44, 0.5, 0.26]} position={[0, hip + 0.27, 0]} color={shirt} />
      {armPose === 'forward' ? (
        <>
          <Block size={[0.12, 0.13, 0.36]} position={[-0.28, hip + 0.36, 0.14]} color={shirt} />
          <Block size={[0.12, 0.13, 0.36]} position={[0.28, hip + 0.36, 0.14]} color={shirt} />
        </>
      ) : (
        <>
          <Block size={[0.12, 0.46, 0.14]} position={[-0.28, hip + 0.27, 0]} color={shirt} />
          {armPose === 'point' ? (
            <Block size={[0.12, 0.46, 0.14]} position={[0.34, hip + 0.52, 0.08]} rotation={[0.6, 0, -0.7]} color={shirt} />
          ) : (
            <Block size={[0.12, 0.46, 0.14]} position={[0.28, hip + 0.27, 0]} color={shirt} />
          )}
        </>
      )}
      <Block size={[0.38, 0.38, 0.36]} position={[0, hip + 0.71, 0]} color={skin} />
      <Block size={[0.4, 0.12, 0.38]} position={[0, hip + 0.92, 0]} color={hair} />
      <Block size={[0.4, 0.3, 0.1]} position={[0, hip + 0.78, -0.15]} color={hair} />
      <Block size={[0.06, 0.06, 0.02]} position={[-0.08, hip + 0.72, 0.185]} color="#2B2B2B" />
      <Block size={[0.06, 0.06, 0.02]} position={[0.08, hip + 0.72, 0.185]} color="#2B2B2B" />
    </group>
  )
}

/* ---------------- 벽 장식 (모두 +z 방향을 바라봄) ---------------- */

export function WallWindow({
  position,
  size,
  rotationY = 0,
  frame = '#FFF9F0',
}: {
  position: Vec3
  size: [number, number]
  rotationY?: number
  frame?: string
}) {
  const [w, h] = size
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Block size={[w + 0.16, h + 0.16, 0.05]} color={frame} />
      <Block size={[w, h, 0.06]} position={[0, 0, 0.01]} color="#BFDDF0" emissive="#E3F2FB" emissiveIntensity={0.35} roughness={0.2} />
      <Block size={[0.06, h, 0.08]} position={[0, 0, 0.02]} color={frame} />
      <Block size={[w, 0.06, 0.08]} position={[0, 0, 0.02]} color={frame} />
      <Block size={[w + 0.3, 0.07, 0.2]} position={[0, -h / 2 - 0.08, 0.08]} color={frame} />
    </group>
  )
}

export function WallBoard({
  position,
  rotationY = 0,
  size,
  frame,
  surface,
  children,
}: {
  position: Vec3
  rotationY?: number
  size: [number, number]
  frame: string
  surface: string
  children?: ReactNode
}) {
  const [w, h] = size
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Interactive act="look" place={boardSpot(w)}>
        <Block size={[w + 0.1, h + 0.1, 0.04]} color={frame} />
        <Block size={[w, h, 0.02]} position={[0, 0, 0.02]} color={surface} />
        <group position={[0, 0, 0.035]}>{children}</group>
      </Interactive>
    </group>
  )
}

export function Clock({ position, rotationY = 0, color }: { position: Vec3; rotationY?: number; color: string }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Cyl radius={0.26} height={0.06} rotation={[Math.PI / 2, 0, 0]} color={color} />
      <Cyl radius={0.21} height={0.07} position={[0, 0, 0.01]} rotation={[Math.PI / 2, 0, 0]} color="#FFFDF7" />
      <Block size={[0.03, 0.15, 0.02]} position={[0, 0.06, 0.05]} color="#3A3A3A" />
      <Block size={[0.11, 0.03, 0.02]} position={[0.05, 0, 0.05]} color="#3A3A3A" />
    </group>
  )
}

/** 천장에서 내려오는 큐브 조명 */
export function PendantLamp({
  position,
  drop = 0.8,
  color,
  shape = 'cube',
}: {
  position: Vec3
  drop?: number
  color: string
  shape?: 'cube' | 'dome'
}) {
  return (
    <group position={position}>
      <Block size={[0.02, drop, 0.02]} position={[0, drop / 2 + 0.15, 0]} color="#5B4A3A" />
      {shape === 'cube' ? (
        <Block size={[0.3, 0.3, 0.3]} color={color} emissive={color} emissiveIntensity={0.7} />
      ) : (
        <Cyl radius={0.12} radiusBottom={0.32} height={0.24} color={color} emissive={color} emissiveIntensity={0.5} />
      )}
    </group>
  )
}

export function NeonRing({
  position,
  rotationY = 0,
  radius,
  color,
}: {
  position: Vec3
  rotationY?: number
  radius: number
  color: string
}) {
  return (
    <mesh position={position} rotation={[0, rotationY, 0]}>
      <torusGeometry args={[radius, 0.04, 12, 48]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.4} />
    </mesh>
  )
}

/** 바닥까지 내려오는 큰 창 + 양쪽 커튼 (+z 방향을 바라봄) */
export function WindowWithCurtains({
  position,
  rotationY = 0,
  size,
  curtain,
  frame = '#4A4250',
}: {
  position: Vec3
  rotationY?: number
  size: [number, number]
  curtain: Texture
  frame?: string
}) {
  const [w, h] = size
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <CityPane width={w} height={h} />
      <Block size={[w + 0.1, 0.06, 0.06]} position={[0, h / 2, 0.02]} color={frame} />
      <Block size={[w + 0.1, 0.06, 0.06]} position={[0, -h / 2, 0.02]} color={frame} />
      <Block size={[0.06, h, 0.06]} position={[-w / 2, 0, 0.02]} color={frame} />
      <Block size={[0.06, h, 0.06]} position={[w / 2, 0, 0.02]} color={frame} />
      <Block size={[0.04, h, 0.05]} position={[0, 0, 0.02]} color={frame} />
      {/* 커튼 봉 + 커튼 */}
      <Block size={[w + 1.2, 0.04, 0.04]} position={[0, h / 2 + 0.25, 0.14]} color="#7A6E66" />
      <Block map={curtain} size={[0.45, h + 0.4, 0.06]} position={[-w / 2 - 0.3, 0.05, 0.12]} color="#FFFFFF" roughness={1} />
      <Block map={curtain} size={[0.45, h + 0.4, 0.06]} position={[w / 2 + 0.3, 0.05, 0.12]} color="#FFFFFF" roughness={1} />
    </group>
  )
}

/** 창밖 풍경이 보이는 유리 */
export function CityPane({ width, height }: { width: number; height: number }) {
  const tex = cityViewTexture()
  return (
    <mesh>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={tex} toneMapped={false} color="#F2F2F2" />
    </mesh>
  )
}
