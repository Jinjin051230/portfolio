import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { SphereGeometry } from 'three'
import type { Group } from 'three'
import { Part, RigContext, celMaterial, newRig, outlineMaterial } from './AvatarPart'
import Wardrobe, { Headwear } from './AvatarWardrobe'
import Hair from './AvatarHair'
import GlbAvatar from './GlbAvatar'
import { useModelEntry } from '../features/avatar/glbModels'
import { normalizeAvatar } from '../features/avatar/avatarTypes'
import type { Avatar, FaceShape } from '../features/avatar/avatarTypes'
import { getFaceTexture } from '../features/avatar/faceTexture'
import { actionLive, holdsBook, poseFor } from '../features/avatar/actions'
import type { ActionPlay } from '../features/avatar/actions'
import EmojiBubble from './EmojiBubble'
import { ACTIONS } from '../features/avatar/actions'
import { softTone } from '../scenes/roomThemes'

/* 3D 캐릭터: 하나의 기본 몸체에 머리 · 피부 · 옷 · 모자 재질만 바꿔 끼우는 구조
 * (나중에 Blender GLB로 교체해도 Avatar 데이터 구조는 그대로) */


const HEAD_Y = 1.02
/** 몸 세로 배율 · 머리 올림 · 머리 크기 (약 2.7등신) */
/* 기본 체형: 2등신 꼬마 (머리가 키의 절반 · 작은 콩 몸 · 짧은 팔다리 · 귀) */
const BODY_SY = 0.85
const BODY_SX = 0.86
const HEAD_LIFT = -0.04
const HEAD_S = 1.35
const HEAD_R = 0.3

function Hat({ style, color }: { style: Avatar['hatStyle']; color: string }) {
  const y = HEAD_Y
  switch (style) {
    case 'baseball':
      return (
        <>
          <Part color={color} position={[0, y + 0.04, -0.01]}>
            <sphereGeometry args={[HEAD_R + 0.045, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.4]} />
          </Part>
          <Part color={color} position={[0, y + 0.13, 0.27]} scale={[1, 1, 1.3]}>
            <cylinderGeometry args={[0.19, 0.19, 0.025, 28, 1, false, -Math.PI / 2, Math.PI]} />
          </Part>
          <Part color={softTone(color, 0.3, '#FFFFFF')} position={[0, y + HEAD_R + 0.05, 0]}>
            <sphereGeometry args={[0.035, 12, 8]} />
          </Part>
        </>
      )
    case 'beanie':
      return (
        <>
          <Part color={color} position={[0, y + 0.03, 0]} roughness={0.9}>
            <sphereGeometry args={[HEAD_R + 0.05, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.42]} />
          </Part>
          <Part color={softTone(color, 0.15, '#000000')} position={[0, y + 0.11, 0]} rotation={[Math.PI / 2, 0, 0]} roughness={0.9}>
            <torusGeometry args={[HEAD_R + 0.03, 0.045, 10, 32]} />
          </Part>
          <Part color={softTone(color, 0.4, '#FFFFFF')} position={[0, y + HEAD_R + 0.1, 0]} roughness={1}>
            <sphereGeometry args={[0.075, 14, 10]} />
          </Part>
        </>
      )
    case 'bucket':
      return (
        <>
          <Part color={color} position={[0, y + 0.22, 0]}>
            <cylinderGeometry args={[0.22, 0.3, 0.22, 28]} />
          </Part>
          <Part color={color} position={[0, y + 0.11, 0]}>
            <cylinderGeometry args={[0.44, 0.44, 0.025, 32]} />
          </Part>
          <Part color={softTone(color, 0.2, '#000000')} position={[0, y + 0.14, 0]}>
            <cylinderGeometry args={[0.305, 0.305, 0.05, 28]} />
          </Part>
        </>
      )
    case 'beret':
      return (
        <>
          <Part color={color} position={[0.05, y + 0.27, -0.03]} rotation={[0, 0, -0.25]} scale={[1.15, 0.33, 1.15]} roughness={0.95}>
            <sphereGeometry args={[HEAD_R + 0.02, 28, 14]} />
          </Part>
          <Part color={color} position={[0.03, y + 0.39, -0.03]} roughness={0.95}>
            <cylinderGeometry args={[0.015, 0.02, 0.06, 8]} />
          </Part>
        </>
      )
    case 'crown': {
      const points = Array.from({ length: 6 }, (_, i) => (i / 6) * Math.PI * 2)
      return (
        <group position={[0, y + HEAD_R + 0.02, 0]}>
          <Part color={color} position={[0, 0.05, 0]} metalness={0.6} roughness={0.3}>
            <cylinderGeometry args={[0.2, 0.2, 0.1, 24, 1, true]} />
          </Part>
          {points.map((a) => (
            <group key={a}>
              <Part color={color} position={[Math.sin(a) * 0.19, 0.15, Math.cos(a) * 0.19]} metalness={0.6} roughness={0.3}>
                <coneGeometry args={[0.04, 0.12, 8]} />
              </Part>
              <Part color="#E64980" position={[Math.sin(a) * 0.2, 0.05, Math.cos(a) * 0.2]}>
                <sphereGeometry args={[0.022, 8, 6]} />
              </Part>
            </group>
          ))}
        </group>
      )
    }
    default:
      return null
  }
}

