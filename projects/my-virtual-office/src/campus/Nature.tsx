import { Block, Cyl } from '../components/Primitives'
import { WORLD } from './campusData'
import { softTone } from '../scenes/roomThemes'

/* 둥글둥글한 클레이 조경 소품 */

type V3 = [number, number, number]

/** 몽글몽글한 잎 덩어리 (가운데가 밝고 바깥이 살짝 진함) */
const BLOBS: [number, number, number, number, number][] = [
  [0, 2.1, 0, 1.0, 0],
  [0.62, 1.75, 0.25, 0.72, 1],
  [-0.6, 1.8, -0.1, 0.74, 1],
  [0.15, 1.7, -0.62, 0.66, 1],
  [-0.2, 1.65, 0.62, 0.64, 1],
  [0.2, 2.75, 0.1, 0.68, 2],
  [-0.35, 2.55, -0.3, 0.55, 2],
]
export function Tree({ position, scale = 1, color = WORLD.leaf }: { position: V3; scale?: number; color?: string }) {
  const tones = [color, softTone(color, 0.22, '#3F6B2A'), softTone(color, 0.4, '#FFFBE8')]
  return (
    <group position={position} scale={scale}>
      <Cyl radius={0.13} radiusBottom={0.2} height={1.5} position={[0, 0.75, 0]} color="#A77C5C" />
      {BLOBS.map(([x, y, z, r, t], i) => (
        <mesh key={i} position={[x, y, z]} castShadow>
          <sphereGeometry args={[r, 28, 20]} />
          <meshStandardMaterial color={tones[t]} roughness={0.7} />
        </mesh>
      ))}
    </group>
  )
}

/** 분홍 벚꽃 나무 (구역 색으로 물들일 수 있음) */
export function BlossomTree({ position, scale = 1 }: { position: V3; scale?: number }) {
  return <Tree position={position} scale={scale} color={WORLD.blossom} />
}

export function Bush({ position, r = 0.5, color = WORLD.leaf }: { position: V3; r?: number; color?: string }) {
  return (
    <mesh position={[position[0], position[1] + r * 0.6, position[2]]} scale={[1, 0.75, 1]} castShadow>
      <sphereGeometry args={[r, 20, 14]} />
      <meshStandardMaterial color={color} roughness={0.8} />
    </mesh>
  )
}

export function Planter({ position }: { position: V3 }) {
  return (
    <group position={position}>
      <Cyl radius={0.32} radiusBottom={0.26} height={0.5} position={[0, 0.25, 0]} color={WORLD.clayShade} />
      <Bush position={[0, 0.45, 0]} r={0.36} />
    </group>
  )
}

export function Bench({ position, rotation = 0 }: { position: V3; rotation?: number }) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <Block size={[1.5, 0.1, 0.5]} position={[0, 0.45, 0]} color="#E6CDB4" />
      <Block size={[1.5, 0.45, 0.08]} position={[0, 0.72, -0.22]} color="#E6CDB4" />
      {[-0.6, 0.6].map((x) => (
        <Block key={x} size={[0.1, 0.42, 0.42]} position={[x, 0.21, 0]} color="#C9B6A6" />
      ))}
    </group>
  )
}

export function Lamp({ position }: { position: V3 }) {
  return (
    <group position={position}>
      <Cyl radius={0.07} height={2.4} position={[0, 1.2, 0]} color="#5B4A52" />
      <mesh position={[0, 2.55, 0]}>
        <sphereGeometry args={[0.26, 20, 16]} />
        <meshStandardMaterial color="#FFF0C8" emissive={WORLD.glowWarm} emissiveIntensity={3.5} />
      </mesh>
      <mesh position={[0, 2.55, 0]}>
        <sphereGeometry args={[0.55, 16, 12]} />
        <meshBasicMaterial color="#FFE3A8" transparent opacity={0.18} depthWrite={false} />
      </mesh>
    </group>
  )
}

/** 꽃 무리 (작은 분홍 · 흰 · 노랑 송이) */
export function Flowers({ position, spread = 1 }: { position: V3; spread?: number }) {
  const cols = ['#F7AFCB', '#FFFFFF', '#FFD98A', '#E6A9F0']
  return (
    <group position={position}>
      <Bush position={[0, 0, 0]} r={0.5 * spread} color={WORLD.leaf} />
      {Array.from({ length: 7 }, (_, i) => {
        const a = (i / 7) * Math.PI * 2
        return (
          <mesh key={i} position={[Math.cos(a) * 0.35 * spread, 0.55 * spread, Math.sin(a) * 0.35 * spread]}>
            <sphereGeometry args={[0.12 * spread, 10, 8]} />
            <meshStandardMaterial color={cols[i % cols.length]} roughness={0.6} />
          </mesh>
        )
      })}
    </group>
  )
}
