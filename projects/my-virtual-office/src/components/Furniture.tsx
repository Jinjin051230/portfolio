import type { RoomId, RoomTheme } from '../scenes/roomThemes'
import { RAINBOW, globalPalette, softTone } from '../scenes/roomThemes'
import {
  Ball,
  Block,
  Chair,
  Character,
  Clock,
  Cyl,
  FloorLamp,
  NeonRing,
  PendantLamp,
  Plant,
  Rug,
  Table,
  WallBoard,
  WallWindow,
} from './Primitives'
import type { Vec3 } from './Primitives'
import ExtraFurniture from './ExtraFurniture'
import { Interactive, armchairSeat, monitorSpot, shelfSpot, sofaSeat } from '../scenes/interaction'

/* 좌표: 방 바닥 중심(0,0,0) 기준, 내부 범위 ±2.75
 * 뒷벽 안쪽 면 z = -2.75, 왼쪽 벽 안쪽 면 x = -2.75
 * 문 / 계단 도착 지점은 비워 둠 */

const BACK = -2.73
const LEFT = -2.73
const FACE_X = Math.PI / 2 // 왼쪽 벽에 붙는 장식 회전

const seeded = (n: number) => {
  const x = Math.sin(n * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

interface ThemeProps {
  theme: RoomTheme
}

/* ---------------- 공용 소품 ---------------- */

export function Bookshelf({
  position,
  rotation = 0,
  theme,
  seed,
  frame,
}: {
  position: Vec3
  rotation?: number
  theme: RoomTheme
  seed: number
  frame?: string
}) {
  const bookColors = [theme.primary, theme.secondary, theme.accent, '#F6E3A1', '#9EC9A8', '#F2C6B4']
  const shelfTops = [0.05, 0.65, 1.25, 1.85]
  const books = shelfTops.flatMap((top, row) => {
    const items: { key: string; x: number; y: number; w: number; h: number; color: string }[] = []
    let x = -0.56
    let i = 0
    while (x < 0.45) {
      const r = seeded(seed * 100 + row * 17 + i)
      const w = 0.08 + r * 0.06
      const h = 0.3 + seeded(seed * 7 + row * 3 + i * 5) * 0.18
      items.push({ key: `${row}-${i}`, x: x + w / 2, y: top + h / 2, w, h, color: bookColors[Math.floor(r * 6) % 6] })
      x += w + 0.01
      i += 1
    }
    return items
  })
  const wood = frame ?? theme.furniture
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <Interactive act="read" place={shelfSpot}>
      <Block size={[1.3, 2.4, 0.05]} position={[0, 1.2, -0.18]} color={wood} />
      <Block size={[0.08, 2.4, 0.4]} position={[-0.61, 1.2, 0]} color={wood} />
      <Block size={[0.08, 2.4, 0.4]} position={[0.61, 1.2, 0]} color={wood} />
      {[0.025, 0.625, 1.225, 1.825, 2.375].map((y) => (
        <Block key={y} size={[1.24, 0.06, 0.38]} position={[0, y, 0]} color={wood} />
      ))}
      {books.map((b) => (
        <Block key={b.key} size={[b.w, b.h, 0.26]} position={[b.x, b.y, -0.02]} color={b.color} />
      ))}
      </Interactive>
    </group>
  )
}

export function Monitor({ position, rotation = 0, screen, glow }: { position: Vec3; rotation?: number; screen: string; glow: string }) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <Interactive act="work" place={monitorSpot}>
      <Block size={[0.22, 0.02, 0.16]} position={[0, 0.01, 0]} color="#3B4150" />
      <Block size={[0.05, 0.3, 0.05]} position={[0, 0.15, -0.02]} color="#3B4150" />
      <Block size={[0.66, 0.4, 0.04]} position={[0, 0.42, 0]} color="#1A2033" />
      <Block size={[0.6, 0.34, 0.01]} position={[0, 0.42, 0.021]} color={screen} emissive={glow} emissiveIntensity={0.9} />
      <Block size={[0.3, 0.03, 0.005]} position={[-0.1, 0.5, 0.028]} color="#FFFFFF" emissive="#FFFFFF" emissiveIntensity={0.5} />
      <Block size={[0.4, 0.03, 0.005]} position={[-0.05, 0.42, 0.028]} color="#F6C343" emissive="#F6C343" emissiveIntensity={0.5} />
      </Interactive>
    </group>
  )
}

export function DeskLamp({ position, color, light }: { position: Vec3; color: string; light: string }) {
  return (
    <group position={position}>
      <Cyl radius={0.08} height={0.03} position={[0, 0.015, 0]} color={color} />
      <Block size={[0.03, 0.4, 0.03]} position={[0, 0.2, 0]} color={color} />
      <Cyl radius={0.06} radiusBottom={0.14} height={0.14} position={[0, 0.42, 0]} color={light} emissive={light} emissiveIntensity={0.7} />
    </group>
  )
}

