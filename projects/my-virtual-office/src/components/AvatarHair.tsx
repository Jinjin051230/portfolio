import { BufferGeometry, DoubleSide, Float32BufferAttribute } from 'three'
import { Part } from './AvatarPart'
import type { V3 } from './AvatarPart'
import type { Avatar, HairStyle } from '../features/avatar/avatarTypes'
import { softTone } from '../scenes/roomThemes'

/*
 * 머리카락 (애니 데포르메 스타일)
 *  - 두피 머리: 이마선 · 귀 위 · 뒷목까지 깔끔하게 끝나는 머리 (얼굴은 절대 감싸지 않음)
 *  - 앞머리: 이마를 덮는 하나의 커튼, 아래 끝만 가닥 모양 (일자 · 옆가르마 · 가운데 가르마 · 짧게 · 삐죽)
 *  - 옆머리: 얼굴 옆을 따라 내려오는 납작한 가닥
 *  - 뒷머리: 단발 · 긴 머리 · 웨이브 / 포니테일 · 트윈테일 · 똥머리
 * 좌표: 머리 중심(0, cy, 0), 앞 = +z, 각도 a 는 앞에서 +x 쪽으로
 */

type Pt = [number, number, number]

/** u(0~1) · v(0~1) 격자를 따라 점을 만들어 면으로 잇기 */
function patch(cols: number, rows: number, f: (u: number, v: number) => Pt) {
  const pos: number[] = []
  const idx: number[] = []
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) pos.push(...f(i / cols, j / rows))
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i
      const b = a + cols + 1
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

const cache = new Map<string, BufferGeometry>()
const memo = (key: string, make: () => BufferGeometry) => {
  let g = cache.get(key)
  if (!g) {
    g = make()
    cache.set(key, g)
  }
  return g
}

/** 방향(각도 a, 높이 ny) × 반지름 → 점 */
const onSphere = (a: number, ny: number, r: number): Pt => {
  const k = Math.sqrt(Math.max(0, 1 - ny * ny))
  return [Math.sin(a) * k * r, ny * r, Math.cos(a) * k * r]
}

/* ---------------- 두피 머리 ---------------- */

/** 머리가 끝나는 높이: 앞(이마) 높게 → 옆(귀 위) → 뒤(목) 낮게 */
function hairline(a: number, nape: number) {
  const c = Math.cos(a)
  return c >= 0 ? -0.1 + 0.42 * Math.pow(c, 1.4) : -0.1 + (0.1 + nape) * c
}

function scalpGeo(R: number, nape: number) {
  return memo(`scalp|${R}|${nape}`, () =>
    patch(64, 24, (u, v) => {
      const a = (u - 0.5) * Math.PI * 2
      const end = hairline(a, nape)
      const ny = 1 - v * (1 - end)
      // 정수리는 살짝 볼록하게
      const r = R * (1 + 0.035 * Math.max(0, ny))
      return onSphere(a, ny, r)
    }),
  )
}

/* ---------------- 앞머리 ---------------- */

export type BangsKind = 'blunt' | 'side' | 'center' | 'short' | 'spiky'

const BANGS: Record<BangsKind, { n: number; base: number; depth: number; sharp: number; width: number }> = {
  blunt: { n: 5, base: 0.2, depth: 0.022, sharp: 1.6, width: 1.2 },
  side: { n: 4, base: 0.18, depth: 0.025, sharp: 1.6, width: 1.25 },
  center: { n: 4, base: 0.16, depth: 0.025, sharp: 1.6, width: 1.25 },
  short: { n: 5, base: 0.28, depth: 0.02, sharp: 1.6, width: 1.15 },
  spiky: { n: 6, base: 0.32, depth: 0.12, sharp: 1.1, width: 1.15 },
}

function bangsGeo(kind: BangsKind, R: number) {
  const b = BANGS[kind]
  return memo(`bangs|${kind}|${R}`, () =>
    patch(180, 16, (u, v) => {
      // 가닥 끝: 뾰족머리만 톱니, 나머지는 부드러운 물결 (울퉁불퉁하지 않게)
      const s = (u * b.n) % 1
      const wave = kind === 'spiky' ? 1 - Math.abs(2 * s - 1) : 0.5 - 0.5 * Math.cos(2 * Math.PI * s)
      const tipDrop = b.depth * Math.pow(wave, b.sharp)
      let base = b.base
      const side = 2 * u - 1 // -1 왼쪽 관자놀이 … +1 오른쪽
      if (kind === 'side') base += 0.16 * (side + 1) * 0.5 - 0.06 // 왼쪽은 길게, 오른쪽은 짧게 → 한쪽으로 넘김
      if (kind === 'center') base += 0.22 * Math.exp(-Math.pow(side / 0.22, 2)) // 가운데가 갈라짐
      // 관자놀이 쪽은 살짝 길게 내려와 얼굴 옆을 감쌈
      const end = base - tipDrop - 0.22 * Math.pow(Math.abs(side), 4)
      const ny = 0.8 - v * (0.8 - end)
      let a = side * b.width
      if (kind === 'side') a += v * 0.22 // 넘긴 방향으로 휘어짐
      // 아래로 갈수록 살짝 들뜨게 (얼굴에 붙지 않게)
      const r = R * (1 + 0.035 * v)
      return onSphere(a, ny, r)
    }),
  )
}

