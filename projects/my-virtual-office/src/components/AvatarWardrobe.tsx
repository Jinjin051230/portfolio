import { CanvasTexture, CatmullRomCurve3, DoubleSide, LatheGeometry, RepeatWrapping, SRGBColorSpace, SphereGeometry, Vector2, Vector3 } from 'three'
import type { Texture } from 'three'
import type { ReactNode } from 'react'
import type { Avatar, OutfitStyle } from '../features/avatar/avatarTypes'
import { softTone } from '../scenes/roomThemes'
import { Hip, Part, Shoulder } from './AvatarPart'
import type { V3 } from './AvatarPart'

/*
 * 옷장 — 의상 20종 (데일리 후디 · 학교 룩 · 스트릿 · 아웃도어 · 한복 · 로맨틱 원피스 · 마린 · 모험가 · 마법사 · 기사 ·
 *        닌자 · 사이버펑크 · 우주탐험가 · 카페 직원 · 제복 · 스포츠 · 집콕 곰돌이 · 겨울 코트 · 리조트 · 아이돌)
 * 몸에 딱 붙지 않게: 겉옷은 몸통보다 크게 부풀리고, 소매 · 바지는 통통하게, 치마는 퍼지게
 * 몸 좌표 (몸 배율 그룹 안): 몸통 y 0.21~0.89, 어깨 관절 (±0.25, 0.62), 다리 y 0.06~0.36
 * 머리 장식(모자 · 고글 등)은 Headwear 에서 (머리 좌표)
 */

/* ---------------- 패턴 ---------------- */

type PatternKind = 'plaid' | 'dots' | 'stars' | 'flowers' | 'cloud' | 'knit'
const texCache = new Map<string, CanvasTexture>()
function pattern(kind: PatternKind, color: string): Texture {
  const key = `${kind}|${color}`
  const hit = texCache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = color
  g.fillRect(0, 0, 128, 128)
  const dot = (x: number, y: number, r: number, col: string) => {
    g.fillStyle = col
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  if (kind === 'plaid') {
    g.fillStyle = softTone(color, 0.35, '#000000')
    g.globalAlpha = 0.5
    ;[0, 64].forEach((p) => {
      g.fillRect(p + 18, 0, 22, 128)
      g.fillRect(0, p + 18, 128, 22)
    })
    g.globalAlpha = 0.8
    g.fillStyle = softTone(color, 0.6, '#FFFFFF')
    ;[0, 64].forEach((p) => {
      g.fillRect(p + 50, 0, 3, 128)
      g.fillRect(0, p + 50, 128, 3)
    })
    g.globalAlpha = 1
  } else if (kind === 'dots') {
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) dot(x * 32 + (y % 2) * 16 + 8, y * 32 + 16, 6, softTone(color, 0.65, '#FFFFFF'))
  } else if (kind === 'stars') {
    for (let i = 0; i < 9; i++) dot((i * 47) % 128, (i * 73) % 128, i % 3 ? 3 : 5, '#F2C94C')
  } else if (kind === 'flowers') {
    const cols = ['#F7C948', '#F28C8C', '#FFFFFF', '#7FC8A9']
    for (let i = 0; i < 8; i++) {
      const x = (i * 41) % 128
      const y = (i * 67) % 128
      for (let k = 0; k < 5; k++) dot(x + Math.cos((k * Math.PI * 2) / 5) * 7, y + Math.sin((k * Math.PI * 2) / 5) * 7, 5, cols[i % 4])
      dot(x, y, 3, '#E8A33D')
    }
  } else if (kind === 'cloud') {
    for (let i = 0; i < 6; i++) {
      const x = (i * 53) % 128
      const y = (i * 37) % 128
      ;[-8, 0, 8].forEach((dx) => dot(x + dx, y + (dx === 0 ? -4 : 0), 8, '#FFFFFF'))
    }
  } else {
    g.strokeStyle = softTone(color, 0.18, '#000000')
    g.lineWidth = 3
    for (let x = 0; x < 128; x += 10) {
      g.beginPath()
      for (let y = 0; y <= 128; y += 8) g.lineTo(x + (y % 16 ? 3 : 0), y)
      g.stroke()
    }
  }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.wrapS = t.wrapT = RepeatWrapping
  t.repeat.set(3, 2)
  texCache.set(key, t)
  return t
}

/* ---------------- 모양 만들기 (돌림체) ---------------- */

const geoCache = new Map<string, LatheGeometry>()
/** [반지름, 높이] 윤곽을 y축으로 돌려 만든 면. open = 앞쪽(+z)에 비워 둘 각도(라디안), back = 뒤쪽 절반만 */
function lathe(profile: [number, number][], open = 0, part: 'all' | 'back' | 'front' = 'all') {
  const key = JSON.stringify([profile, open, part])
  let g = geoCache.get(key)
  if (!g) {
    const curve = new CatmullRomCurve3(profile.map(([r, y]) => new Vector3(r, y, 0)))
    const pts = curve.getPoints(Math.max(24, profile.length * 6)).map((p) => new Vector2(Math.max(0.001, p.x), p.y))
    if (part === 'back') g = new LatheGeometry(pts, 28, Math.PI * 0.55, Math.PI * 0.9)
    else if (part === 'front') g = new LatheGeometry(pts, 24, -Math.PI * 0.32, Math.PI * 0.64)
    else g = new LatheGeometry(pts, 40, open / 2, Math.PI * 2 - open)
    geoCache.set(key, g)
  }
  return g
}

function Shape({ geo, color, map, rough = 0.8, metal = 0, double = true, opacity }: { geo: LatheGeometry | SphereGeometry; color: string; map?: Texture; rough?: number; metal?: number; double?: boolean; opacity?: number }) {
  return (
    <Part color={map ? '#FFFFFF' : color} map={map} roughness={rough} metalness={metal} side={double ? DoubleSide : undefined} opacity={opacity}>
      <primitive object={geo} attach="geometry" />
    </Part>
  )
}

/* ---------------- 윗옷 ---------------- */

