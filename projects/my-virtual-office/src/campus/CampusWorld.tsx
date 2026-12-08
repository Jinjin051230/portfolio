import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { MeshPhysicalMaterial } from 'three'
import type { Mesh } from 'three'
import { Block, Cyl } from '../components/Primitives'
import type { RoomId } from '../scenes/roomThemes'
import { ARCH, BUILDING_ROT, WORLD, ZONES, buildingSize, placeOf, rotOf, screenToWorld, toWorld, zoneById, zonePosition } from './campusData'
import type { Zone, ZoneId } from './campusData'
import { ZoneBuilding } from './Architecture'
import { Bench, BlossomTree, Bush, Flowers, Lamp, Tree } from './Nature'

/*
 * 하나의 파스텔 세계로 이어진 캠퍼스
 *  중앙 Main Hub(광장 · 분수 · 크리스털) → 보행로 → 건물 5개 → 건물 안 22개 방
 */

type V3 = [number, number, number]
const GROUND_R = 47
const HUB_R = 11

/* ---------------- 배치 계산 (한 번만) ---------------- */

/** 건물 앞 계단 끝 (보행로가 닿는 곳) */
function frontOf(z: Zone): V3 {
  const { depth } = buildingSize(z)
  // 광장 쪽을 향한 면으로 (앞줄 건물은 뒤쪽 입구)
  return z.spot[1] < 0 ? toWorld(z, [0, 0, -depth / 2 - 1.2]) : toWorld(z, [0, 0, depth / 2 + 2.4])
}

interface Seg {
  a: [number, number]
  b: [number, number]
}

function segments(): Seg[] {
  const segs: Seg[] = ZONES.map((z) => {
    const [fx, , fz] = frontOf(z)
    const d = Math.hypot(fx, fz)
    return { a: [(fx / d) * (HUB_R - 0.5), (fz / d) * (HUB_R - 0.5)], b: [fx, fz] }
  })
  const [gx, gz] = screenToWorld(0, -1.55)
  const d = Math.hypot(gx, gz)
  segs.push({ a: [(gx / d) * (HUB_R - 0.5), (gz / d) * (HUB_R - 0.5)], b: [gx, gz] })
  return segs
}

function distToSeg(p: [number, number], s: Seg) {
  const [ax, az] = s.a
  const [bx, bz] = s.b
  const t = Math.max(0, Math.min(1, ((p[0] - ax) * (bx - ax) + (p[1] - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)))
  return Math.hypot(p[0] - (ax + t * (bx - ax)), p[1] - (az + t * (bz - az)))
}

function insideBuilding(p: [number, number], pad: number) {
  return ZONES.some((z) => {
    const [px, , pz] = zonePosition(z)
    const dx = p[0] - px
    const dz = p[1] - pz
    const r = rotOf(z)
    const c = Math.cos(r)
    const s = Math.sin(r)
    const lx = dx * c - dz * s
    const lz = dx * s + dz * c
    const { outerWidth, depth } = buildingSize(z)
    return Math.abs(lx) < outerWidth / 2 + pad && lz > -depth / 2 - pad && lz < depth / 2 + 3.5 + pad
  })
}

const rand = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453
  return x - Math.floor(x)
}