/* ---------------- 뒷머리 (단발 · 긴 머리) ---------------- */

/** 얼굴 앞(open 각도)은 비워 둔 원통형 뒷머리. top~bottom 은 R 기준 높이 */
function backGeo(R: number, open: number, bottom: number, flare: number, wave: number) {
  return memo(`back|${R}|${open}|${bottom}|${flare}|${wave}`, () =>
    patch(56, 28, (u, v) => {
      const a = open + u * (Math.PI * 2 - 2 * open) // 뒤쪽만
      const y = 0.55 - v * (0.55 - bottom) // 머리 위쪽 → 아래
      let rr = y >= 0 ? Math.sqrt(Math.max(0, 1 - y * y)) : 1 + flare * Math.min(1, -y)
      if (wave && y < -0.3) rr *= 1 + wave * Math.sin(y * 18 + a * 3)
      // 끝은 살짝 안으로 말림
      if (v > 0.92) rr *= 1 - (v - 0.92) * 0.8
      const r = R * 1.05
      return [Math.sin(a) * rr * r, y * r, Math.cos(a) * rr * r]
    }),
  )
}

/* ---------------- 조각들 ---------------- */

function Mesh({ geo, color, y }: { geo: BufferGeometry; color: string; y: number }) {
  return (
    <Part color={color} position={[0, y, 0]} roughness={0.72} side={DoubleSide}>
      <primitive object={geo} attach="geometry" />
    </Part>
  )
}

/** 얼굴 옆으로 내려오는 납작한 가닥 */
function SideLock({ s, cy, R, length, color }: { s: number; cy: number; R: number; length: number; color: string }) {
  return (
    <group position={[s * R * 0.86, cy + R * 0.12, R * 0.5]} rotation={[0.12, s * 0.55, s * 0.04]}>
      <Part color={color} position={[0, -length / 2, 0]} scale={[0.7, 1, 0.38]} roughness={0.72}>
        <capsuleGeometry args={[0.06, length, 6, 12]} />
      </Part>
    </group>
  )
}

function Tail({ position, rotation, length, color, r = 0.09 }: { position: V3; rotation: V3; length: number; color: string; r?: number }) {
  return (
    <group position={position} rotation={rotation}>
      <Part color={color} position={[0, -length / 2, 0]} scale={[1, 1, 0.85]} roughness={0.72}>
        <capsuleGeometry args={[r, length, 8, 14]} />
      </Part>
      <Part color={color} position={[0, -length - r * 0.6, 0]} rotation={[Math.PI, 0, 0]} roughness={0.72}>
        <coneGeometry args={[r * 0.8, r * 1.8, 12]} />
      </Part>
    </group>
  )
}

/** 풍성함: 머리선 둘레의 몽글몽글한 덩어리 + 정수리 볼륨 + 바보털 (그림처럼 덩어리진 머리) */
function Fluff({ color, cy, R, nape, short }: { color: string; cy: number; R: number; nape: number; short: boolean }) {
  const lumps: { a: number; ny: number; r: number }[] = []
  // 옆 · 뒤 머리선 따라
  for (const a of [1.15, 1.5, 1.85, 2.25, 2.7, Math.PI]) {
    for (const s of a === Math.PI ? [1] : [-1, 1]) {
      const end = hairline(s * a, nape)
      lumps.push({ a: s * a, ny: end + 0.1, r: short ? 0.07 : 0.095 })
      lumps.push({ a: s * a + 0.18, ny: end + 0.32, r: short ? 0.08 : 0.1 })
    }
  }
  // 정수리 둘레
  for (const a of [0.5, 1.4, 2.3, Math.PI, -0.5, -1.4, -2.3]) lumps.push({ a, ny: 0.72, r: 0.11 })
  return (
    <>
      {false && lumps.map((l, i) => {
        const k = Math.sqrt(Math.max(0, 1 - l.ny * l.ny))
        const rr = R * 1.0
        return (
          <Part key={i} color={color} position={[Math.sin(l.a) * k * rr, cy + l.ny * rr, Math.cos(l.a) * k * rr]} scale={[1, 0.85, 1]} roughness={0.72}>
            <sphereGeometry args={[l.r, 14, 10]} />
          </Part>
        )
      })}
    </>
  )
}