/* ---------------- 얼굴형 (3~4등신 데포르메: 큰 두상 + 턱만 모양이 바뀜) ---------------- */

/** t = 턱 쪽으로 내려간 정도(0~1) → 가로 폭 배율 */
const JAW: Record<FaceShape, { w: (t: number) => number; y: number }> = {
  // 애니 데포르메: 볼은 통통하게 유지하고 턱만 부드럽게 좁아짐
  oval: { w: (t) => 1 - 0.3 * Math.pow(t, 2.2), y: 0.98 },
  round: { w: (t) => 1 - 0.12 * t * t, y: 0.9 },
  heart: { w: (t) => 1 + 0.03 * t - 0.42 * Math.pow(t, 2.6), y: 1.02 },
  square: { w: (t) => 1 + 0.12 * t * t - 0.22 * Math.pow(t, 6), y: 0.88 },
  triangle: { w: (t) => 1 - 0.34 * Math.pow(t, 1.4), y: 1.04 },
}

const geoCache = new Map<string, SphereGeometry>()
function headGeo(shape: FaceShape, r: number, args: number[] = []) {
  const key = `${shape}|${r}|${args.join(',')}`
  const hit = geoCache.get(key)
  if (hit) return hit
  const g = new SphereGeometry(r, 48, 32, ...args)
  const pos = g.attributes.position
  const jaw = JAW[shape]
  const start = -0.08 * r // 눈 바로 아래부터 턱 모양 적용
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    if (y >= start) continue
    const t = Math.min(1, (start - y) / (r + start))
    const w = jaw.w(t)
    pos.setX(i, pos.getX(i) * w)
    pos.setZ(i, pos.getZ(i) * (1 - 0.12 * t * t))
    pos.setY(i, start + (y - start) * jaw.y)
  }
  g.computeVertexNormals()
  geoCache.set(key, g)
  return g
}

/** 사람 캐릭터 (발끝이 원점, 키 약 1.4) — 3D 모델 캐릭터를 골랐으면 그 모델로 */
export function Avatar3D(props: { avatar: Avatar; animate?: boolean; walking?: boolean; action?: ActionPlay | null }) {
  const a = normalizeAvatar(props.avatar)
  const entry = useModelEntry(a.model)
  if (a.model && entry) {
    return (
      // 모델을 불러오는 동안은 직접 꾸민 캐릭터로
      <Suspense fallback={<ModelAvatar {...props} />}>
        <GlbAvatar entry={entry} walking={props.walking} action={props.action} animate={props.animate} />
      </Suspense>
    )
  }
  return <ModelAvatar {...props} />
}