function scatter(segs: Seg[]) {
  const trees: { p: V3; s: number; kind: 'blossom' | 'green' }[] = []
  const ok = (p: [number, number], pad = 1.6) =>
    Math.hypot(p[0], p[1]) > HUB_R + 2.5 && Math.hypot(p[0], p[1]) < GROUND_R - 2.5 && !insideBuilding(p, pad) && segs.every((s) => distToSeg(p, s) > 3.2) && trees.every((t) => Math.hypot(t.p[0] - p[0], t.p[2] - p[1]) > 3.6)
  // 광장 둘레
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + 0.1
    const p: [number, number] = [Math.cos(a) * (HUB_R + 3.5), Math.sin(a) * (HUB_R + 3.5)]
    if (ok(p, 1)) trees.push({ p: [p[0], 0, p[1]], s: 0.8 + rand(i) * 0.25, kind: i % 3 === 0 ? 'blossom' : 'green' })
  }
  // 캠퍼스 가장자리 숲
  for (let ring = 0; ring < 2; ring++) {
    const r = GROUND_R - 4 - ring * 4.5
    const n = 46 - ring * 8
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.07
      const p: [number, number] = [Math.cos(a) * (r + rand(i + ring * 50) * 2), Math.sin(a) * (r + rand(i + 9) * 2)]
      if (ok(p)) trees.push({ p: [p[0], 0, p[1]], s: 0.9 + rand(i * 3 + ring) * 0.45, kind: rand(i * 7 + ring) > 0.62 ? 'blossom' : 'green' })
    }
  }
  // 건물과 광장 사이 정원
  for (let i = 0; i < 60; i++) {
    const a = rand(i * 11) * Math.PI * 2
    const r = HUB_R + 5 + rand(i * 5) * 24
    const p: [number, number] = [Math.cos(a) * r, Math.sin(a) * r]
    if (ok(p, 2.2)) trees.push({ p: [p[0], 0, p[1]], s: 0.7 + rand(i * 13) * 0.4, kind: rand(i * 17) > 0.55 ? 'blossom' : 'green' })
  }
  return trees
}

/* ---------------- 조각 ---------------- */

function Path({ seg }: { seg: Seg }) {
  const [ax, az] = seg.a
  const [bx, bz] = seg.b
  const len = Math.hypot(bx - ax, bz - az)
  const rot = Math.atan2(bx - ax, bz - az)
  const mid: V3 = [(ax + bx) / 2, 0.03, (az + bz) / 2]
  const lamps = Math.floor(len / 7)
  return (
    <group position={mid} rotation={[0, rot, 0]}>
      <Block size={[4.2, 0.06, len]} position={[0, 0, 0]} color={WORLD.paving} roughness={0.7} />
      <Block size={[3.2, 0.08, len]} position={[0, 0.01, 0]} color={WORLD.plaza} roughness={0.6} />
      {Array.from({ length: lamps }, (_, i) =>
        [-1, 1].map((s) => <Lamp key={`${i}${s}`} position={[s * 2.6, 0, -len / 2 + (i + 0.5) * (len / lamps)]} />),
      )}
      {/* 길가 꽃 화단 */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 3.5, 0.15, 0]} scale={[1, 0.4, 1]}>
          <boxGeometry args={[1.2, 0.75, Math.max(0.1, len - 3)]} />
          <meshStandardMaterial color={WORLD.grass} roughness={0.75} />
        </mesh>
      ))}
      {Array.from({ length: Math.floor(len / 3) }, (_, i) =>
        [-1, 1].map((s) => <Flowers key={`${i}${s}`} position={[s * 3.5, 0.2, -len / 2 + 1.5 + i * 3]} spread={0.7} />),
      )}
    </group>
  )
}

