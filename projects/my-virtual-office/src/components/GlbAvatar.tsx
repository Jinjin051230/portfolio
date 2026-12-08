import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useAnimations, useGLTF } from '@react-three/drei'
import { Box3, Vector3 } from 'three'
import type { AnimationClip, Group, Object3D } from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { ActionPlay } from '../features/avatar/actions'
import { ACTIONS, actionLive } from '../features/avatar/actions'
import type { ModelAnim, ModelEntry } from '../features/avatar/glbModels'
import EmojiBubble from './EmojiBubble'

/*
 * 3D 모델(GLB) 캐릭터 — Meshy · Tripo 등으로 만든 모델 + 동작
 * 키를 다른 캐릭터와 맞추고(발끝이 바닥), 상태에 맞는 동작을 부드럽게 바꿔 틂
 * 동작 파일이 없으면 모델 안에 든 동작 이름(walk · idle …)으로 찾고, 그것도 없으면 살짝 숨쉬듯 움직임
 */

/** 앱의 상태 → 틀 동작 (없으면 다음 후보) */
function wantedClips(walking: boolean, live: string | null): ModelAnim[] {
  if (walking) return ['walk', 'run', 'idle']
  switch (live) {
    case 'sit':
    case 'sitread':
    case 'meditate':
    case 'pray':
    case 'work':
      return ['sit', 'idle']
    case 'run':
      return ['run', 'walk', 'idle']
    case 'wave':
    case 'heart':
    case 'point':
      return ['wave', 'idle']
    case 'cheer':
      return ['cheer', 'jump', 'wave', 'idle']
    case 'dance':
      return ['dance', 'wave', 'idle']
    case 'jump':
      return ['jump', 'cheer', 'idle']
    case 'lie':
      return ['lie', 'idle']
    case 'bow':
      return ['bow', 'idle']
    default:
      return ['idle']
  }
}

/** 모델 안에 든 동작 이름을 우리 이름으로 짐작 (예: "Armature|Walking" → walk) */
function guessName(name: string): ModelAnim | null {
  const n = name.toLowerCase()
  if (/walk/.test(n)) return 'walk'
  if (/run|jog/.test(n)) return 'run'
  if (/sit/.test(n)) return 'sit'
  if (/wave|hello|greet/.test(n)) return 'wave'
  if (/danc/.test(n)) return 'dance'
  if (/jump/.test(n)) return 'jump'
  if (/idle|stand|breath/.test(n)) return 'idle'
  return null
}

export default function GlbAvatar({ entry, walking = false, action, animate = true }: { entry: ModelEntry; walking?: boolean; action?: ActionPlay | null; animate?: boolean }) {
  const animKeys = Object.keys(entry.anims) as ModelAnim[]
  const main = useGLTF(entry.model)
  // 동작 파일이 없으면 모델 파일을 한 번 더 (이미 불러온 것이라 그대로 씀) — 빈 목록은 로더가 싫어함
  const extras = useGLTF(animKeys.length ? animKeys.map((k) => entry.anims[k]!) : [entry.model])
  const root = useRef<Group>(null)

  // 같은 모델을 여러 사람이 써도 따로 움직이게 복제 (뼈대 포함)
  const { object, scale, offset } = useMemo(() => {
    const obj = cloneSkinned(main.scene) as Object3D
    obj.traverse((o) => {
      o.castShadow = true
      o.frustumCulled = false
    })
    const box = new Box3().setFromObject(obj)
    const size = box.getSize(new Vector3())
    const s = size.y > 0 ? entry.height / size.y : 1
    const c = box.getCenter(new Vector3())
    return { object: obj, scale: s, offset: new Vector3(-c.x * s, -box.min.y * s, -c.z * s) }
  }, [main.scene, entry.height])

  // 동작 모으기: 동작 파일은 파일 이름으로, 모델 안의 동작은 이름을 짐작
  const clips = useMemo(() => {
    const out: AnimationClip[] = []
    const seen = new Set<string>()
    if (animKeys.length) animKeys.forEach((k, i) => {
      const c = extras[i]?.animations[0]
      if (c && !seen.has(k)) {
        const cc = c.clone()
        cc.name = k
        out.push(cc)
        seen.add(k)
      }
    })
    for (const c of main.animations) {
      const k = guessName(c.name)
      if (k && !seen.has(k)) {
        const cc = c.clone()
        cc.name = k
        out.push(cc)
        seen.add(k)
      }
    }
    // 이름을 모르는 동작 하나뿐이면 그걸 기본 동작으로
    if (!out.length && main.animations[0]) {
      const cc = main.animations[0].clone()
      cc.name = 'idle'
      out.push(cc)
    }
    return out
  }, [main.animations, extras]) // eslint-disable-line react-hooks/exhaustive-deps

  const { actions } = useAnimations(clips, root)
  const started = useRef(0)
  useEffect(() => {
    started.current = performance.now() / 1000
  }, [action?.seq])

  // 매 프레임: 지금 상태에 맞는 동작으로 (손 흔들기처럼 짧은 동작이 끝나면 다시 서 있기)
  const current = useRef<string | null>(null)
  const bob = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (animate) {
      const tau = performance.now() / 1000 - started.current
      const live = action && actionLive(action.id, tau) ? action.id : null
      const want = wantedClips(walking, live).find((k) => actions[k]) ?? null
      if (current.current !== want) {
        const prev = current.current ? actions[current.current] : null
        const next = want ? actions[want] : null
        next?.reset().fadeIn(0.25).play()
        prev?.fadeOut(0.25)
        current.current = want
      }
    }
    // 동작이 하나도 없으면 살짝 위아래로 (걸을 땐 통통)
    if (!bob.current || clips.length) return
    const t = clock.getElapsedTime()
    bob.current.position.y = walking ? Math.abs(Math.sin(t * 9)) * 0.05 : Math.abs(Math.sin(t * 1.8)) * 0.012
  })

  return (
    <>
      <group ref={bob}>
        <group ref={root} rotation={[0, entry.rotationY, 0]}>
          <group position={offset} scale={scale}>
            <primitive object={object} />
          </group>
        </group>
      </group>
      <EmojiBubble emoji={ACTIONS.find((a) => a.id === action?.id)?.emoji} seq={action?.seq} y={1.85} />
    </>
  )
}
