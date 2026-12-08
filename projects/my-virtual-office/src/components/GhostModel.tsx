import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BackSide, DoubleSide, LatheGeometry, Vector2 } from 'three'
import type { Group } from 'three'
import { ACTIONS, actionLive } from '../features/avatar/actions'
import type { ActionPlay } from '../features/avatar/actions'
import EmojiBubble from './EmojiBubble'

/* 회색 유령 — 동그란 머리에서 흘러내리는 천, 짧은 팔, 까만 눈 · 분홍 볼 · ω 입 (승인 대기 · 보기 전용) */

/** 링크 게스트: gray200 · 승인 대기: Warm Gray 1 */
export const GHOST_TONES = { guest: '#C9CDD2', pending: '#D7D2CB' } as const
export type GhostTone = keyof typeof GHOST_TONES
const LINE = '#4A4D57'

function ghostBody(scale = 1) {
  const profile = [
    [0.001, 1.0],
    [0.12, 0.985],
    [0.22, 0.94],
    [0.29, 0.86],
    [0.33, 0.75],
    [0.345, 0.62],
    [0.36, 0.48],
    [0.39, 0.33],
    [0.43, 0.18],
    [0.47, 0.06],
    [0.48, 0.02],
  ]
    .reverse() // 아래 → 위 순서여야 면이 바깥을 향함
    .map(([r, y]) => new Vector2(r * scale, y + (scale - 1) * 0.6))
  const g = new LatheGeometry(profile, 48)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const th = Math.atan2(x, z)
    // 아래로 갈수록 뒤로 살짝 날리고, 밑단은 물결
    const low = Math.max(0, 0.55 - y) / 0.55
    const wave = y < 0.2 ? Math.sin(th * 4 + 0.6) * 0.045 * (0.2 - y) / 0.18 : 0
    pos.setXYZ(i, x + low * low * 0.06, y + wave, z - low * low * 0.12)
  }
  g.computeVertexNormals()
  return g
}

const BODY = ghostBody()
const OUTLINE = ghostBody(1.04)

export function GrayGhost({ seed = 0, moving = false, action, tone = 'guest' }: { seed?: number; moving?: boolean; action?: ActionPlay | null; tone?: GhostTone }) {
  const GHOST = GHOST_TONES[tone]
  const ref = useRef<Group>(null)
  const armR = useRef<Group>(null)
  const armL = useRef<Group>(null)
  const started = useRef(0)
  useEffect(() => {
    started.current = performance.now() / 1000
  }, [action?.seq])
  useFrame(({ clock }, dt) => {
    const t = clock.getElapsedTime() + seed * 1.7
    const tau = performance.now() / 1000 - started.current
    const live = action && actionLive(action.id, tau) ? action.id : null
    const g = ref.current
    if (g) {
      const hop = live === 'jump' || live === 'cheer' ? Math.abs(Math.sin(tau * 5)) * 0.35 : 0
      const sink = live === 'sit' ? -0.12 : 0
      g.position.y = 0.22 + sink + hop + Math.sin(t * 2) * 0.06
      g.rotation.z = Math.sin(t * 1.3) * (moving ? 0.08 : 0.04)
      const spinT = live === 'dance' ? tau * 5 : live === 'shy' ? Math.sin(tau * 3) * 0.4 : 0
      g.rotation.y += (spinT - g.rotation.y) * Math.min(1, dt * 10)
      g.rotation.x = live === 'bow' ? Math.sin(Math.min(1, tau / 1.5) * Math.PI) * 0.4 : 0
    }
    const k = Math.min(1, dt * 12)
    const swing = moving ? Math.sin(t * 8) * 0.25 : 0
    const up = (side: number) => {
      if (!live) return 0
      if (live === 'cheer' || live === 'heart' || live === 'dance') return 1.6 + Math.sin(tau * 9 + side) * 0.3
      if (live === 'wave' && side < 0) return 1.8 + Math.sin(tau * 11) * 0.4
      if ((live === 'point' || live === 'think') && side < 0) return 1.1
      return 0
    }
    if (armR.current) armR.current.rotation.z += (-1.0 - up(-1) - armR.current.rotation.z) * k
    if (armL.current) armL.current.rotation.z += (1.0 + up(1) - armL.current.rotation.z) * k
    if (armR.current) armR.current.rotation.x = swing
    if (armL.current) armL.current.rotation.x = -swing
  })
  return (
    <group>
    <group ref={ref}>
      <mesh geometry={BODY} castShadow>
        <meshStandardMaterial color={GHOST} roughness={0.7} side={DoubleSide} />
      </mesh>
      {/* 만화 같은 외곽선 */}
      <mesh geometry={OUTLINE} position={[0, -0.02, 0]}>
        <meshBasicMaterial color={LINE} side={BackSide} />
      </mesh>
      {/* 짧은 팔 (어깨에서 회전) */}
      {[-1, 1].map((s) => (
        <group key={s} ref={s < 0 ? armR : armL} position={[s * 0.33, 0.5, 0.06]}>
          <mesh position={[0, -0.08, 0]} castShadow>
            <capsuleGeometry args={[0.05, 0.1, 6, 10]} />
            <meshStandardMaterial color={GHOST} roughness={0.7} />
          </mesh>
        </group>
      ))}
      {/* 눈 */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.11, 0.72, 0.328]} rotation={[0, s * 0.3, 0]} scale={[0.048, 0.07, 0.025]}>
          <sphereGeometry args={[1, 14, 10]} />
          <meshStandardMaterial color="#141418" roughness={0.3} />
        </mesh>
      ))}
      {/* 분홍 볼 */}
      {[-1, 1].map((s) => (
        <mesh key={`c${s}`} position={[s * 0.21, 0.63, 0.278]} rotation={[0, s * 0.65, 0]} scale={[0.055, 0.032, 0.012]}>
          <sphereGeometry args={[1, 14, 10]} />
          <meshBasicMaterial color="#F4A7B0" transparent opacity={0.9} />
        </mesh>
      ))}
      {/* ω 입 */}
      {[-1, 1].map((s) => (
        <mesh key={`m${s}`} position={[s * 0.024, 0.665, 0.348]} rotation={[0, 0, Math.PI]}>
          <torusGeometry args={[0.022, 0.0065, 6, 14, Math.PI]} />
          <meshBasicMaterial color="#141418" />
        </mesh>
      ))}
    </group>
    <EmojiBubble emoji={ACTIONS.find((a) => a.id === action?.id)?.emoji} seq={action?.seq} y={1.45} />
    </group>
  )
}