/** 1인 안락의자: +z 방향을 바라봄 */
export function Armchair({ position, rotation = 0, color, cushion }: { position: Vec3; rotation?: number; color: string; cushion: string }) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <Interactive act="sit" sit place={armchairSeat}>
      <Block size={[0.9, 0.42, 0.85]} position={[0, 0.21, 0]} color={color} />
      <Block size={[0.62, 0.1, 0.6]} position={[0, 0.47, 0.05]} color={cushion} />
      <Block size={[0.9, 0.6, 0.18]} position={[0, 0.6, -0.34]} color={color} />
      <Block size={[0.16, 0.3, 0.85]} position={[-0.37, 0.55, 0]} color={color} />
      <Block size={[0.16, 0.3, 0.85]} position={[0.37, 0.55, 0]} color={color} />
      </Interactive>
    </group>
  )
}

/** 소파: +z 방향을 바라봄 */
export function Sofa({ position, rotation = 0, length, color, cushion, pillow }: { position: Vec3; rotation?: number; length: number; color: string; cushion: string; pillow: string }) {
  const n = Math.max(2, Math.round((length - 0.36) / 0.8))
  const inner = length - 0.36
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <Interactive act="sit" sit place={sofaSeat(length)}>
      <Block size={[length, 0.38, 0.85]} position={[0, 0.19, 0]} color={color} />
      {Array.from({ length: n }, (_, i) => (
        <Block key={i} size={[inner / n - 0.04, 0.12, 0.62]} position={[-inner / 2 + (i + 0.5) * (inner / n), 0.44, 0.06]} color={cushion} />
      ))}
      <Block size={[length, 0.5, 0.2]} position={[0, 0.63, -0.33]} color={color} />
      <Block size={[0.18, 0.56, 0.85]} position={[-(length / 2 - 0.09), 0.28, 0]} color={color} />
      <Block size={[0.18, 0.56, 0.85]} position={[length / 2 - 0.09, 0.28, 0]} color={color} />
      <Block size={[0.35, 0.3, 0.1]} position={[-(length / 2 - 0.45), 0.66, -0.17]} rotation={[0, 0, 0.12]} color={pillow} />
      </Interactive>
    </group>
  )
}

export function Mug({ position, color }: { position: Vec3; color: string }) {
  return <Cyl radius={0.05} height={0.1} position={position} color={color} />
}