function ModelAvatar({
  avatar: raw,
  animate = true,
  walking = false,
  action,
}: {
  avatar: Avatar
  animate?: boolean
  walking?: boolean
  action?: ActionPlay | null
}) {
  const avatar = normalizeAvatar(raw)
  const body = useRef<Group>(null)
  const head = useRef<Group>(null)
  const book = useRef<Group>(null)
  const rig = useMemo(newRig, [])
  const started = useRef(0)
  useEffect(() => {
    started.current = performance.now() / 1000
  }, [action?.seq])
  useFrame(({ clock }, dt) => {
    if (!animate || !body.current) return
    const t = clock.getElapsedTime()
    const tau = performance.now() / 1000 - started.current
    const live = action && actionLive(action.id, tau) ? action.id : null
    const p = poseFor(live, tau, walking, t)
    const k = Math.min(1, dt * 12)
    const b = body.current
    const idle = live || walking ? 0 : Math.abs(Math.sin(t * 1.8)) * 0.015
    b.position.y += (p.y + idle - b.position.y) * k
    b.rotation.x += (p.tiltX - b.rotation.x) * k
    b.rotation.y += (p.spin - b.rotation.y) * k
    b.rotation.z = live ? 0 : Math.sin(t * 0.9) * 0.02
    for (const s of [-1, 1]) {
      for (const g of rig.arm[s]) {
        g.rotation.x += (p.arm[s].x - g.rotation.x) * k
        const zt = s * 0.34 + s * p.arm[s].z
        g.rotation.z += (zt - g.rotation.z) * k
      }
      for (const g of rig.leg[s]) g.rotation.x += (p.leg[s] - g.rotation.x) * k
    }
    if (book.current) book.current.visible = !walking && holdsBook(live)
    if (head.current) {
      head.current.rotation.x += (p.headX - head.current.rotation.x) * k
      head.current.rotation.z += (p.headZ - head.current.rotation.z) * k
    }
  })
  const face = getFaceTexture(avatar)
  return (
    <RigContext.Provider value={rig}>
    <group ref={body}>
      {/* 3~4등신 데포르메: 몸을 조금 늘리고 머리는 살짝 작게 */}
      <group scale={[BODY_SX, BODY_SY, BODY_SX]}>
        <Wardrobe avatar={avatar} />
        <Part color={avatar.skin} position={[0, 0.86, 0]}>
          <cylinderGeometry args={[0.06, 0.07, 0.08, 12]} />
        </Part>
      </group>
      {/* 책 (책 읽기 동작일 때만) */}
      <group ref={book} visible={false} position={[0, 0.52, 0.27]} rotation={[-0.55, 0, 0]}>
        <mesh position={[-0.085, 0, 0]} rotation={[0, 0.18, 0]} castShadow>
          <boxGeometry args={[0.16, 0.22, 0.02]} />
          <meshStandardMaterial color="#C65D4A" roughness={0.8} />
        </mesh>
        <mesh position={[0.085, 0, 0]} rotation={[0, -0.18, 0]} castShadow>
          <boxGeometry args={[0.16, 0.22, 0.02]} />
          <meshStandardMaterial color="#C65D4A" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0, 0.012]}>
          <boxGeometry args={[0.3, 0.2, 0.012]} />
          <meshStandardMaterial color="#FFF8EC" roughness={0.9} />
        </mesh>
      </group>
      <group ref={head} position={[0, HEAD_Y + HEAD_LIFT, 0]} scale={[HEAD_S, HEAD_S, HEAD_S]}>
        <group position={[0, -HEAD_Y, 0]}>
          <mesh position={[0, HEAD_Y, 0]} geometry={headGeo(avatar.faceShape, HEAD_R)} castShadow>
            <primitive object={celMaterial({ color: avatar.skin })} attach="material" />
          </mesh>
          <mesh position={[0, HEAD_Y, 0]} geometry={headGeo(avatar.faceShape, HEAD_R)} material={outlineMaterial()} />
          <mesh position={[0, HEAD_Y, 0]} geometry={headGeo(avatar.faceShape, HEAD_R + 0.003, [Math.PI / 2 - 0.85, 1.7, Math.PI / 2 - 0.75, 1.5])}>
            <meshBasicMaterial map={face} transparent alphaTest={0.02} polygonOffset polygonOffsetFactor={-2} depthWrite={false} toneMapped={false} />
          </mesh>
          {/* 귀 (머리 옆, 눈높이 조금 아래) */}
          {[-1, 1].map((sd) => (
            <mesh key={sd} position={[sd * HEAD_R * 0.97, HEAD_Y - 0.05, -0.01]} scale={[0.5, 0.85, 0.75]} castShadow>
              <sphereGeometry args={[0.075, 16, 12]} />
              <primitive object={celMaterial({ color: avatar.skin })} attach="material" />
            </mesh>
          ))}
          <Hair style={avatar.hairStyle} color={avatar.hair} hat={avatar.hatStyle} cy={HEAD_Y} headR={HEAD_R} />
          <Hat style={avatar.hatStyle} color={avatar.hatColor} />
          {/* 의상 세트의 머리 장식 (모자를 따로 고르면 그 모자가 우선) */}
          {avatar.hatStyle === 'none' && <Headwear outfit={avatar.outfit} main={avatar.clothes} point={avatar.bottom} cy={HEAD_Y} R={HEAD_R} />}
        </group>
      </group>
    </group>
    <EmojiBubble emoji={ACTIONS.find((a) => a.id === action?.id)?.emoji} seq={action?.seq} y={1.85} />
    </RigContext.Provider>
  )
}

/** 게스트 · 승인 대기 유령 (반투명, 떠다님) */
export function Ghost3D({ seed = 0, tint = '#EAF4FF' }: { seed?: number; tint?: string }) {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (!ref.current) return
    const t = clock.getElapsedTime() + seed * 1.7
    ref.current.position.y = 0.35 + Math.sin(t * 1.6) * 0.08
    ref.current.rotation.y = Math.sin(t * 0.5) * 0.4
  })
  const skirt = Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2)
  return (
    <group ref={ref}>
      <Part color={tint} position={[0, 0.62, 0]} opacity={0.72} emissive="#BFE3FF">
        <sphereGeometry args={[0.3, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
      </Part>
      <Part color={tint} position={[0, 0.46, 0]} opacity={0.72} emissive="#BFE3FF">
        <cylinderGeometry args={[0.29, 0.33, 0.36, 28, 1, true]} />
      </Part>
      {skirt.map((a) => (
        <Part key={a} color={tint} position={[Math.sin(a) * 0.27, 0.28, Math.cos(a) * 0.27]} opacity={0.72} emissive="#BFE3FF">
          <sphereGeometry args={[0.075, 10, 8]} />
        </Part>
      ))}
      {[-0.09, 0.09].map((x) => (
        <Part key={x} color="#2B2D3A" position={[x, 0.64, 0.27]} scale={[1, 1.3, 0.5]}>
          <sphereGeometry args={[0.035, 10, 8]} />
        </Part>
      ))}
      <pointLight position={[0, 0.5, 0]} color="#BFE3FF" intensity={0.8} distance={1.6} decay={2} />
    </group>
  )
}