/** 중앙 허브: 광장 + 둥근 분수 + 떠서 도는 크리스털 큐브 */
function MainHub() {
  const crystal = useRef<Mesh>(null)
  useFrame(({ clock }) => {
    const c = crystal.current
    if (!c) return
    const t = clock.getElapsedTime()
    c.rotation.y = t * 0.35
    c.position.y = 4.2 + Math.sin(t * 1.2) * 0.15
  })
  const crystalMat = useMemo(
    () =>
      new MeshPhysicalMaterial({
        color: WORLD.crystal,
        emissive: '#B9A2FF',
        emissiveIntensity: 0.55,
        roughness: 0.05,
        metalness: 0.1,
        clearcoat: 1,
        transparent: true,
        opacity: 0.78,
        envMapIntensity: 2,
      }),
    [],
  )
  return (
    <group>
      <Cyl radius={HUB_R} height={0.12} position={[0, 0.06, 0]} color={WORLD.plaza} roughness={0.55} />
      {[4.6, 7.6, 10.2].map((r) => (
        <mesh key={r} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.125, 0]}>
          <ringGeometry args={[r, r + 0.18, 64]} />
          <meshStandardMaterial color={WORLD.paving} roughness={0.7} />
        </mesh>
      ))}
      {/* 분수 */}
      <Cyl radius={4} radiusBottom={4.2} height={0.55} position={[0, 0.4, 0]} color={WORLD.clay} roughness={0.45} />
      <mesh position={[0, 0.66, 0]}>
        <cylinderGeometry args={[3.6, 3.6, 0.05, 48]} />
        <meshStandardMaterial color={WORLD.water} emissive="#A9DBF7" emissiveIntensity={0.35} roughness={0.1} transparent opacity={0.9} />
      </mesh>
      <Cyl radius={0.9} radiusBottom={1.2} height={1.4} position={[0, 1.3, 0]} color={WORLD.clay} roughness={0.45} />
      <Cyl radius={1.8} radiusBottom={1.3} height={0.3} position={[0, 2.1, 0]} color={WORLD.clay} roughness={0.45} />
      <mesh position={[0, 2.27, 0]}>
        <cylinderGeometry args={[1.6, 1.6, 0.04, 40]} />
        <meshStandardMaterial color={WORLD.water} emissive="#A9DBF7" emissiveIntensity={0.4} transparent opacity={0.9} />
      </mesh>
      {/* 크리스털 */}
      <mesh ref={crystal} position={[0, 4.2, 0]} rotation={[Math.PI / 4, 0, Math.atan(Math.SQRT1_2)]} material={crystalMat} castShadow>
        <boxGeometry args={[2.1, 2.1, 2.1]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 2.3, 0]}>
        <ringGeometry args={[0.8, 1.5, 48]} />
        <meshBasicMaterial color="#E7DDFF" transparent opacity={0.55} />
      </mesh>
      <pointLight position={[0, 4.2, 0]} color="#CDB8FF" intensity={18} distance={14} decay={2} />
      {/* 광장 벤치 · 꽃 */}
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8
        return (
          <group key={i}>
            <Bench position={[Math.cos(a) * 6.2, 0.12, Math.sin(a) * 6.2]} rotation={-a - Math.PI / 2} />
            <Flowers position={[Math.cos(a + 0.35) * 8.9, 0.12, Math.sin(a + 0.35) * 8.9]} spread={1.1} />
          </group>
        )
      })}
    </group>
  )
}

/** 앞쪽 입구 아치 */
function Gate() {
  const [gx, gz] = screenToWorld(0, -1.55)
  return (
    <group position={[gx, 0, gz]} rotation={[0, BUILDING_ROT, 0]}>
      {[-1, 1].map((s) => (
        <Block key={s} size={[1, 4.2, 1]} position={[s * 3.2, 2.1, 0]} color={WORLD.clay} roughness={0.5} />
      ))}
      <mesh position={[0, 4.2, 0]} castShadow>
        <torusGeometry args={[3.2, 0.45, 16, 48, Math.PI]} />
        <meshStandardMaterial color={WORLD.clay} roughness={0.5} />
      </mesh>
      <mesh position={[0, 4.2, 0]}>
        <torusGeometry args={[3.2, 0.12, 8, 48, Math.PI]} />
        <meshStandardMaterial color="#FFE6BF" emissive="#FFD69A" emissiveIntensity={2} />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <Block key={i} size={[6.4, 0.18, 0.7]} position={[0, 0.09 + i * 0.0, 1 + i * 0.7]} color={WORLD.stair} />
      ))}
      {[-1, 1].map((s) => (
        <group key={`f${s}`}>
          <Bush position={[s * 4.6, 0, 0.4]} r={0.8} color={WORLD.blossom} />
          <Bush position={[s * 5.6, 0, -0.6]} r={0.7} color={WORLD.leaf} />
        </group>
      ))}
    </group>
  )
}

/* ---------------- 캠퍼스 전체 ---------------- */