/* ======================= STUDY ======================= */
function StudyFurniture({ theme }: ThemeProps) {
  return (
    <>
      <Rug position={[0.4, 0, 0.8]} size={[2.6, 2.6]} color="#FBE7A8" round />
      <Rug position={[0.4, 0.025, 0.8]} size={[1.8, 1.8]} color={theme.secondary} round />

      {/* 뒷벽: 책장 2개 + 액자 + 시계 (오른쪽은 문) */}
      <Bookshelf position={[-1.55, 0, -2.5]} theme={theme} seed={1} />
      <Bookshelf position={[-0.2, 0, -2.5]} theme={theme} seed={2} />
      <Clock position={[1.3, 2.35, BACK]} color={theme.accent} />
      <WallBoard position={[1.3, 1.45, BACK]} size={[0.6, 0.8]} frame={theme.secondary} surface="#FFF5F8">
        <Ball radius={0.12} position={[0, 0.1, 0]} scale={[1, 1, 0.2]} color={theme.primary} />
        <Block size={[0.3, 0.04, 0.01]} position={[0, -0.2, 0]} color={theme.accent} />
      </WallBoard>

      {/* 왼쪽 벽: 창문 + 시험 일정 화이트보드 */}
      <WallWindow position={[LEFT, 1.75, -0.7]} rotationY={FACE_X} size={[1.2, 1.0]} frame="#FFFFFF" />
      <WallBoard position={[LEFT, 1.75, -2.05]} rotationY={FACE_X} size={[1.2, 0.8]} frame={theme.primary} surface="#FFFFFF">
        <Block size={[0.7, 0.05, 0.01]} position={[-0.2, 0.3, 0]} color={theme.accent} />
        {[0, 1, 2].map((i) => (
          <group key={i}>
            <Block size={[0.07, 0.07, 0.01]} position={[-0.5, 0.08 - i * 0.18, 0]} color={i === 0 ? '#69DB7C' : theme.secondary} />
            <Block size={[0.6, 0.03, 0.01]} position={[-0.08, 0.08 - i * 0.18, 0]} color="#C9B8CF" />
          </group>
        ))}
        <Block size={[0.26, 0.26, 0.01]} position={[0.45, 0.1, 0]} rotation={[0, 0, 0.1]} color="#FFE066" />
      </WallBoard>

      {/* 창가 공부 책상 + 공부하는 캐릭터 */}
      <Table position={[-2.3, 0, -0.7]} size={[0.8, 1.6]} color={theme.furniture} legColor={theme.primary} />
      <Block size={[0.3, 0.02, 0.42]} position={[-2.3, 0.79, -0.7]} color="#E6E1EA" />
      <Block size={[0.02, 0.28, 0.42]} position={[-2.46, 0.93, -0.7]} rotation={[0, 0, -0.2]} color="#FFFFFF" emissive={theme.glow} emissiveIntensity={0.5} />
      <DeskLamp position={[-2.45, 0.78, -1.3]} color={theme.accent} light={theme.lighting} />
      <Block size={[0.22, 0.06, 0.3]} position={[-2.35, 0.81, -0.05]} color={theme.primary} />
      <Block size={[0.2, 0.06, 0.28]} position={[-2.35, 0.87, -0.04]} color={theme.secondary} />
      <Chair position={[-1.6, 0, -0.7]} rotation={Math.PI / 2} color={theme.furniture} seatColor={theme.primary} />
      <Character position={[-1.62, 0, -0.7]} rotation={-Math.PI / 2} pose="sit" shirt={theme.secondary} pants="#6B5B7B" hair="#5A3A31" />

      {/* 좌식 티 테이블 + 방석 */}
      <Block size={[0.9, 0.3, 0.6]} position={[0.3, 0.15, 0.5]} color={theme.furniture} />
      <Mug position={[0.15, 0.35, 0.45]} color={theme.primary} />
      <Block size={[0.28, 0.04, 0.2]} position={[0.5, 0.32, 0.55]} color={theme.accent} />
      <Cyl radius={0.3} height={0.14} position={[0.3, 0.07, 1.25]} color={theme.primary} />
      <Cyl radius={0.3} height={0.14} position={[-0.6, 0.07, 0.6]} color={theme.secondary} />

      {/* 큐브 조명 */}
      <PendantLamp position={[0.0, 2.1, 0.2]} drop={0.7} color="#FFD6E8" />
      <PendantLamp position={[0.7, 2.35, 0.9]} drop={0.45} color="#FFE066" />
      <PendantLamp position={[-0.3, 2.5, 1.2]} drop={0.3} color={theme.secondary} />

      <Plant position={[-2.3, 0, 2.3]} potColor={theme.primary} />
      <FloorLamp position={[2.3, 0, -0.8]} shade={theme.lighting} />
    </>
  )
}