/** 안에 입는 옷 (몸통에 맞음) */
const INNER: [number, number][] = [
  [0.0, 0.21], [0.12, 0.225], [0.19, 0.27], [0.212, 0.34], [0.218, 0.42], [0.205, 0.5], [0.186, 0.58], [0.18, 0.66], [0.186, 0.73], [0.172, 0.8], [0.13, 0.85], [0.07, 0.885], [0.0, 0.9],
]
function Inner({ color, map }: { color: string; map?: Texture }) {
  return <Shape geo={lathe(INNER)} color={color} map={map} double={false} />
}

/** 겉옷: 몸보다 넉넉하게 부풀고 밑단이 살짝 퍼짐 (hem = 밑단 높이, puff = 패딩) */
function coatProfile(hem: number, flare: number, puff: number): [number, number][] {
  const p = puff
  // A라인: 어깨는 동그랗고 좁게 → 아래로 갈수록 넓게 퍼짐 (원통 X)
  return [
    [0.085, 0.885],
    [0.16, 0.86],
    [0.198 + p * 0.6, 0.8],
    [0.214 + p, 0.7],
    [0.236 + p, 0.58],
    [0.262 + p, 0.46],
    [0.29 + p + flare * 0.5, Math.max(hem + 0.07, 0.3)],
    [0.305 + p + flare, hem],
  ]
}
function Coat({ color, map, hem = 0.28, flare = 0.02, puff = 0, open = 0 }: { color: string; map?: Texture; hem?: number; flare?: number; puff?: number; open?: number }) {
  return <Shape geo={lathe(coatProfile(hem, flare, puff), open)} color={color} map={map} />
}

/** 원피스 · 로브: 가슴부터 아래로 크게 퍼짐 */
function Gown({ color, map, hem = 0.1, flare = 0.14, open = 0 }: { color: string; map?: Texture; hem?: number; flare?: number; open?: number }) {
  const prof: [number, number][] = [
    [0.085, 0.885], [0.165, 0.855], [0.215, 0.78], [0.218, 0.66], [0.235, 0.52], [0.27 + flare * 0.4, 0.34], [0.3 + flare, hem],
  ]
  return <Shape geo={lathe(prof, open)} color={color} map={map} />
}

/** 치마 (top 허리 높이, len 길이, tiers 겹수) */
function Skirt({ color, map, top = 0.42, len = 0.2, flare = 0.1, tiers = 1, frill }: { color: string; map?: Texture; top?: number; len?: number; flare?: number; tiers?: number; frill?: string }) {
  return (
    <>
      {Array.from({ length: tiers }, (_, i) => {
        const t0 = top - (i * len) / (tiers + 0.6)
        const r0 = 0.215 + i * 0.02
        const prof: [number, number][] = [
          [r0, t0],
          [r0 + flare * 0.5, t0 - len * 0.45],
          [r0 + flare, t0 - len],
        ]
        return <Shape key={i} geo={lathe(prof)} color={i % 2 && frill ? frill : color} map={i === 0 ? map : undefined} />
      })}
    </>
  )
}

/** 소매 (어깨 관절 안): 통통하게, 끝은 살짝 넓게 (bell = 한복 · 로브처럼 넓은 소매) */
function Sleeves({ color, skin, cuff, map, bell = 0, short = false, stripe, glove }: { color: string; skin: string; cuff?: string; map?: Texture; bell?: number; short?: boolean; stripe?: string; glove?: string }) {
  return (
    <>
      {[-1, 1].map((s) => (
        <Shoulder key={s} s={s}>
          {short ? (
            <>
              <Part color={map ? '#FFFFFF' : color} map={map} position={[0, -0.04, 0]} scale={[1, 0.9, 1]}>
                <sphereGeometry args={[0.085, 14, 10]} />
              </Part>
              <Part color={skin} position={[0, -0.15, 0]}>
                <capsuleGeometry args={[0.046, 0.1, 6, 10]} />
              </Part>
            </>
          ) : (
            <>
              {/* 통통한 소매: 어깨 쪽은 둥글고 손목 쪽으로 넓어짐 */}
              <Part color={map ? '#FFFFFF' : color} map={map} position={[0, -0.02, 0]}>
                <sphereGeometry args={[0.085, 14, 10]} />
              </Part>
              <Part color={map ? '#FFFFFF' : color} map={map} position={[0, -0.12, 0]}>
                <cylinderGeometry args={[0.082, 0.098, 0.18, 16]} />
              </Part>
              {bell > 0 && (
                <Part color={map ? '#FFFFFF' : color} map={map} position={[0, -0.19, 0]} side={DoubleSide}>
                  <cylinderGeometry args={[0.075, 0.075 + bell, 0.1, 16, 1, true]} />
                </Part>
              )}
              {cuff && (
                <Part color={cuff} position={[0, -0.21, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.092, 0.02, 8, 18]} />
                </Part>
              )}
              {stripe && (
                <Part color={stripe} position={[s * 0.07, -0.1, 0]}>
                  <boxGeometry args={[0.012, 0.2, 0.03]} />
                </Part>
              )}
            </>
          )}
          <Part color={glove ?? skin} position={[0, -0.26, 0]}>
            <sphereGeometry args={[0.058, 12, 8]} />
          </Part>
        </Shoulder>
      ))}
    </>
  )
}

/* ---------------- 하의 · 신발 ---------------- */

/** 바지 (두 다리 + 엉덩이) — wide 통바지, short 반바지 */
function Pants({ color, skin, map, wide = 0.01, short = false, stripe, pockets }: { color: string; skin: string; map?: Texture; wide?: number; short?: boolean; stripe?: string; pockets?: string }) {
  const r = 0.095 + wide
  return (
    <>
      <Part color={map ? '#FFFFFF' : color} map={map} position={[0, 0.34, 0]} scale={[1, 0.55, 0.9]}>
        <sphereGeometry args={[0.2, 18, 12]} />
      </Part>
      {[-0.09, 0.09].map((x) => (
        <Hip key={x} s={Math.sign(x)}>
          {short ? (
            <>
              <Part color={map ? '#FFFFFF' : color} map={map} position={[x, 0.29, 0]}>
                <cylinderGeometry args={[r, r + 0.01, 0.1, 14]} />
              </Part>
              <Part color={skin} position={[x, 0.17, 0]}>
                <capsuleGeometry args={[0.055, 0.12, 6, 10]} />
              </Part>
            </>
          ) : (
            <>
              <Part color={map ? '#FFFFFF' : color} map={map} position={[x, 0.21, 0]}>
                <cylinderGeometry args={[r, r + wide * 0.8, 0.27, 14]} />
              </Part>
              {stripe && (
                <Part color={stripe} position={[x + Math.sign(x) * (r - 0.004), 0.21, 0]}>
                  <boxGeometry args={[0.012, 0.26, 0.03]} />
                </Part>
              )}
              {pockets && (
                <Part color={pockets} position={[x + Math.sign(x) * (r - 0.01), 0.2, 0.01]}>
                  <boxGeometry args={[0.03, 0.07, 0.07]} />
                </Part>
              )}
            </>
          )}
        </Hip>
      ))}
    </>
  )
}