export function CampusWorld({
  zoneId,
  roomId,
  onPickZone,
  onPickRoom,
  challengeProgress = [],
}: {
  zoneId: ZoneId | null
  roomId: RoomId | null
  onPickZone: (id: ZoneId) => void
  onPickRoom: (id: RoomId) => void
  challengeProgress?: number[]
}) {
  const segs = useMemo(segments, [])
  const trees = useMemo(() => scatter(segs), [segs])
  return (
    <group>
      {/* 캠퍼스 전체 보기에서만 둥근 섬 바닥을 표시한다. 구역/방 보기에서는 건물 단면에 집중한다. */}
      {zoneId === null && <>
        <Cyl radius={GROUND_R} radiusBottom={GROUND_R - 1.5} height={1.6} position={[0, -0.8, 0]} color={WORLD.ground} roughness={0.8} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} receiveShadow>
          <circleGeometry args={[GROUND_R - 0.4, 96]} />
          <meshStandardMaterial color={WORLD.ground} roughness={0.7} />
        </mesh>
      </>}
      {/* 잔디 정원 (전체 캠퍼스에서 구역마다 표시) */}
      {ZONES.filter((z) => zoneId === null || z.id === zoneId).map((z) => {
        const [x, , zz] = zonePosition(z)
        const { outerWidth, depth } = buildingSize(z)
        return (
          <group key={z.id} position={[x, 0.012, zz]} rotation={[0, rotOf(z), 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} scale={[outerWidth / 2 + 1.2, depth / 2 + 1.15, 1]} receiveShadow>
              <circleGeometry args={[1, 64]} />
              <meshStandardMaterial color={WORLD.grass} roughness={0.88} />
            </mesh>
          </group>
        )
      })}

      {zoneId === null && <MainHub />}
      {zoneId === null && segs.map((s, i) => (
        <Path key={i} seg={s} />
      ))}
      {zoneId === null && <Gate />}

      {zoneId === null && trees.map((t, i) =>
        t.kind === 'blossom' ? (
          <BlossomTree key={i} position={t.p} scale={t.s * 1.35} />
        ) : (
          <Tree key={i} position={t.p} scale={t.s * 1.35} color={i % 3 === 0 ? WORLD.leafLight : WORLD.leaf} />
        ),
      )}

      {ZONES.filter((z) => zoneId === null || z.id === zoneId).map((z) => (
        <ZoneBuilding
          key={z.id}
          zone={z}
          campusMode={zoneId !== z.id}
          activeRoom={roomId}
          onPickZone={(zz) => onPickZone(zz.id)}
          onPickRoom={onPickRoom}
          challengeProgress={challengeProgress}
        />
      ))}
    </group>
  )
}

/** 캠퍼스용 조명 (넓은 그림자 범위) — OfficeScene 의 기존 해 대신 */
export function CampusLights() {
  return (
    <>
      <ambientLight intensity={0.54} color="#FFF2EA" />
      <hemisphereLight args={['#FFF6EE', '#E9C9DC', 0.72]} />
      <directionalLight
        color="#FFE9D2"
        position={[30, 60, 20]}
        intensity={1.25}
        castShadow
        shadow-mapSize-width={4096}
        shadow-mapSize-height={4096}
        shadow-camera-left={-62}
        shadow-camera-right={62}
        shadow-camera-top={62}
        shadow-camera-bottom={-62}
        shadow-camera-near={1}
        shadow-camera-far={160}
        shadow-bias={-0.0003}
      />
    </>
  )
}

/* ---------------- 카메라 · 라벨 위치 ---------------- */

/** 보는 대상에 맞춘 카메라 목표: target + 화면에 들어와야 할 크기(월드 단위) */
export function campusGoal({ zoneId, roomId }: { zoneId: ZoneId | null; roomId: RoomId | null }): { target: V3; span: number } {
  if (roomId) {
    const p = placeOf(roomId)
    const [x, y, z] = p.world
    return { target: [x, y + 1.3, z], span: 8.5 }
  }
  if (zoneId) {
    const z = zoneById(zoneId)
    const { outerWidth, height } = buildingSize(z)
    return { target: toWorld(z, [0, height / 2, 0]), span: Math.max(outerWidth + 5, height * 2.2) }
  }
  return { target: [0, 0, -4], span: GROUND_R * 2.05 }
}

export function roomAnchor(id: RoomId): V3 {
  const p = placeOf(id)
  const z = zoneById(p.zone)
  return toWorld(z, [p.local[0], p.local[1] + ARCH.wallH + 0.15, 0.6])
}

export function zoneAnchor(id: ZoneId): V3 {
  const z = zoneById(id)
  const { height, depth } = buildingSize(z)
  return toWorld(z, [0, height + depth / 2 + 1.2, 0])
}

export const hubAnchor = (): V3 => [0, 6.2, 0]