/* ======================= PROJECT ======================= */
function ProjectFurniture({ theme }: ThemeProps) {
  const cardColors = ['#4FC3F7', '#F6C343', '#5BD69A']
  return (
    <>
      <Rug position={[0.2, 0, 0.6]} size={[4.2, 2.8]} color="#34509A" />

      {/* 네온 LED 라인 */}
      <Block size={[5.5, 0.05, 0.05]} position={[0, 2.85, BACK]} color={theme.glow} emissive={theme.glow} emissiveIntensity={1.4} />
      <Block size={[0.05, 0.05, 5.5]} position={[LEFT, 2.85, 0]} color={theme.glow} emissive={theme.glow} emissiveIntensity={1.4} />

      {/* 뒷벽: 프로젝트 진행 보드 (To do / Doing / Done) */}
      <WallBoard position={[0, 2.3, BACK]} size={[2.0, 0.85]} frame="#C9D3E6" surface="#101A38">
        {cardColors.map((c, col) => (
          <group key={c} position={[-0.65 + col * 0.65, 0, 0]}>
            <Block size={[0.55, 0.06, 0.01]} position={[0, 0.33, 0]} color={c} emissive={c} emissiveIntensity={0.8} />
            {Array.from({ length: 3 - col }, (_, i) => (
              <Block key={i} size={[0.5, 0.15, 0.01]} position={[0, 0.15 - i * 0.2, 0]} color={c} emissive={c} emissiveIntensity={0.35} />
            ))}
          </group>
        ))}
      </WallBoard>

      {/* 듀얼 모니터 개발 책상 2개 + 코딩하는 캐릭터 */}
      {[
        { x: -1.3, shirt: '#E8EEF7', hair: '#2B2B2B' },
        { x: 1.3, shirt: theme.glow, hair: '#6B4226' },
      ].map(({ x, shirt, hair }) => (
        <group key={x} position={[x, 0, -2.05]}>
          <Table position={[0, 0, 0]} size={[2.0, 0.8]} color={theme.furniture} legColor={theme.primary} />
          <Monitor position={[-0.38, 0.78, -0.15]} rotation={0.18} screen={theme.primary} glow={theme.glow} />
          <Monitor position={[0.38, 0.78, -0.15]} rotation={-0.18} screen={theme.primary} glow={theme.glow} />
          <Block size={[0.5, 0.02, 0.16]} position={[0, 0.79, 0.15]} color="#C9D3E6" emissive={theme.glow} emissiveIntensity={0.15} />
          <Mug position={[0.75, 0.83, 0.15]} color="#FFFFFF" />
          <Chair position={[0, 0, 0.8]} color="#1B2850" seatColor={theme.secondary} />
          <Character position={[0, 0, 0.85]} rotation={Math.PI} pose="sit" shirt={shirt} pants="#2C3550" hair={hair} />
        </group>
      ))}

      {/* 왼쪽 벽: 네온 </> 사인 + 서버 랙 */}
      <group position={[LEFT + 0.02, 2.05, -0.4]} rotation={[0, FACE_X, 0]}>
        {[
          { p: [-0.42, 0.07, 0], r: 0.6, s: [0.25, 0.05, 0.02] },
          { p: [-0.42, -0.07, 0], r: -0.6, s: [0.25, 0.05, 0.02] },
          { p: [0, 0, 0], r: -0.35, s: [0.05, 0.4, 0.02] },
          { p: [0.42, 0.07, 0], r: -0.6, s: [0.25, 0.05, 0.02] },
          { p: [0.42, -0.07, 0], r: 0.6, s: [0.25, 0.05, 0.02] },
        ].map((b, i) => (
          <Block key={i} size={b.s as Vec3} position={b.p as Vec3} rotation={[0, 0, b.r]} color={theme.glow} emissive={theme.glow} emissiveIntensity={1.6} />
        ))}
      </group>
      <group position={[-2.35, 0, 0.4]}>
        <Block size={[0.7, 2.0, 0.8]} position={[0, 1.0, 0]} color="#141C33" />
        {Array.from({ length: 6 }, (_, i) => (
          <group key={i}>
            <Block size={[0.02, 0.18, 0.6]} position={[0.36, 0.3 + i * 0.28, 0]} color="#22305A" />
            <Block size={[0.02, 0.05, 0.05]} position={[0.37, 0.3 + i * 0.28, 0.22]} color={i % 2 ? '#5BD69A' : theme.glow} emissive={i % 2 ? '#5BD69A' : theme.glow} emissiveIntensity={1.5} />
          </group>
        ))}
      </group>

      {/* 회의용 라운드 테이블 + 빈백 */}
      <Cyl radius={0.5} height={0.05} position={[0.3, 0.72, 0.9]} color={theme.furniture} />
      <Cyl radius={0.05} height={0.7} position={[0.3, 0.35, 0.9]} color={theme.primary} />
      <Block size={[0.36, 0.02, 0.26]} position={[0.3, 0.755, 0.9]} color="#C9D3E6" />
      <Ball radius={0.42} position={[1.0, 0.27, 1.8]} scale={[1, 0.65, 1]} color={theme.secondary} />
      <Plant position={[2.3, 0, 2.3]} potColor="#C9D3E6" />
    </>
  )
}