function Legs({ skin, socks, tights }: { skin: string; socks?: string; tights?: string }) {
  return (
    <>
      {[-0.085, 0.085].map((x) => (
        <Hip key={x} s={Math.sign(x)}>
          <Part color={tights ?? skin} position={[x, 0.21, 0]}>
            <capsuleGeometry args={[0.058, 0.2, 6, 12]} />
          </Part>
          {socks && (
            <Part color={socks} position={[x, 0.12, 0]}>
              <cylinderGeometry args={[0.064, 0.064, 0.14, 12]} />
            </Part>
          )}
        </Hip>
      ))}
    </>
  )
}

type ShoeKind = 'sneakers' | 'boots' | 'loafers' | 'sandals' | 'tall'
function Shoes({ kind, color, sole = '#FFFFFF', skin }: { kind: ShoeKind; color: string; sole?: string; skin: string }) {
  return (
    <>
      {[-0.09, 0.09].map((x) => (
        <Hip key={x} s={Math.sign(x)}>
          {kind === 'sandals' ? (
            <>
              <Part color={skin} position={[x, 0.045, 0.03]} scale={[1, 0.55, 1.35]}>
                <sphereGeometry args={[0.07, 12, 8]} />
              </Part>
              <Part color={color} position={[x, 0.012, 0.03]} scale={[1, 0.3, 1.5]}>
                <sphereGeometry args={[0.08, 12, 8]} />
              </Part>
            </>
          ) : (
            <>
              <Part color={color} position={[x, 0.05, 0.035]} scale={[1.15, 0.68, 1.55]}>
                <sphereGeometry args={[0.088, 14, 10]} />
              </Part>
              {kind === 'sneakers' && (
                <Part color={sole} position={[x, 0.02, 0.035]} scale={[1.2, 0.28, 1.6]}>
                  <sphereGeometry args={[0.088, 14, 8]} />
                </Part>
              )}
              {(kind === 'boots' || kind === 'tall') && (
                <Part color={color} position={[x, kind === 'tall' ? 0.15 : 0.11, 0]}>
                  <cylinderGeometry args={[0.082, 0.076, kind === 'tall' ? 0.24 : 0.14, 14]} />
                </Part>
              )}
            </>
          )}
        </Hip>
      ))}
    </>
  )
}

/* ---------------- 장식 ---------------- */

function Bow({ color, position, size = 1, tails = false }: { color: string; position: V3; size?: number; tails?: boolean }) {
  return (
    <group position={position} scale={[size, size, size]}>
      {[-1, 1].map((s) => (
        <Part key={s} color={color} position={[s * 0.045, 0, 0]} rotation={[0, 0, s * 0.5]} scale={[1.3, 0.8, 0.5]}>
          <coneGeometry args={[0.04, 0.08, 8]} />
        </Part>
      ))}
      <Part color={softTone(color, 0.2, '#000000')}>
        <sphereGeometry args={[0.022, 8, 6]} />
      </Part>
      {tails &&
        [-1, 1].map((s) => (
          <Part key={`t${s}`} color={color} position={[s * 0.025, -0.07, 0]} rotation={[0, 0, s * 0.2]}>
            <boxGeometry args={[0.025, 0.12, 0.008]} />
          </Part>
        ))}
    </group>
  )
}

function Buttons({ color, x = 0, ys, z = 0.205, metal = 0.3 }: { color: string; x?: number; ys: number[]; z?: number; metal?: number }) {
  return (
    <>
      {ys.map((y) => (
        <Part key={y} color={color} position={[x, y, z]} rotation={[Math.PI / 2, 0, 0]} metalness={metal}>
          <cylinderGeometry args={[0.016, 0.016, 0.012, 10]} />
        </Part>
      ))}
    </>
  )
}

/** 후드 (등 뒤에 걸린 모자) */
function Hood({ color }: { color: string }) {
  return (
    <Part color={color} position={[0, 0.84, -0.17]} scale={[1.15, 0.8, 0.72]} roughness={0.85}>
      <sphereGeometry args={[0.2, 16, 12]} />
    </Part>
  )
}

/** 목에 건 헤드폰 */
function NeckPhones({ color }: { color: string }) {
  return (
    <group position={[0, 0.86, 0.02]}>
      <Part color={color} rotation={[Math.PI / 2 + 0.25, 0, 0]}>
        <torusGeometry args={[0.13, 0.016, 8, 24, Math.PI]} />
      </Part>
      {[-1, 1].map((s) => (
        <Part key={s} color={softTone(color, 0.25, '#FFFFFF')} position={[s * 0.13, -0.02, 0.05]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.055, 0.055, 0.04, 16]} />
        </Part>
      ))}
    </group>
  )
}

/** 크로스백 (끈 + 가방) */
function CrossBag({ color, strap, tote = false }: { color: string; strap: string; tote?: boolean }) {
  return (
    <>
      <Part color={strap} position={[0, 0.58, 0.02]} rotation={[0, 0, tote ? -0.35 : 0.65]} scale={[1, 1.35, 1.05]}>
        <torusGeometry args={[0.235, 0.012, 6, 32]} />
      </Part>
      <Part color={color} position={tote ? [-0.25, 0.36, 0.08] : [0.22, 0.36, 0.12]} rotation={[0, tote ? 0.5 : -0.5, 0]}>
        <boxGeometry args={tote ? [0.18, 0.2, 0.06] : [0.14, 0.11, 0.06]} />
      </Part>
    </>
  )
}