const BANGS_OF: Record<HairStyle, BangsKind> = {
  bob: 'blunt',
  long: 'center',
  wavy: 'blunt',
  ponytail: 'side',
  twintails: 'blunt',
  bun: 'center',
  short: 'short',
  spiky: 'spiky',
  sidepart: 'side',
}

export default function Hair({ style, color, hat, cy, headR }: { style: HairStyle; color: string; hat: Avatar['hatStyle']; cy: number; headR: number }) {
  const R = headR * 1.05
  const tie = softTone(color, 0.35, '#000000')
  const bigHat = hat === 'beanie' || hat === 'bucket'
  const nape = style === 'short' || style === 'spiky' ? 0.5 : 0.62
  // 얼굴 옆 가닥은 구레나룻처럼 보여서 뺌 (앞머리 양끝이 관자놀이까지 내려와 얼굴을 감쌈)
  const lockLen = 0

  return (
    <>
      <Mesh geo={scalpGeo(R, nape)} color={color} y={cy} />
      {!bigHat && <Fluff color={color} cy={cy} R={headR} nape={nape} short={style === 'short' || style === 'spiky'} />}
      <Mesh geo={bangsGeo(BANGS_OF[style], R * 1.025)} color={color} y={cy} />
      {lockLen > 0 &&
        [-1, 1].map((s) => (
        <SideLock key={s} s={s} cy={cy} R={headR} length={lockLen} color={color} />
      ))}

      {style === 'bob' && <Mesh geo={backGeo(headR, 1.05, -0.85, 0.1, 0)} color={color} y={cy} />}
      {style === 'sidepart' && <Mesh geo={backGeo(headR, 1.2, -0.5, 0.06, 0)} color={color} y={cy} />}
      {style === 'long' && <Mesh geo={backGeo(headR, 1.15, -1.75, 0.12, 0)} color={color} y={cy} />}
      {style === 'wavy' && (
        <>
          <Mesh geo={backGeo(headR, 1.15, -1.6, 0.14, 0.05)} color={color} y={cy} />
          {[-1, 1].map((s) => (
            <Part key={s} color={color} position={[s * headR * 0.95, cy - headR * 1.5, headR * 0.15]} roughness={0.72}>
              <sphereGeometry args={[0.085, 14, 10]} />
            </Part>
          ))}
        </>
      )}

      {style === 'ponytail' && !bigHat && (
        <>
          <Part color={tie} position={[0, cy + headR * 0.42, -headR * 0.95]} rotation={[0.9, 0, 0]}>
            <torusGeometry args={[0.06, 0.025, 8, 16]} />
          </Part>
          <Tail position={[0, cy + headR * 0.42, -headR * 1.05]} rotation={[-0.4, 0, 0]} length={0.34} color={color} r={0.08} />
        </>
      )}
      {style === 'twintails' &&
        [-1, 1].map((s) => (
          <group key={s}>
            <Part color={tie} position={[s * headR * 0.92, cy + headR * 0.3, -headR * 0.35]}>
              <sphereGeometry args={[0.05, 10, 8]} />
            </Part>
            <Tail position={[s * headR * 1.02, cy + headR * 0.28, -headR * 0.38]} rotation={[0.1, 0, s * 0.3]} length={0.32} color={color} r={0.075} />
          </group>
        ))}
      {style === 'bun' && !bigHat && hat !== 'baseball' && (
        <>
          <Part color={color} position={[0, cy + headR * 1.08, -headR * 0.25]} roughness={0.72}>
            <sphereGeometry args={[0.15, 18, 14]} />
          </Part>
          <Part color={tie} position={[0, cy + headR * 0.78, -headR * 0.22]} rotation={[Math.PI / 2 - 0.25, 0, 0]}>
            <torusGeometry args={[0.1, 0.02, 8, 18]} />
          </Part>
        </>
      )}
      {style === 'spiky' &&
        !bigHat &&
        [
          [0, 1.02, -0.1, -0.2, 0],
          [0.45, 0.9, -0.3, -0.3, -0.55],
          [-0.45, 0.9, -0.3, -0.3, 0.55],
          [0, 0.75, -0.75, -0.9, 0],
          [0.55, 0.55, -0.7, -0.8, -0.6],
          [-0.55, 0.55, -0.7, -0.8, 0.6],
        ].map(([x, y, z, rx, rz], i) => (
          <Part key={i} color={color} position={[x * headR, cy + y * headR, z * headR]} rotation={[rx, 0, rz]} roughness={0.72}>
            <coneGeometry args={[0.075, 0.2, 10]} />
          </Part>
        ))}
    </>
  )
}