/* ======================= MEETING ======================= */
function MeetingFurniture({ theme }: ThemeProps) {
  const xs = [-0.9, -0.1, 0.7]
  return (
    <>
      <Rug position={[-0.1, 0, 0.4]} size={[3.6, 2.8]} color={theme.secondary} />

      {/* 뒷벽: 금색 프레임 프레젠테이션 스크린 + 크레덴자 */}
      <WallBoard position={[0, 1.75, BACK]} size={[2.3, 1.25]} frame={theme.primary} surface="#FFFDF7">
        {[0.3, 0.55, 0.42, 0.75].map((h, i) => (
          <Block key={i} size={[0.22, h, 0.01]} position={[-0.6 + i * 0.32, -0.45 + h / 2, 0]} color={i === 3 ? theme.primary : theme.secondary} />
        ))}
        <Block size={[0.7, 0.06, 0.01]} position={[0.55, 0.4, 0]} color={theme.accent} />
        <Block size={[0.5, 0.04, 0.01]} position={[0.5, 0.25, 0]} color="#D8CBB0" />
      </WallBoard>
      <Block size={[2.6, 0.6, 0.45]} position={[0, 0.3, -2.5]} color={theme.furniture} />
      {[-0.8, 0, 0.8].map((x) => (
        <Block key={x} size={[0.3, 0.04, 0.02]} position={[x, 0.45, -2.27]} color={theme.primary} />
      ))}
      <Cyl radius={0.1} radiusBottom={0.07} height={0.3} position={[-1.0, 0.75, -2.5]} color={theme.primary} />
      <WallBoard position={[-2.0, 1.8, BACK]} size={[0.6, 0.8]} frame={theme.primary} surface={theme.secondary}>
        <Block size={[0.3, 0.3, 0.01]} position={[0, 0.05, 0]} rotation={[0, 0, Math.PI / 4]} color={theme.primary} />
      </WallBoard>

      {/* 대리석 회의 테이블 + 골드 다리 */}
      <Block size={[2.6, 0.09, 1.2]} position={[-0.1, 0.76, 0.4]} color="#FBF6EC" />
      <Block size={[2.64, 0.03, 1.24]} position={[-0.1, 0.71, 0.4]} color={theme.primary} />
      <Block size={[0.3, 0.7, 0.7]} position={[-0.9, 0.35, 0.4]} color={theme.primary} />
      <Block size={[0.3, 0.7, 0.7]} position={[0.7, 0.35, 0.4]} color={theme.primary} />
      {xs.map((x) => (
        <group key={x}>
          <Block size={[0.24, 0.01, 0.32]} position={[x, 0.81, 0.85]} color="#FFFFFF" />
          <Block size={[0.24, 0.01, 0.32]} position={[x, 0.81, -0.05]} color="#FFFFFF" />
          <Chair position={[x, 0, 1.4]} color={theme.primary} seatColor={theme.furniture} />
          <Chair position={[x, 0, -0.6]} rotation={Math.PI} color={theme.primary} seatColor={theme.furniture} />
        </group>
      ))}
      <Cyl radius={0.07} height={0.25} position={[-0.1, 0.93, 0.4]} color="#D8EEF2" />
      <Character position={[-0.9, 0, -0.65]} pose="sit" shirt="#FFFFFF" pants="#5A5048" hair="#2B2B2B" />
      <Character position={[0.7, 0, 1.45]} rotation={Math.PI} pose="sit" shirt={theme.accent} pants="#3E3A36" hair="#7A4E2D" />
      {/* 발표하는 캐릭터 */}
      <Character position={[-1.45, 0, -1.75]} rotation={0.5} arms="point" shirt={theme.primary} pants="#3E3A36" hair="#3B2A20" />

      {/* 골드 샹들리에 */}
      <PendantLamp position={[-0.1, 2.25, 0.4]} drop={0.6} color={theme.glow} shape="dome" />

      <WallWindow position={[LEFT, 1.8, 0.4]} rotationY={FACE_X} size={[1.4, 1.1]} frame={theme.primary} />
      <Plant position={[2.3, 0, -1.2]} potColor={theme.primary} scale={1.1} />
      <Plant position={[-2.3, 0, 2.3]} potColor={theme.furniture} />
      <Plant position={[2.3, 0, 2.4]} potColor={theme.furniture} scale={0.8} />
    </>
  )
}

/* ======================= LOUNGE ======================= */
function LoungeFurniture({ theme }: ThemeProps) {
  return (
    <>
      <Rug position={[0.8, 0, 0.1]} size={[3.4, 3.4]} color="#EFE6D2" round />

      {/* 뒷벽: 창문 + 시계 + 화분 선반 (가운데는 문) */}
      <WallWindow position={[-2.0, 1.8, BACK]} size={[0.9, 1.1]} frame={theme.furniture} />
      <Clock position={[0.9, 2.4, BACK]} color={theme.furniture} />
      <Block size={[1.3, 0.06, 0.26]} position={[1.9, 1.75, -2.62]} color={theme.furniture} />
      <Plant position={[1.55, 1.78, -2.62]} scale={0.38} potColor="#FFFFFF" />
      <Plant position={[2.15, 1.78, -2.62]} scale={0.32} potColor={theme.accent} />

      {/* 소파 + 쉬는 캐릭터 */}
      <Sofa position={[1.55, 0, -2.25]} length={2.2} color={theme.primary} cushion={theme.secondary} pillow="#F6E3A1" />
      <Character position={[1.1, 0, -2.1]} pose="sit" arms="down" shirt="#F2E2C4" pants="#5D4A3A" hair="#2B2B2B" />
      <Mug position={[1.45, 0.62, -1.85]} color="#FFFFFF" />

      {/* 커피 테이블 + 안락의자 */}
      <Cyl radius={0.55} height={0.07} position={[1.15, 0.4, -0.5]} color={theme.furniture} />
      <Cyl radius={0.08} height={0.38} position={[1.15, 0.19, -0.5]} color="#6E5136" />
      <Mug position={[1.0, 0.48, -0.6]} color="#FFFFFF" />
      <Block size={[0.3, 0.05, 0.22]} position={[1.3, 0.46, -0.35]} color={theme.accent} />
      <Armchair position={[-0.4, 0, 0.0]} rotation={Math.PI / 2} color={theme.accent} cushion={theme.secondary} />

      {/* 왼쪽 벽: 액자 + 커피 바 */}
      <WallBoard position={[LEFT, 2.0, -2.0]} rotationY={FACE_X} size={[0.7, 0.55]} frame={theme.furniture} surface={theme.secondary}>
        <Ball radius={0.14} position={[0, 0, 0]} scale={[1, 1, 0.2]} color={theme.accent} />
      </WallBoard>
      <group position={[-2.35, 0, 1.4]}>
        <Block size={[0.7, 1.0, 2.0]} position={[0, 0.5, 0]} color={theme.furniture} />
        <Block size={[0.8, 0.06, 2.1]} position={[0, 1.03, 0]} color="#F5EFE4" />
        <Block size={[0.35, 0.42, 0.32]} position={[-0.05, 1.27, -0.55]} color="#4B4540" />
        <Block size={[0.12, 0.08, 0.12]} position={[0.14, 1.12, -0.55]} color="#C9C2B8" />
        <Mug position={[0.1, 1.11, 0.2]} color="#FFFFFF" />
        <Mug position={[0.1, 1.11, 0.45]} color={theme.accent} />
        <Cyl radius={0.1} height={0.25} position={[0.05, 1.18, 0.8]} color="#E9D3A8" />
      </group>
      <group position={[-1.6, 0, 1.0]}>
        <Cyl radius={0.03} height={0.7} position={[0, 0.35, 0]} color="#6E5136" />
        <Cyl radius={0.2} height={0.06} position={[0, 0.72, 0]} color={theme.primary} />
        <Cyl radius={0.18} height={0.03} position={[0, 0.015, 0]} color="#6E5136" />
      </group>
      <Character position={[-1.2, 0, 1.5]} rotation={-Math.PI / 2} shirt={theme.accent} pants="#4A3F35" hair="#8A5A3B" />

      <FloorLamp position={[2.4, 0, 1.0]} shade={theme.lighting} />
      <Plant position={[0.6, 0, 2.3]} scale={1.2} potColor="#F5EFE4" />
      <Plant position={[-2.3, 0, -2.3]} scale={1.1} potColor={theme.furniture} />
    </>
  )
}