/** 백팩 (+ 위에 말아 올린 매트) */
function Backpack({ color, roll }: { color: string; roll?: string }) {
  return (
    <>
      <Part color={color} position={[0, 0.58, -0.27]} scale={[1, 1.15, 0.7]}>
        <capsuleGeometry args={[0.17, 0.12, 8, 14]} />
      </Part>
      <Part color={softTone(color, 0.2, '#000000')} position={[0, 0.48, -0.37]}>
        <boxGeometry args={[0.18, 0.1, 0.04]} />
      </Part>
      {roll && (
        <Part color={roll} position={[0, 0.83, -0.27]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.065, 0.065, 0.36, 14]} />
        </Part>
      )}
      {[-1, 1].map((s) => (
        <Part key={s} color={softTone(color, 0.2, '#000000')} position={[s * 0.13, 0.62, 0.05]} rotation={[0, 0, s * 0.05]} scale={[1, 1.5, 1.15]}>
          <torusGeometry args={[0.19, 0.012, 6, 20, Math.PI]} />
        </Part>
      ))}
    </>
  )
}

/** 목도리 */
function Scarf({ color, map }: { color: string; map?: Texture }) {
  return (
    <>
      <Part color={map ? '#FFFFFF' : color} map={map} position={[0, 0.86, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.13, 0.05, 10, 24]} />
      </Part>
      <Part color={map ? '#FFFFFF' : color} map={map} position={[0.08, 0.7, 0.22]} rotation={[0.15, 0, -0.08]}>
        <boxGeometry args={[0.09, 0.22, 0.035]} />
      </Part>
    </>
  )
}

/** 허리띠 (+ 주머니) */
function Belt({ color, r = 0.225, y = 0.44, pouch, buckle = '#D9B35B' }: { color: string; r?: number; y?: number; pouch?: string; buckle?: string }) {
  return (
    <>
      <Part color={color} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[r, 0.018, 8, 32]} />
      </Part>
      <Part color={buckle} position={[0, y, r + 0.01]} metalness={0.5} roughness={0.35}>
        <boxGeometry args={[0.05, 0.04, 0.015]} />
      </Part>
      {pouch && (
        <Part color={pouch} position={[r * 0.75, y - 0.04, r * 0.65]} rotation={[0, 0.8, 0]}>
          <boxGeometry args={[0.08, 0.09, 0.05]} />
        </Part>
      )}
    </>
  )
}

/** 망토 (등 뒤 절반) */
function Cape({ color, hem = 0.1, hood = false }: { color: string; hem?: number; hood?: boolean }) {
  const prof: [number, number][] = [[0.17, 0.86], [0.25, 0.78], [0.29, 0.6], [0.33, 0.35], [0.36, hem]]
  return (
    <>
      <Shape geo={lathe(prof, 0, 'back')} color={color} />
      {hood && <Hood color={color} />}
      <Part color="#D9B35B" position={[0, 0.82, 0.19]} metalness={0.5}>
        <sphereGeometry args={[0.025, 10, 8]} />
      </Part>
    </>
  )
}

