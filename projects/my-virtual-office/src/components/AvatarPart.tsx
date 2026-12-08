import { createContext, useContext, useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { BackSide, Color, DataTexture, FrontSide, MeshBasicMaterial, NearestFilter, RedFormat, ShaderMaterial } from 'three'
import type { Group, Side, Texture } from 'three'

/* 만화(셀) 느낌: 명암을 3단으로 끊어 칠하고 검은 테두리 선 */
let toonRamp: DataTexture | null = null
export function toonGradient() {
  if (!toonRamp) {
    toonRamp = new DataTexture(new Uint8Array([168, 222, 255]), 3, 1, RedFormat)
    toonRamp.minFilter = toonRamp.magFilter = NearestFilter
    toonRamp.needsUpdate = true
  }
  return toonRamp
}
export const OUTLINE_COLOR = '#3B2B2E'

/*
 * 그림 셰이더: 밝은 쪽은 고른 색 그대로(팔레트와 같은 색), 그늘은 분홍빛 그림자 한 단계
 * 장면 조명 · 톤 매핑의 영향을 받지 않음 → 화면의 색이 팔레트 색과 같음
 */
const celCache = new Map<string, ShaderMaterial>()
export function celMaterial({ color, map, side, opacity, emissive }: { color: string; map?: Texture; side?: Side; opacity?: number; emissive?: string }) {
  const key = [color, map?.uuid ?? '', side ?? 0, opacity ?? 1, emissive ?? ''].join('|')
  let m = celCache.get(key)
  if (!m) {
    m = new ShaderMaterial({
      uniforms: {
        uColor: { value: new Color(color) },
        uMap: { value: map ?? null },
        uHasMap: { value: !!map },
        uOpacity: { value: opacity ?? 1 },
        uEmissive: { value: new Color(emissive ?? '#000000').multiplyScalar(emissive ? 0.45 : 0) },
      },
      vertexShader: `
        varying vec3 vN;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vN = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uColor;
        uniform sampler2D uMap;
        uniform bool uHasMap;
        uniform float uOpacity;
        uniform vec3 uEmissive;
        varying vec3 vN;
        varying vec2 vUv;
        void main() {
          vec3 base = uColor;
          if (uHasMap) base *= texture2D(uMap, vUv).rgb;
          vec3 n = normalize(vN);
          if (!gl_FrontFacing) n = -n;
          // 화면 왼쪽 위 앞에서 오는 빛 (그림처럼 항상 같은 방향)
          float l = dot(n, normalize(vec3(-0.35, 0.6, 0.72)));
          float lit = smoothstep(-0.02, 0.06, l);
          vec3 shade = base * vec3(0.84, 0.7, 0.72);
          gl_FragColor = vec4(mix(shade, base, lit) + uEmissive, uOpacity);
          #include <colorspace_fragment>
        }`,
      transparent: opacity !== undefined,
      depthWrite: opacity === undefined,
      side: side ?? FrontSide,
    })
    celCache.set(key, m)
  }
  return m
}
/** 양면 조각(머리카락 판 · 치마 등)은 뒷면이 보여서 선 대신 그대로 */
const DoubleSideValue = 2

/** 테두리 선: 같은 모양을 법선 방향으로 살짝 부풀려 뒷면만 진하게 칠함 (inverted hull) */
let outlineMat: MeshBasicMaterial | null = null
export function outlineMaterial() {
  if (!outlineMat) {
    outlineMat = new MeshBasicMaterial({ color: OUTLINE_COLOR, side: BackSide })
    outlineMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(normal) * 0.011;')
    }
  }
  return outlineMat
}

export type V3 = [number, number, number]

/** 아바타를 이루는 기본 조각 (재질만 바꿔 끼움) */
export function Part({
  children,
  color,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = [1, 1, 1],
  roughness = 0.6,
  metalness = 0,
  opacity,
  emissive,
  side,
  map,
  flat,
  outline = true,
}: {
  children: ReactNode
  color: string
  position?: V3
  rotation?: V3
  scale?: V3
  roughness?: number
  metalness?: number
  opacity?: number
  emissive?: string
  side?: Side
  map?: Texture
  flat?: boolean
  /** 테두리 선 (투명한 조각은 자동으로 끔) */
  outline?: boolean
}) {
  const transparent = opacity !== undefined
  void roughness
  void flat
  return (
    <mesh position={position} rotation={rotation} scale={scale} castShadow={!transparent}>
      {children}
      {metalness > 0.3 ? (
        // 금속(갑옷 · 단추)은 반짝임을 살림
        <meshStandardMaterial key={`${map ? map.uuid : 'plain'}|${side ?? 0}|${transparent}`} color={color} map={map ?? null} roughness={0.3} metalness={metalness} side={side ?? FrontSide} />
      ) : (
        <primitive object={celMaterial({ color, map, side, opacity, emissive })} attach="material" />
      )}
      {/* 테두리 선 (같은 모양을 한 번 더, 뒷면만) */}
      {outline && !transparent && side !== DoubleSideValue && (
        <mesh material={outlineMaterial()} renderOrder={-1}>
          {children}
        </mesh>
      )}
    </mesh>
  )
}

/* ---------------- 관절 (팔 · 다리) — 동작 애니메이션용 ---------------- */

export interface Rig {
  arm: Record<number, Set<Group>>
  leg: Record<number, Set<Group>>
}
export const newRig = (): Rig => ({ arm: { [-1]: new Set(), 1: new Set() }, leg: { [-1]: new Set(), 1: new Set() } })
export const RigContext = createContext<Rig | null>(null)

function useJoint(kind: 'arm' | 'leg', side: number) {
  const rig = useContext(RigContext)
  const ref = useRef<Group>(null)
  useEffect(() => {
    const g = ref.current
    if (!rig || !g) return
    rig[kind][side].add(g)
    return () => {
      rig[kind][side].delete(g)
    }
  }, [rig, kind, side])
  return ref
}

/** 어깨 관절: 이 안의 모든 조각이 팔과 함께 움직임 (s = -1 오른쪽, 1 왼쪽) */
export function Shoulder({ s, children }: { s: number; children: ReactNode }) {
  const ref = useJoint('arm', s)
  return (
    <group ref={ref} position={[s * 0.25, 0.62, 0]} rotation={[0, 0, s * 0.34]}>
      {children}
    </group>
  )
}

export const HIP_Y = 0.33
/** 골반 관절: 다리 · 양말 · 신발을 함께 돌림 */
export function Hip({ s, children }: { s: number; children: ReactNode }) {
  const ref = useJoint('leg', s)
  return (
    <group ref={ref} position={[0, HIP_Y, 0]}>
      <group position={[0, -HIP_Y, 0]}>{children}</group>
    </group>
  )
}