/* ======================= CREATIVE ======================= */
function CreativeFurniture({ theme }: ThemeProps) {
  const noteColors = [theme.accent, '#FFE066', '#69DB7C', '#4DABF7', '#FF8FAB', theme.secondary]
  const notes = Array.from({ length: 12 }, (_, i) => ({
    key: i,
    x: -0.95 + (i % 4) * 0.62 + (seeded(i + 3) - 0.5) * 0.1,
    y: 0.38 - Math.floor(i / 4) * 0.38 + (seeded(i + 11) - 0.5) * 0.08,
    tilt: (seeded(i + 29) - 0.5) * 0.3,
    color: noteColors[Math.floor(seeded(i + 41) * 6) % 6],
  }))
  return (
    <>
      <Rug position={[0.4, 0, 0.6]} size={[2.8, 2.8]} color="#B8478F" round />
      <Rug position={[0.4, 0.025, 0.6]} size={[1.8, 1.8]} color={theme.primary} round />

      {/* 네온 라인 */}
      <Block size={[5.5, 0.05, 0.05]} position={[0, 2.85, BACK]} color={theme.glow} emissive={theme.glow} emissiveIntensity={1.5} />
      <Block size={[0.05, 0.05, 5.5]} position={[LEFT, 2.85, 0]} color={theme.glow} emissive={theme.glow} emissiveIntensity={1.5} />

      {/* 아이디어 보드 */}
      <WallBoard position={[0.4, 1.85, BACK]} size={[2.6, 1.3]} frame={theme.furniture} surface="#E9D3B0">
        {notes.map((n) => (
          <Block key={n.key} size={[0.3, 0.3, 0.015]} position={[n.x, n.y, 0]} rotation={[0, 0, n.tilt]} color={n.color} />
        ))}
      </WallBoard>

      {/* 작업 책상: 신디사이저 + 모니터 */}
      <Table position={[-0.6, 0, -2.25]} size={[1.7, 0.7]} color={theme.furniture} legColor={theme.base} />
      <Block size={[1.0, 0.06, 0.3]} position={[-0.6, 0.81, -2.15]} color="#1E1A2E" />
      {Array.from({ length: 10 }, (_, i) => (
        <Block key={i} size={[0.07, 0.01, 0.12]} position={[-1.03 + i * 0.095, 0.845, -2.08]} color="#FFFFFF" />
      ))}
      <Monitor position={[-0.2, 0.78, -2.45]} screen={theme.primary} glow={theme.glow} />
      <Cyl radius={0.2} height={0.5} position={[-0.6, 0.25, -1.55]} color={theme.accent} />

      {/* 왼쪽 벽: 네온 링 + 소품 선반 + 기타 */}
      <NeonRing position={[LEFT + 0.03, 2.0, -2.2]} rotationY={FACE_X} radius={0.42} color={theme.glow} />
      {[1.25, 1.75].map((y) => (
        <Block key={y} size={[0.3, 0.05, 1.4]} position={[-2.6, y, 0.9]} color={theme.furniture} />
      ))}
      {[0.4, 0.7, 1.0, 1.3].map((z, i) => (
        <Block key={z} size={[0.18, 0.28, 0.12]} position={[-2.6, 1.42, z]} color={noteColors[i]} />
      ))}
      {[0.5, 0.9, 1.3].map((z, i) => (
        <Ball key={z} radius={0.09} position={[-2.6, 1.87, z]} color={noteColors[i + 2]} />
      ))}
      <group position={[-2.4, 0, -0.2]} rotation={[0, 0, -0.15]}>
        <Ball radius={0.26} position={[0, 0.4, 0]} scale={[1, 1.3, 0.4]} color={theme.accent} />
        <Block size={[0.07, 0.9, 0.05]} position={[0, 1.05, 0]} color="#3A2A1E" />
        <Block size={[0.12, 0.16, 0.06]} position={[0, 1.55, 0]} color="#3A2A1E" />
      </group>

      {/* 이젤 + 그림 그리는 캐릭터 */}
      <group position={[1.5, 0, -0.9]} rotation={[0, -0.45, 0]}>
        <Block size={[0.05, 1.8, 0.05]} position={[-0.35, 0.9, 0]} rotation={[0, 0, 0.12]} color={globalPalette.naturalWood} />
        <Block size={[0.05, 1.8, 0.05]} position={[0.35, 0.9, 0]} rotation={[0, 0, -0.12]} color={globalPalette.naturalWood} />
        <Block size={[0.05, 1.7, 0.05]} position={[0, 0.85, -0.35]} rotation={[0.25, 0, 0]} color={globalPalette.naturalWood} />
        <Block size={[0.9, 0.05, 0.12]} position={[0, 0.8, 0.05]} color={globalPalette.naturalWood} />
        <Block size={[0.85, 1.05, 0.04]} position={[0, 1.35, 0.04]} color="#FFFFFF" />
        <Block size={[0.3, 0.25, 0.01]} position={[-0.15, 1.5, 0.065]} color={theme.accent} />
        <Block size={[0.25, 0.3, 0.01]} position={[0.15, 1.25, 0.065]} color="#4DABF7" />
        <Block size={[0.4, 0.12, 0.01]} position={[0, 1.02, 0.065]} color="#FFE066" />
      </group>
      <Character position={[1.12, 0, -0.1]} rotation={-0.45 + Math.PI} arms="point" shirt="#FFE066" pants="#3B2F5E" hair="#C2185B" />

      {/* 빈백 */}
      <Ball radius={0.45} position={[2.2, 0.3, 0.7]} scale={[1, 0.65, 1]} color={theme.accent} />
      <Ball radius={0.4} position={[-1.6, 0.26, 1.1]} scale={[1, 0.65, 1]} color={theme.secondary} />
      <Plant position={[-2.3, 0, 2.3]} potColor={theme.accent} />
    </>
  )
}