/** 갑옷 (가슴판 + 어깨 보호대) */
function Armor({ color, trim }: { color: string; trim: string }) {
  const chest: [number, number][] = [[0.17, 0.85], [0.23, 0.76], [0.245, 0.6], [0.24, 0.44], [0.23, 0.36]]
  return (
    <>
      <Shape geo={lathe(chest, 0, 'front')} color={color} rough={0.3} metal={0.7} />
      <Part color={trim} position={[0, 0.6, 0.245]} metalness={0.5}>
        <boxGeometry args={[0.07, 0.1, 0.012]} />
      </Part>
      {[-1, 1].map((s) => (
        <Shoulder key={s} s={s}>
          <Part color={color} position={[0, 0.0, 0]} scale={[1.1, 0.7, 1.1]} metalness={0.7} roughness={0.3}>
            <sphereGeometry args={[0.09, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </Part>
        </Shoulder>
      ))}
    </>
  )
}

/** 앞치마 (앞판 + 주머니 + 끈) */
function Apron({ color }: { color: string }) {
  const prof: [number, number][] = [[0.2, 0.74], [0.218, 0.6], [0.235, 0.44], [0.25, 0.32], [0.26, 0.22]]
  return (
    <>
      <Shape geo={lathe(prof, 0, 'front')} color={color} />
      <Part color={softTone(color, 0.15, '#000000')} position={[0, 0.34, 0.262]}>
        <boxGeometry args={[0.16, 0.07, 0.01]} />
      </Part>
      {[-1, 1].map((s) => (
        <Part key={s} color={color} position={[s * 0.09, 0.8, 0.1]} rotation={[0.4, 0, 0]}>
          <boxGeometry args={[0.025, 0.2, 0.012]} />
        </Part>
      ))}
    </>
  )
}

/** 세일러 칼라 + 스카프 매듭 */
function SailorCollar({ color, tie }: { color: string; tie: string }) {
  return (
    <>
      <Part color={color} position={[0, 0.78, -0.17]} rotation={[0.35, 0, 0]}>
        <boxGeometry args={[0.32, 0.16, 0.02]} />
      </Part>
      {[-1, 1].map((s) => (
        <Part key={s} color={color} position={[s * 0.08, 0.78, 0.17]} rotation={[-0.3, 0, s * 0.6]}>
          <boxGeometry args={[0.05, 0.18, 0.015]} />
        </Part>
      ))}
      <Bow color={tie} position={[0, 0.72, 0.21]} size={1.1} tails />
    </>
  )
}

function Necktie({ color }: { color: string }) {
  return (
    <>
      <Part color={color} position={[0, 0.82, 0.18]}>
        <boxGeometry args={[0.04, 0.035, 0.02]} />
      </Part>
      <Part color={color} position={[0, 0.72, 0.2]} rotation={[-0.12, 0, 0]}>
        <boxGeometry args={[0.035, 0.16, 0.01]} />
      </Part>
    </>
  )
}

/** 재킷 깃 (앞이 열린 옷의 양쪽 깃) */
function Lapels({ color }: { color: string }) {
  return (
    <>
      {[-1, 1].map((s) => (
        <Part key={s} color={color} position={[s * 0.07, 0.76, 0.215]} rotation={[-0.25, s * 0.35, s * 0.35]}>
          <boxGeometry args={[0.07, 0.17, 0.015]} />
        </Part>
      ))}
    </>
  )
}

function Epaulettes({ color }: { color: string }) {
  return (
    <>
      {[-1, 1].map((s) => (
        <Shoulder key={s} s={s}>
          <Part color={color} position={[0, 0.06, 0]} metalness={0.5} roughness={0.35}>
            <cylinderGeometry args={[0.07, 0.07, 0.02, 14]} />
          </Part>
          {[-0.04, 0, 0.04].map((z) => (
            <Part key={z} color={color} position={[s * 0.05, 0.02, z]} metalness={0.5}>
              <boxGeometry args={[0.012, 0.06, 0.012]} />
            </Part>
          ))}
        </Shoulder>
      ))}
    </>
  )
}

/** 등에 멘 칼 */
function BackSword({ blade = '#C9CED6', grip = '#2B2B2B' }: { blade?: string; grip?: string }) {
  return (
    <group position={[0, 0.6, -0.25]} rotation={[0, 0, 0.75]}>
      <Part color={grip} position={[0, 0.26, 0]}>
        <cylinderGeometry args={[0.022, 0.022, 0.16, 10]} />
      </Part>
      <Part color="#D9B35B" position={[0, 0.17, 0]} metalness={0.5}>
        <boxGeometry args={[0.09, 0.02, 0.03]} />
      </Part>
      <Part color={blade} position={[0, -0.12, 0]} metalness={0.4}>
        <boxGeometry args={[0.05, 0.56, 0.03]} />
      </Part>
    </group>
  )
}

/** 가슴 패널 (우주복) */
function ChestPanel() {
  return (
    <group position={[0, 0.62, 0.235]}>
      <Part color="#DDE3EC">
        <boxGeometry args={[0.2, 0.12, 0.03]} />
      </Part>
      {['#FF6B6B', '#4DABF7', '#FFD43B', '#69DB7C'].map((c, i) => (
        <Part key={c} color={c} position={[-0.06 + i * 0.04, 0, 0.02]} emissive={c}>
          <sphereGeometry args={[0.014, 8, 6]} />
        </Part>
      ))}
    </group>
  )
}

function PomPoms({ color, ys }: { color: string; ys: number[] }) {
  return (
    <>
      {ys.map((y) => (
        <Part key={y} color={color} position={[0, y, 0.222]}>
          <sphereGeometry args={[0.03, 10, 8]} />
        </Part>
      ))}
    </>
  )
}

/* ---------------- 의상 20종 ---------------- */

const WHITE = '#F7F5F0'
const BLACK = '#26262B'
const BROWN = '#6B4A32'

export default function Wardrobe({ avatar }: { avatar: Avatar }) {
  const { clothes: m, bottom: p, skin } = avatar
  const dark = softTone(m, 0.25, '#000000')
  let body: ReactNode = null
  switch (avatar.outfit) {
    case 'daily':
      body = (
        <>
          <Coat color={m} puff={0.02} hem={0.27} />
          <Hood color={m} />
          <Part color={softTone(m, 0.12, '#000000')} position={[0, 0.4, 0.245]}>
            <boxGeometry args={[0.2, 0.08, 0.02]} />
          </Part>
          <Sleeves color={m} skin={skin} cuff={softTone(m, 0.12, '#000000')} />
          <Pants color={p} skin={skin} wide={0.02} pockets={softTone(p, 0.15, '#000000')} />
          <Shoes kind="sneakers" color={WHITE} sole="#DADADA" skin={skin} />
          <NeckPhones color={BLACK} />
          <CrossBag color={BLACK} strap={BLACK} />
        </>
      )
      break
    case 'preppy':
      body = (
        <>
          <Inner color={WHITE} />
          <Coat color={softTone(p, 0.2, '#FFFFFF')} hem={0.4} open={0.9} />
          <Coat color={m} hem={0.32} open={1.3} />
          <Lapels color={m} />
          <Necktie color="#A33A3A" />
          <Sleeves color={m} skin={skin} cuff="#D9B35B" />
          <Skirt color="#FFFFFF" map={pattern('plaid', '#8C8C96')} top={0.36} len={0.16} flare={0.08} />
          <Legs skin={skin} socks={WHITE} />
          <Shoes kind="loafers" color={BROWN} skin={skin} />
        </>
      )
      break
    case 'street':
      body = (
        <>
          <Inner color={WHITE} />
          <Hood color={WHITE} />
          <Coat color={m} puff={0.05} hem={0.36} open={0.7} />
          <Sleeves color={m} skin={skin} cuff={dark} />
          <Pants color={p} skin={skin} wide={0.04} pockets={softTone(p, 0.15, '#000000')} />
          <Part color="#C9CED6" position={[0.16, 0.3, 0.12]} rotation={[Math.PI / 2, 0, 0.3]} metalness={0.7} roughness={0.3}>
            <torusGeometry args={[0.07, 0.008, 6, 16, Math.PI]} />
          </Part>
          <Shoes kind="sneakers" color={BLACK} sole={WHITE} skin={skin} />
          <NeckPhones color="#C9CED6" />
        </>
      )
      break
    case 'outdoor':
      body = (
        <>
          <Coat color={m} puff={0.03} hem={0.28} />
          <Hood color={m} />
          <Buttons color={dark} ys={[0.74, 0.62, 0.5, 0.38]} z={0.262} />
          <Sleeves color={m} skin={skin} cuff={dark} />
          <Pants color={p} skin={skin} wide={0.03} pockets={softTone(p, 0.15, '#000000')} />
          <Shoes kind="boots" color={BROWN} skin={skin} />
          <Backpack color={softTone(m, 0.3, '#000000')} roll="#C7B48A" />
        </>
      )
      break
    case 'hanbok':
      body = (
        <>
          {/* 치마(치마허리가 가슴까지) + 짧은 저고리 + 고름 */}
          <Gown color="#FFFFFF" map={pattern('flowers', m)} hem={0.05} flare={0.12} />
          <Coat color={p} hem={0.62} flare={0} />
          <Sleeves color={p} skin={skin} bell={0.06} cuff={m} />
          <Bow color={m} position={[0.05, 0.66, 0.235]} size={1.1} tails />
          <Part color={m} position={[0.06, 0.52, 0.245]} rotation={[0, 0, -0.1]}>
            <boxGeometry args={[0.03, 0.2, 0.01]} />
          </Part>
          <Shoes kind="loafers" color={WHITE} skin={skin} />
        </>
      )
      break
    case 'romantic':
      body = (
        <>
          <Inner color={m} />
          <Skirt color={m} top={0.48} len={0.36} flare={0.16} tiers={3} frill={softTone(m, 0.06, '#000000')} />
          <Sleeves color={m} skin={skin} short />
          <Bow color={p} position={[0, 0.8, 0.19]} size={1.4} tails />
          <Legs skin={skin} socks={WHITE} />
          <Shoes kind="boots" color={WHITE} skin={skin} />
        </>
      )
      break
    case 'marine':
      body = (
        <>
          <Coat color={m} hem={0.42} />
          <SailorCollar color={p} tie={p} />
          <Sleeves color={m} skin={skin} cuff={p} />
          <Skirt color={p} top={0.44} len={0.18} flare={0.1} />
          <Legs skin={skin} socks={WHITE} />
          <Shoes kind="loafers" color={BLACK} skin={skin} />
        </>
      )
      break
    case 'adventurer':
      body = (
        <>
          <Inner color="#E9DCC2" />
          <Coat color={p} hem={0.36} open={0.6} />
          <Belt color={softTone(p, 0.3, '#000000')} r={0.25} y={0.42} pouch={softTone(p, 0.15, '#FFFFFF')} />
          <Sleeves color="#E9DCC2" skin={skin} cuff={p} glove={BROWN} />
          <Pants color={softTone(p, 0.35, '#000000')} skin={skin} short />
          <Shoes kind="tall" color={BROWN} skin={skin} />
          <Cape color={m} hood hem={0.12} />
        </>
      )
      break
    case 'wizard':
      body = (
        <>
          <Gown color="#FFFFFF" map={pattern('stars', m)} hem={0.06} flare={0.08} />
          <Lapels color={p} />
          <Belt color={BROWN} r={0.235} y={0.48} pouch={BROWN} />
          <Sleeves color="#FFFFFF" map={pattern('stars', m)} skin={skin} bell={0.05} cuff={p} />
          <Shoes kind="boots" color={BROWN} skin={skin} />
        </>
      )
      break
    case 'knight':
      body = (
        <>
          <Inner color={BLACK} />
          <Armor color={m} trim="#D9B35B" />
          <Belt color={BROWN} r={0.235} y={0.4} />
          <Sleeves color={m} skin={skin} glove={m} />
          <Pants color={BLACK} skin={skin} />
          <Shoes kind="tall" color={m} skin={skin} />
          <Cape color={p} hem={0.1} />
        </>
      )
      break
    case 'ninja':
      body = (
        <>
          <Coat color={m} hem={0.3} />
          <Belt color={p} r={0.25} y={0.44} buckle={p} />
          <Part color={p} position={[0, 0.6, 0.02]} rotation={[0, 0, 0.7]} scale={[1, 1.35, 1.05]}>
            <torusGeometry args={[0.235, 0.014, 6, 32]} />
          </Part>
          <Sleeves color={m} skin={skin} glove={m} />
          <Pants color={m} skin={skin} wide={0.04} />
          <Shoes kind="boots" color={BLACK} skin={skin} />
          <BackSword />
        </>
      )
      break
    case 'cyber':
      body = (
        <>
          <Inner color={BLACK} />
          <Coat color={m} puff={0.04} hem={0.34} open={0.8} />
          {[-1, 1].map((s) => (
            <Part key={s} color={p} position={[s * 0.06, 0.6, 0.2]} rotation={[0, 0, s * 0.45]} emissive={p}>
              <boxGeometry args={[0.02, 0.32, 0.012]} />
            </Part>
          ))}
          <Sleeves color={m} skin={skin} cuff={p} />
          <Pants color={BLACK} skin={skin} wide={0.02} stripe={p} />
          <Shoes kind="boots" color={p} skin={skin} />
        </>
      )
      break
    case 'astronaut':
      body = (
        <>
          <Coat color={m} puff={0.06} hem={0.3} />
          <ChestPanel />
          <Sleeves color={m} skin={skin} cuff={p} glove={WHITE} />
          <Pants color={m} skin={skin} wide={0.04} />
          <Shoes kind="boots" color={WHITE} skin={skin} />
          <Backpack color={WHITE} />
          <Part color={p} position={[0, 0.88, 0]} rotation={[Math.PI / 2, 0, 0]} metalness={0.4}>
            <torusGeometry args={[0.15, 0.03, 10, 24]} />
          </Part>
        </>
      )
      break
    case 'cafe':
      body = (
        <>
          <Inner color={m} />
          <Gown color={p} hem={0.18} flare={0.04} />
          <Apron color={softTone(p, 0.1, '#000000')} />
          <Sleeves color={m} skin={skin} cuff={m} />
          <Legs skin={skin} socks={WHITE} />
          <Shoes kind="loafers" color={BLACK} skin={skin} />
        </>
      )
      break
    case 'officer':
      body = (
        <>
          <Coat color={m} hem={0.3} />
          <Buttons color="#D9B35B" ys={[0.76, 0.66, 0.56, 0.46, 0.36]} z={0.24} metal={0.6} />
          <Epaulettes color="#D9B35B" />
          <Part color="#D9B35B" position={[0.12, 0.7, 0.12]} rotation={[0.6, 0.4, 0.4]} metalness={0.5}>
            <torusGeometry args={[0.09, 0.008, 6, 20]} />
          </Part>
          <Belt color={BLACK} r={0.245} y={0.44} />
          <Sleeves color={m} skin={skin} cuff="#D9B35B" />
          <Pants color={p} skin={skin} wide={0.02} pockets={softTone(p, 0.15, '#000000')} />
          <Shoes kind="boots" color={BLACK} skin={skin} />
        </>
      )
      break
    case 'sports':
      body = (
        <>
          <Coat color={m} hem={0.3} />
          <Part color={p} position={[0, 0.58, 0.248]}>
            <boxGeometry args={[0.012, 0.5, 0.01]} />
          </Part>
          <Sleeves color={m} skin={skin} cuff={p} stripe={p} />
          <Pants color={p} skin={skin} wide={0.02} stripe={WHITE} />
          <Shoes kind="sneakers" color={WHITE} sole="#DADADA" skin={skin} />
          <NeckPhones color="#C9CED6" />
        </>
      )
      break
    case 'homebody':
      body = (
        <>
          <Coat color="#FFFFFF" map={pattern('cloud', m)} puff={0.05} hem={0.27} />
          <PomPoms color={p} ys={[0.72, 0.6, 0.48]} />
          <Sleeves color="#FFFFFF" map={pattern('cloud', m)} skin={skin} cuff={p} />
          <Pants color="#FFFFFF" map={pattern('cloud', m)} skin={skin} wide={0.03} />
          <Shoes kind="sneakers" color={p} sole={p} skin={skin} />
        </>
      )
      break
    case 'wintercoat':
      body = (
        <>
          <Inner color={WHITE} />
          <Coat color={m} hem={0.16} flare={0.05} open={0.7} />
          <Lapels color={m} />
          <Belt color={softTone(m, 0.2, '#000000')} r={0.255} y={0.46} />
          <Scarf color="#FFFFFF" map={pattern('plaid', '#5E5A56')} />
          <Sleeves color={m} skin={skin} cuff={softTone(m, 0.15, '#000000')} />
          <Pants color={p} skin={skin} wide={0.02} />
          <Shoes kind="boots" color={BROWN} skin={skin} />
        </>
      )
      break
    case 'resort':
      body = (
        <>
          <Coat color="#FFFFFF" map={pattern('flowers', m)} hem={0.34} open={0.5} />
          <Inner color={WHITE} />
          <Sleeves color="#FFFFFF" map={pattern('flowers', m)} skin={skin} short />
          <Pants color={p} skin={skin} short wide={0.02} />
          <Shoes kind="sandals" color={BROWN} skin={skin} />
          <CrossBag color="#E9DCC2" strap="#C7B48A" tote />
        </>
      )
      break
    case 'idol':
      body = (
        <>
          <Coat color={m} hem={0.44} open={0.6} />
          <Inner color={p} />
          <Epaulettes color="#D9B35B" />
          <Buttons color="#D9B35B" x={0.1} ys={[0.74, 0.64, 0.54]} z={0.235} metal={0.6} />
          <Skirt color={p} top={0.44} len={0.2} flare={0.14} tiers={2} frill={WHITE} />
          <Belt color="#D9B35B" r={0.232} y={0.44} />
          <Sleeves color={m} skin={skin} cuff="#D9B35B" />
          <Legs skin={skin} />
          <Shoes kind="tall" color={BLACK} skin={skin} />
        </>
      )
      break
    default:
      body = (
        <>
          <Coat color={m} hem={0.3} />
          <Sleeves color={m} skin={skin} />
          <Pants color={p} skin={skin} />
          <Shoes kind="sneakers" color={WHITE} skin={skin} />
        </>
      )
  }
  return body
}

/* ---------------- 머리 장식 (의상 세트의 모자 · 고글 등) ---------------- */

const sphCache = new Map<string, SphereGeometry>()
const sph = (r: number, args: number[]) => {
  const k = `${r}|${args.join(',')}`
  let g = sphCache.get(k)
  if (!g) {
    g = new SphereGeometry(r, 32, 20, ...args)
    sphCache.set(k, g)
  }
  return g
}

/** 머리 좌표: 중심 (0, cy, 0), 반지름 R */
export function Headwear({ outfit, main, point, cy, R }: { outfit: OutfitStyle; main: string; point: string; cy: number; R: number }) {
  const at = (x: number, y: number, z: number): V3 => [x * R, cy + y * R, z * R]
  switch (outfit) {
    case 'street':
      // 비니 + 별 핀
      return (
        <>
          <group position={[0, cy, 0]}>
            <Shape geo={sph(R * 1.14, [0, Math.PI * 2, 0, Math.PI * 0.42])} color={BLACK} double={false} />
          </group>
          <Part color={BLACK} position={at(0, 0.28, 0)} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[R * 1.06, R * 0.1, 10, 32]} />
          </Part>
          <Part color="#F2C94C" position={at(0.45, 0.55, 0.8)}>
            <octahedronGeometry args={[R * 0.12]} />
          </Part>
        </>
      )
    case 'outdoor':
      // 버킷햇
      return (
        <>
          <Part color={main} position={at(0, 0.55, 0)}>
            <cylinderGeometry args={[R * 0.85, R * 1.05, R * 0.55, 28]} />
          </Part>
          <Part color={main} position={at(0, 0.3, 0)} side={DoubleSide}>
            <cylinderGeometry args={[R * 1.08, R * 1.55, R * 0.12, 32, 1, true]} />
          </Part>
          <Part color={WHITE} position={at(0, 0.58, 0.98)} rotation={[0, 0, 0]}>
            <coneGeometry args={[R * 0.12, R * 0.14, 3]} />
          </Part>
        </>
      )
    case 'romantic':
    case 'cafe':
      // 베레모 (+ 리본)
      return (
        <>
          <Part color={outfit === 'cafe' ? point : main} position={at(0.12, 0.72, -0.05)} rotation={[0.1, 0, -0.25]} scale={[1.15, 0.42, 1.15]}>
            <sphereGeometry args={[R * 0.95, 24, 16]} />
          </Part>
          <Part color={outfit === 'cafe' ? point : main} position={at(0.18, 1.12, -0.05)}>
            <cylinderGeometry args={[R * 0.04, R * 0.04, R * 0.12, 8]} />
          </Part>
          {outfit === 'romantic' && <Bow color={point} position={at(0.85, 0.55, 0.3)} size={1.2} tails />}
        </>
      )
    case 'marine':
      // 세일러 모자
      return (
        <>
          <Part color={WHITE} position={at(0, 0.78, 0)}>
            <cylinderGeometry args={[R * 1.05, R * 0.95, R * 0.3, 28]} />
          </Part>
          <Part color={point} position={at(0, 0.6, 0)}>
            <cylinderGeometry args={[R * 0.97, R * 0.97, R * 0.14, 28]} />
          </Part>
          <Part color={point} position={at(0, 0.8, 1.02)}>
            <torusGeometry args={[R * 0.09, R * 0.02, 6, 12]} />
          </Part>
          <Bow color={point} position={at(-0.9, 0.55, -0.3)} size={0.9} tails />
        </>
      )
    case 'wizard':
      // 마법사 모자 (끝에 별)
      return (
        <>
          <Part color={main} position={at(0, 0.62, 0)} side={DoubleSide}>
            <cylinderGeometry args={[R * 1.05, R * 1.75, R * 0.06, 32]} />
          </Part>
          <Part color={main} position={at(0.1, 1.25, -0.05)} rotation={[0, 0, -0.22]}>
            <coneGeometry args={[R * 0.85, R * 1.4, 24]} />
          </Part>
          <Part color={point} position={at(0, 0.7, 0)}>
            <cylinderGeometry args={[R * 0.92, R * 0.92, R * 0.12, 28]} />
          </Part>
          <Part color="#F2C94C" position={at(0.85, 0.85, 0.3)} emissive="#F2C94C">
            <octahedronGeometry args={[R * 0.14]} />
          </Part>
        </>
      )
    case 'ninja':
      // 얼굴 아래를 가리는 복면
      return (
        <group position={[0, cy, 0]}>
          <Shape geo={sph(R * 1.04, [0, Math.PI * 2, Math.PI * 0.6, Math.PI * 0.32])} color={main} />
        </group>
      )
    case 'cyber':
      // 고글 (이마 위)
      return (
        <>
          <Part color={BLACK} position={at(0, 0.5, 0)} rotation={[Math.PI / 2 + 0.25, 0, 0]}>
            <torusGeometry args={[R * 1.02, R * 0.05, 8, 32]} />
          </Part>
          {[-1, 1].map((s) => (
            <Part key={s} color={point} position={at(s * 0.32, 0.62, 0.85)} rotation={[0.55, 0, 0]} emissive={point} opacity={0.85}>
              <cylinderGeometry args={[R * 0.24, R * 0.24, R * 0.12, 20]} />
            </Part>
          ))}
        </>
      )
    case 'astronaut':
      // 투명 헬멧
      return (
        <Part color="#DDEBFF" position={[0, cy - R * 0.05, 0]} opacity={0.22} roughness={0.05}>
          <sphereGeometry args={[R * 1.42, 32, 24]} />
        </Part>
      )
    case 'officer':
      // 정모 (챙 + 금장)
      return (
        <>
          <Part color={main} position={at(0, 0.78, -0.05)}>
            <cylinderGeometry args={[R * 1.2, R * 0.95, R * 0.35, 28]} />
          </Part>
          <Part color="#111111" position={at(0, 0.6, 0)}>
            <cylinderGeometry args={[R * 0.97, R * 0.97, R * 0.13, 28]} />
          </Part>
          <Part color="#111111" position={at(0, 0.53, 0.82)} rotation={[0.5, 0, 0]} scale={[1, 0.25, 0.7]}>
            <sphereGeometry args={[R * 0.55, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </Part>
          <Part color="#D9B35B" position={at(0, 0.82, 1.02)} metalness={0.6}>
            <octahedronGeometry args={[R * 0.13]} />
          </Part>
        </>
      )
    case 'sports':
      // 헤어밴드
      return (
        <Part color={point} position={at(0, 0.42, 0)} rotation={[Math.PI / 2 + 0.2, 0, 0]}>
          <torusGeometry args={[R * 1.05, R * 0.08, 8, 32]} />
        </Part>
      )
    case 'homebody':
      // 곰돌이 후드 (귀 두 개)
      return (
        <>
          <group position={[0, cy, -R * 0.06]}>
            <Shape geo={sph(R * 1.2, [Math.PI * 0.88, Math.PI * 1.24, 0, Math.PI * 0.72])} color={point} />
          </group>
          {[-1, 1].map((s) => (
            <group key={s}>
              <Part color={point} position={at(s * 0.72, 0.95, -0.1)}>
                <sphereGeometry args={[R * 0.26, 14, 10]} />
              </Part>
              <Part color="#E8B9A8" position={at(s * 0.72, 0.95, 0.06)} scale={[1, 1, 0.4]}>
                <sphereGeometry args={[R * 0.15, 12, 8]} />
              </Part>
            </group>
          ))}
        </>
      )
    case 'wintercoat':
      return (
        <Part color={main} position={at(-0.1, 0.72, -0.05)} rotation={[0.1, 0, 0.25]} scale={[1.15, 0.42, 1.15]}>
          <sphereGeometry args={[R * 0.95, 24, 16]} />
        </Part>
      )
    case 'resort':
      // 머리 위 선글라스 + 꽃
      return (
        <>
          {[-1, 1].map((s) => (
            <Part key={s} color="#1E1E1E" position={at(s * 0.32, 0.72, 0.72)} rotation={[0.8, 0, 0]} scale={[1.3, 1, 0.3]}>
              <sphereGeometry args={[R * 0.18, 14, 10]} />
            </Part>
          ))}
          <Part color="#1E1E1E" position={at(0, 0.74, 0.74)}>
            <boxGeometry args={[R * 0.25, R * 0.04, R * 0.04]} />
          </Part>
          {[0, 1, 2, 3, 4].map((k) => (
            <Part key={k} color="#F28C8C" position={at(0.85 + Math.cos((k * Math.PI * 2) / 5) * 0.12, 0.45 + Math.sin((k * Math.PI * 2) / 5) * 0.12, 0.45)}>
              <sphereGeometry args={[R * 0.09, 10, 8]} />
            </Part>
          ))}
        </>
      )
    case 'idol':
      // 별 핀 + 리본
      return (
        <>
          <Part color="#F2C94C" position={at(0.8, 0.6, 0.4)} emissive="#F2C94C">
            <octahedronGeometry args={[R * 0.17]} />
          </Part>
          <Bow color={point} position={at(0.85, 0.4, 0.25)} size={0.9} tails />
        </>
      )
    case 'hanbok':
      // 꽃 장식
      return (
        <>
          {[0.2, -0.2].map((dz, i) => (
            <group key={dz}>
              {[0, 1, 2, 3, 4].map((k) => (
                <Part key={k} color={i ? '#F7D5E0' : '#FFFFFF'} position={at(-0.75 + Math.cos((k * Math.PI * 2) / 5) * 0.09, 0.7 + Math.sin((k * Math.PI * 2) / 5) * 0.09, dz)}>
                  <sphereGeometry args={[R * 0.07, 8, 6]} />
                </Part>
              ))}
            </group>
          ))}
        </>
      )
    case 'daily':
      return null
    default:
      return null
  }
}