/* ======================= CHALLENGE (Rainbow) ======================= */
function ChallengeFurniture({ theme, progress = [] }: ThemeProps & { progress?: number[] }) {
  const bars = progress.length ? progress.slice(0, 7) : [0.2, 0.5, 0.35, 0.7, 0.1]
  return (
    <>
      {/* 무지개 줄무늬 러그 */}
      {RAINBOW.map((c, i) => (
        <Block key={c} size={[0.42, 0.02, 2.4]} position={[-0.86 + i * 0.42, 0.01, 1.1]} color={c} roughness={1} />
      ))}

      {/* 벽 상단 무지개 띠 */}
      {RAINBOW.map((c, i) => (
        <group key={c}>
          <Block size={[5.5, 0.09, 0.02]} position={[0, 2.92 - i * 0.09, BACK + 0.01]} color={c} />
          <Block size={[0.02, 0.09, 5.5]} position={[LEFT + 0.01, 2.92 - i * 0.09, 0]} color={c} />
        </group>
      ))}

      {/* 뒷벽: 실제 달성률을 보여주는 진행 막대 */}
      <WallBoard position={[1.5, 1.35, BACK]} size={[2.1, 1.3]} frame="#FFFFFF" surface="#2B2D42">
        {bars.map((p, i) => {
          const c = RAINBOW[i % RAINBOW.length]
          const x = -0.85 + i * (1.7 / Math.max(bars.length - 1, 1))
          const h = Math.max(0.04, Math.min(1, p) * 1.0)
          return (
            <group key={i}>
              <Block size={[0.18, 1.0, 0.01]} position={[x, -0.05, 0]} color="#3D405B" />
              <Block size={[0.18, h, 0.015]} position={[x, -0.55 + h / 2, 0.005]} color={c} emissive={c} emissiveIntensity={0.7} />
            </group>
          )
        })}
      </WallBoard>

      {/* 다트 과녁 (목표!) */}
      <group position={[-1.95, 1.6, BACK]}>
        {['#FF6B6B', '#FFFFFF', '#4DABF7', '#FFFFFF', '#FFD43B'].map((c, i) => (
          <Cyl key={i} radius={0.42 - i * 0.08} height={0.04 + i * 0.012} rotation={[Math.PI / 2, 0, 0]} color={c} />
        ))}
      </group>

      {/* 왼쪽 벽: 비전 보드 (폴라로이드) */}
      <WallBoard position={[LEFT, 1.8, -1.5]} rotationY={FACE_X} size={[1.6, 1.0]} frame="#FFD43B" surface="#FFFFFF">
        {RAINBOW.slice(0, 6).map((c, i) => (
          <group key={c} position={[-0.52 + (i % 3) * 0.52, 0.22 - Math.floor(i / 3) * 0.46, 0]} rotation={[0, 0, (seeded(i) - 0.5) * 0.25]}>
            <Block size={[0.38, 0.4, 0.01]} color="#F8F9FA" />
            <Block size={[0.32, 0.27, 0.012]} position={[0, 0.04, 0]} color={c} />
          </group>
        ))}
      </WallBoard>

      {/* 트로피 진열장 */}
      <group position={[-2.45, 0, -0.35]}>
        <Block size={[0.5, 0.9, 1.2]} position={[0, 0.45, 0]} color="#FFFFFF" />
        {[
          { z: -0.35, c: '#C0C0C0', h: 0.3 },
          { z: 0.0, c: '#FFD43B', h: 0.42 },
          { z: 0.35, c: '#E8A87C', h: 0.26 },
        ].map((t) => (
          <group key={t.z} position={[0, 0.9, t.z]}>
            <Block size={[0.16, 0.06, 0.16]} position={[0, 0.03, 0]} color="#5C5470" />
            <Cyl radius={0.03} height={t.h * 0.4} position={[0, 0.06 + t.h * 0.2, 0]} color={t.c} />
            <Cyl radius={0.11} radiusBottom={0.05} height={t.h * 0.5} position={[0, 0.06 + t.h * 0.65, 0]} color={t.c} />
          </group>
        ))}
      </group>

      {/* 시상대 + 축하하는 캐릭터 */}
      <group position={[0.4, 0, 1.0]}>
        <Block size={[0.7, 0.35, 0.7]} position={[-0.7, 0.175, 0]} color="#4DABF7" />
        <Block size={[0.7, 0.55, 0.7]} position={[0, 0.275, 0]} color="#FFD43B" />
        <Block size={[0.7, 0.25, 0.7]} position={[0.7, 0.125, 0]} color="#FF6B6B" />
        <Character position={[0, 0.55, 0]} arms="point" shirt="#DA77F2" pants="#4C4A6B" hair="#3B2A20" />
      </group>

      {/* 풍선 */}
      {[
        { p: [2.3, 2.2, 2.3], c: '#FF6B6B' },
        { p: [2.0, 2.5, 2.1], c: '#FFD43B' },
        { p: [2.45, 2.6, 1.85], c: '#4DABF7' },
      ].map((b) => (
        <group key={b.c}>
          <Ball radius={0.2} position={b.p as Vec3} scale={[1, 1.2, 1]} color={b.c} />
          <Block size={[0.01, b.p[1] - 0.2, 0.01]} position={[b.p[0], (b.p[1] - 0.2) / 2, b.p[2]]} color="#8A8A8A" />
        </group>
      ))}

      <PendantLamp position={[1.2, 2.3, 0.0]} drop={0.5} color={softTone(theme.secondary, 0.2)} />
      <Plant position={[2.3, 0, -0.4]} potColor="#69DB7C" />
    </>
  )
}

export default function RoomFurniture({
  id,
  theme,
  challengeProgress,
}: {
  id: RoomId
  theme: RoomTheme
  challengeProgress?: number[]
}) {
  switch (id) {
    case 'study':
    case 'studyM':
      return <StudyFurniture theme={theme} />
    case 'project':
      return <ProjectFurniture theme={theme} />
    case 'meeting':
      return <MeetingFurniture theme={theme} />
    case 'lounge':
      return <LoungeFurniture theme={theme} />
    case 'creative':
      return <CreativeFurniture theme={theme} />
    case 'challenge':
      return <ChallengeFurniture theme={theme} progress={challengeProgress} />
    default:
      return <ExtraFurniture id={id} theme={theme} />
  }
}
