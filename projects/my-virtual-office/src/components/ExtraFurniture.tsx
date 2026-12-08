import type { RoomId, RoomTheme } from '../scenes/roomThemes'
import { globalPalette, softTone } from '../scenes/roomThemes'
import { Armchair, Bookshelf, DeskLamp, Monitor, Mug } from './Furniture'
import { Ball, Block, Chair, Clock, Cyl, FloorLamp, PendantLamp, Plant, Rug, Table, WallBoard, WallWindow } from './Primitives'
import type { Vec3 } from './Primitives'
import { Interactive, fixedSpot } from '../scenes/interaction'

/* 새로 추가한 10개 방의 가구 (좌표: 방 바닥 중심, 내부 ±2.75)
 * 계단 · 문이 닿는 자리는 비워 둠 */

const BACK = -2.73
const LEFT = -2.73
const FACE_X = Math.PI / 2

interface P {
  theme: RoomTheme
}

/** 낮은 서랍/랙 */
function Cabinet({ position, size, color, handle = '#C9C2B8' }: { position: Vec3; size: Vec3; color: string; handle?: string }) {
  return (
    <group position={position}>
      <Block size={size} position={[0, size[1] / 2, 0]} color={color} />
      <Block size={[size[0] * 0.5, 0.03, 0.02]} position={[0, size[1] * 0.7, size[2] / 2 + 0.01]} color={handle} />
    </group>
  )
}

/* ---------------- Data Lab ---------------- */
function DataLab({ theme }: P) {
  const bars = [0.35, 0.6, 0.45, 0.8, 0.55, 0.9]
  return (
    <>
      <Rug position={[0, 0, 0.3]} size={[3.6, 2.4]} color={softTone(theme.secondary, 0.6)} />
      {/* 분석 대시보드 벽 */}
      <WallBoard position={[0.2, 1.9, BACK]} size={[2.6, 1.2]} frame={theme.primary} surface="#0E2A33">
        {bars.map((h, i) => (
          <Block key={i} size={[0.16, h * 0.8, 0.01]} position={[-1.05 + i * 0.22, -0.5 + (h * 0.8) / 2, 0]} color={theme.glow} emissive={theme.glow} emissiveIntensity={0.9} />
        ))}
        {[0, 1, 2, 3, 4].map((i) => (
          <Ball key={i} radius={0.035} position={[0.5 + i * 0.15, -0.3 + Math.sin(i) * 0.25 + i * 0.08, 0]} color="#FFD43B" />
        ))}
        <Cyl radius={0.2} height={0.01} position={[0.85, 0.3, 0]} rotation={[Math.PI / 2, 0, 0]} color="#FF8787" emissive="#FF8787" emissiveIntensity={0.6} />
      </WallBoard>
      {/* 3모니터 분석 책상 */}
      <Table position={[0.2, 0, -2.05]} size={[2.6, 0.8]} color={theme.furniture} legColor={theme.primary} />
      {[-0.65, 0.2, 1.05].map((x, i) => (
        <Monitor key={x} position={[x, 0.78, -2.2]} rotation={(1 - i) * 0.2} screen="#0E2A33" glow={theme.glow} />
      ))}
      <Block size={[0.5, 0.02, 0.16]} position={[0.2, 0.79, -1.8]} color="#DDE7EA" />
      <Chair position={[0.2, 0, -1.25]} color={theme.primary} seatColor={theme.secondary} />
      {/* 서버 랙 2개 */}
      {[-0.6, 0.4].map((z) => (
        <group key={z} position={[-2.35, 0, z]}>
          <Block size={[0.7, 2.1, 0.8]} position={[0, 1.05, 0]} color="#102A33" />
          {Array.from({ length: 6 }, (_, k) => (
            <Block key={k} size={[0.02, 0.05, 0.05]} position={[0.36, 0.3 + k * 0.3, 0.25]} color={k % 2 ? '#69DB7C' : theme.glow} emissive={k % 2 ? '#69DB7C' : theme.glow} emissiveIntensity={1.5} />
          ))}
        </group>
      ))}
      {/* 데이터 큐브 홀로그램 테이블 */}
      <Cyl radius={0.5} height={0.06} position={[1.3, 0.72, 0.5]} color={theme.furniture} />
      <Cyl radius={0.06} height={0.7} position={[1.3, 0.35, 0.5]} color={theme.primary} />
      {[0, 1, 2].flatMap((a) =>
        [0, 1, 2].map((b) => (
          <Block
            key={`${a}${b}`}
            size={[0.1, 0.1, 0.1]}
            position={[1.15 + a * 0.15, 0.85 + ((a + b) % 3) * 0.13, 0.35 + b * 0.15]}
            color={theme.glow}
            emissive={theme.glow}
            emissiveIntensity={1}
            opacity={0.75}
          />
        )),
      )}
      <Plant position={[-2.3, 0, 2.3]} potColor={theme.furniture} />
    </>
  )
}

/* ---------------- Research Library ---------------- */
function Research({ theme }: P) {
  return (
    <>
      <Rug position={[0.2, 0, 0.6]} size={[3.4, 2.6]} color="#8F3B2E" />
      <Rug position={[0.2, 0.02, 0.6]} size={[3.0, 2.2]} color="#C98A5E" />
      {[-2.0, -0.65, 0.7, 2.0].map((x, i) => (
        <Bookshelf key={x} position={[x, 0, -2.5]} theme={theme} seed={20 + i} frame="#6E4A2E" />
      ))}
      <Bookshelf position={[-2.5, 0, -0.9]} rotation={FACE_X} theme={theme} seed={31} frame="#6E4A2E" />
      <Bookshelf position={[-2.5, 0, 0.45]} rotation={FACE_X} theme={theme} seed={32} frame="#6E4A2E" />
      {/* 열람 테이블 */}
      <Table position={[0.3, 0, 0.5]} size={[1.9, 1.0]} color="#8A5A35" legColor="#5A3A22" />
      <Block size={[0.5, 0.02, 0.35]} position={[0.0, 0.79, 0.45]} rotation={[0, 0.1, 0]} color="#FFFDF5" />
      <Block size={[0.02, 0.03, 0.35]} position={[0.0, 0.8, 0.45]} color="#C9B79C" />
      {[0, 1, 2].map((k) => (
        <Block key={k} size={[0.3, 0.07, 0.22]} position={[0.85, 0.81 + k * 0.07, 0.3]} rotation={[0, k * 0.2, 0]} color={[theme.primary, '#3B5BDB', theme.accent][k]} />
      ))}
      <DeskLamp position={[0.9, 0.78, 0.8]} color="#2F9E44" light={theme.lighting} />
      <Chair position={[0.0, 0, 1.25]} color="#6E4A2E" seatColor={theme.secondary} />
      <Chair position={[0.6, 0, -0.25]} rotation={Math.PI} color="#6E4A2E" seatColor={theme.secondary} />
      {/* 사다리 */}
      <group position={[1.35, 0, -2.2]} rotation={[-0.25, 0, 0]}>
        {[-0.2, 0.2].map((x) => (
          <Block key={x} size={[0.05, 2.4, 0.05]} position={[x, 1.2, 0]} color="#A8683A" />
        ))}
        {[0.4, 0.8, 1.2, 1.6, 2.0].map((y) => (
          <Block key={y} size={[0.4, 0.04, 0.04]} position={[0, y, 0]} color="#A8683A" />
        ))}
      </group>
      <Armchair position={[-1.4, 0, 1.9]} rotation={Math.PI * 0.8} color="#8F3B2E" cushion="#F2DCC2" />
      <FloorLamp position={[-2.3, 0, 2.3]} shade={theme.lighting} />
      <PendantLamp position={[0.3, 2.2, 0.5]} drop={0.6} color={theme.glow} shape="dome" />
    </>
  )
}

/* ---------------- Career Room ---------------- */
function Career({ theme }: P) {
  const colColors = ['#91A7FF', '#FFD43B', '#69DB7C', '#FF8787']
  return (
    <>
      <Rug position={[0.6, 0, 0.6]} size={[3.0, 2.2]} color={softTone(theme.secondary, 0.5)} />
      {/* 이력서 액자 */}
      <WallBoard position={[-1.7, 1.75, BACK]} size={[0.8, 1.1]} frame={theme.primary} surface="#FFFFFF">
        <Block size={[0.25, 0.25, 0.01]} position={[-0.2, 0.3, 0]} color={theme.secondary} />
        {[0.32, 0.22, 0.05, -0.05, -0.15, -0.25, -0.35].map((y, i) => (
          <Block key={i} size={[i < 2 ? 0.3 : 0.6, 0.03, 0.01]} position={[i < 2 ? 0.15 : 0, y, 0]} color="#ADB5BD" />
        ))}
      </WallBoard>
      {/* 지원 현황 칸반 */}
      <WallBoard position={[LEFT, 1.75, 0.2]} rotationY={FACE_X} size={[2.0, 1.0]} frame={theme.primary} surface="#F8F9FA">
        {colColors.map((c, i) => (
          <group key={c} position={[-0.72 + i * 0.48, 0, 0]}>
            <Block size={[0.42, 0.06, 0.01]} position={[0, 0.4, 0]} color={c} />
            {Array.from({ length: 3 - (i % 3) }, (_, k) => (
              <Block key={k} size={[0.38, 0.15, 0.01]} position={[0, 0.2 - k * 0.2, 0]} color={softTone(c, 0.5)} />
            ))}
          </group>
        ))}
      </WallBoard>
      {/* 책상 + 노트북 + 모니터 */}
      <Table position={[1.2, 0, -2.05]} size={[2.0, 0.8]} color={theme.furniture} legColor={theme.primary} />
      <Monitor position={[1.55, 0.78, -2.25]} screen="#FFFFFF" glow={theme.secondary} />
      <Block size={[0.38, 0.02, 0.28]} position={[0.8, 0.79, -1.95]} color="#CED4DA" />
      <Block size={[0.38, 0.26, 0.02]} position={[0.8, 0.93, -2.09]} rotation={[-0.25, 0, 0]} color="#FFFFFF" emissive={theme.glow} emissiveIntensity={0.3} />
      <Chair position={[1.2, 0, -1.3]} color={theme.primary} seatColor={theme.secondary} />
      {/* 면접 테이블 */}
      <Cyl radius={0.45} height={0.05} position={[1.3, 0.7, 1.0]} color={theme.furniture} />
      <Cyl radius={0.05} height={0.68} position={[1.3, 0.34, 1.0]} color={theme.primary} />
      <Chair position={[0.6, 0, 1.0]} rotation={Math.PI / 2} color={theme.primary} seatColor={theme.secondary} />
      <Chair position={[2.0, 0, 1.0]} rotation={-Math.PI / 2} color={theme.primary} seatColor={theme.secondary} />
      {/* 옷걸이 + 정장 */}
      <group position={[-2.3, 0, 2.2]}>
        <Cyl radius={0.03} height={1.9} position={[0, 0.95, 0]} color="#495057" />
        <Cyl radius={0.2} height={0.03} position={[0, 0.02, 0]} color="#495057" />
        <Block size={[0.45, 0.7, 0.15]} position={[0.08, 1.35, 0]} color="#343A40" />
        <Block size={[0.08, 0.3, 0.16]} position={[0.08, 1.55, 0.01]} color="#FFFFFF" />
      </group>
      <Plant position={[2.3, 0, 2.3]} potColor={theme.furniture} />
      <Cabinet position={[-2.35, 0, -2.2]} size={[0.6, 0.9, 0.7]} color={theme.furniture} />
    </>
  )
}

/* ---------------- Planning Room ---------------- */
function Planning({ theme }: P) {
  const marks = [3, 8, 11, 17, 22, 26]
  const colors = ['#FF8787', '#FFD43B', '#69DB7C', '#74C0FC', '#B197FC', '#FFA94D']
  return (
    <>
      <Rug position={[0.5, 0, 0.6]} size={[3.0, 2.6]} color={softTone(theme.secondary, 0.4)} />
      {/* 월간 캘린더 */}
      <WallBoard position={[0, 1.8, BACK]} size={[2.4, 1.4]} frame={theme.primary} surface="#FFFFFF">
        <Block size={[2.3, 0.14, 0.01]} position={[0, 0.6, 0]} color={theme.primary} />
        {Array.from({ length: 28 }, (_, d) => {
          const k = marks.indexOf(d)
          return (
            <Block
              key={d}
              size={[0.28, 0.2, 0.01]}
              position={[-1.0 + (d % 7) * 0.33, 0.35 - Math.floor(d / 7) * 0.27, 0]}
              color={k >= 0 ? colors[k] : '#F1F3F5'}
            />
          )
        })}
      </WallBoard>
      {/* 타임라인 (왼쪽 벽) */}
      <WallBoard position={[LEFT, 1.7, 1.0]} rotationY={FACE_X} size={[1.8, 0.7]} frame={theme.primary} surface="#F8FBFF">
        <Block size={[1.6, 0.03, 0.01]} position={[0, 0, 0]} color={theme.primary} />
        {[-0.7, -0.2, 0.3, 0.7].map((x, i) => (
          <group key={x}>
            <Cyl radius={0.06} height={0.02} position={[x, 0, 0.005]} rotation={[Math.PI / 2, 0, 0]} color={colors[i]} />
            <Block size={[0.3, 0.1, 0.01]} position={[x, i % 2 ? -0.18 : 0.18, 0]} color={softTone(colors[i], 0.4)} />
          </group>
        ))}
      </WallBoard>
      <Table position={[1.5, 0, -1.9]} size={[1.6, 0.8]} color={theme.furniture} legColor={theme.primary} />
      <Clock position={[1.5, 2.35, BACK]} color={theme.primary} />
      <Block size={[0.35, 0.02, 0.45]} position={[1.4, 0.79, -1.9]} color="#FFFFFF" />
      <Chair position={[1.5, 0, -1.15]} color={theme.primary} seatColor={theme.secondary} />
      {/* 우선순위 스탠딩 보드 */}
      <group position={[0.2, 0, 1.0]} rotation={[0, 0.3, 0]}>
        {[-0.6, 0.6].map((x) => (
          <Block key={x} size={[0.05, 1.6, 0.05]} position={[x, 0.8, 0]} color="#ADB5BD" />
        ))}
        <Block size={[1.3, 0.9, 0.04]} position={[0, 1.2, 0]} color="#FFFFFF" />
        {['#FF8787', '#FFD43B', '#69DB7C'].map((c, i) => (
          <Block key={c} size={[1.1, 0.18, 0.01]} position={[0, 1.48 - i * 0.26, 0.03]} color={c} />
        ))}
      </group>
      <Plant position={[2.3, 0, 2.3]} potColor={theme.furniture} />
      <Plant position={[-2.3, 0, 2.3]} scale={0.8} potColor={theme.secondary} />
    </>
  )
}

/* ---------------- Deep Focus Room ---------------- */
function Focus({ theme }: P) {
  return (
    <>
      <Rug position={[-0.4, 0, -0.6]} size={[2.6, 2.6]} color="#7A3B2E" round />
      <WallWindow position={[-0.4, 1.85, BACK]} size={[1.6, 1.1]} frame="#5B3A2E" />
      {[-1.45, 0.65].map((x) => (
        <Block key={x} size={[0.4, 2.2, 0.06]} position={[x, 1.6, -2.66]} color={theme.primary} />
      ))}
      {/* 단 하나의 책상 */}
      <Table position={[-0.4, 0, -2.0]} size={[1.8, 0.8]} color="#6B4630" legColor="#3E2A1E" />
      <Monitor position={[-0.4, 0.78, -2.2]} screen="#2B1A14" glow={theme.glow} />
      <DeskLamp position={[0.3, 0.78, -2.15]} color="#3E2A1E" light={theme.glow} />
      {/* 토마토 타이머 */}
      <Ball radius={0.12} position={[-1.05, 0.9, -1.85]} color="#E03131" />
      <Block size={[0.06, 0.05, 0.06]} position={[-1.05, 1.03, -1.85]} color="#2F9E44" />
      <Mug position={[0.15, 0.83, -1.75]} color="#FFFFFF" />
      <Chair position={[-0.4, 0, -1.2]} color="#3E2A1E" seatColor={theme.primary} />
      {/* 방해 금지 표지 */}
      <WallBoard position={[LEFT, 1.8, -1.2]} rotationY={FACE_X} size={[0.7, 0.35]} frame="#3E2A1E" surface={theme.primary}>
        <Block size={[0.5, 0.06, 0.01]} position={[0, 0, 0]} color="#FFFFFF" />
      </WallBoard>
      {/* 명상 쿠션 */}
      <Interactive act="meditate" sit place={fixedSpot(-1.8, 1.2, [0.5, 1], 0.28)}>
        <Cyl radius={0.35} height={0.18} position={[-1.8, 0.09, 1.2]} color={theme.secondary} />
        <Cyl radius={0.25} height={0.1} position={[-1.8, 0.23, 1.2]} color={theme.accent} />
      </Interactive>
      <FloorLamp position={[-2.3, 0, -0.1]} shade={theme.lighting} />
      <Plant position={[0.6, 0, 2.2]} scale={1.1} potColor="#5B3A2E" />
      <Cabinet position={[-2.35, 0, 2.2]} size={[0.6, 0.6, 0.8]} color="#6B4630" />
    </>
  )
}

/* ---------------- Maker Lab ---------------- */
function Maker({ theme }: P) {
  const binColors = ['#FF6B6B', '#FFD43B', '#4DABF7', '#69DB7C']
  return (
    <>
      {/* 작업대 2개 (가운데는 문) */}
      <Table position={[-1.7, 0, -2.2]} size={[1.9, 0.75]} height={0.85} color="#CED4DA" legColor="#495057" />
      <Table position={[1.7, 0, -2.2]} size={[1.9, 0.75]} height={0.85} color="#CED4DA" legColor="#495057" />
      {/* 타공판 + 공구 */}
      {[-1.7, 1.7].map((x) => (
        <WallBoard key={x} position={[x, 1.75, BACK]} size={[1.8, 0.9]} frame="#868E96" surface="#E9C99B">
          {[-0.6, -0.3, 0, 0.3, 0.6].map((tx, i) => (
            <Block key={tx} size={[0.06, 0.3 + (i % 2) * 0.15, 0.03]} position={[tx, 0.05, 0.01]} color={['#495057', theme.primary, '#495057', '#1971C2', '#495057'][i]} />
          ))}
        </WallBoard>
      ))}
      {/* 3D 프린터 */}
      <group position={[-2.1, 0.88, -2.2]}>
        <Block size={[0.6, 0.06, 0.55]} position={[0, 0.03, 0]} color="#343A40" />
        {[-0.27, 0.27].map((x) => (
          <Block key={x} size={[0.05, 0.6, 0.05]} position={[x, 0.33, -0.2]} color="#343A40" />
        ))}
        <Block size={[0.6, 0.05, 0.08]} position={[0, 0.6, -0.2]} color="#343A40" />
        <Block size={[0.4, 0.02, 0.4]} position={[0, 0.08, 0]} color={theme.glow} emissive={theme.glow} emissiveIntensity={0.6} />
        <Block size={[0.15, 0.2, 0.15]} position={[0, 0.19, 0]} color={theme.primary} />
      </group>
      {/* 납땜 스테이션 · 부품 */}
      <Block size={[0.3, 0.12, 0.2]} position={[1.3, 0.94, -2.2]} color="#E03131" />
      <Block size={[0.5, 0.02, 0.35]} position={[1.9, 0.89, -2.15]} color="#2B8A3E" />
      {[0, 1, 2].map((k) => (
        <Block key={k} size={[0.06, 0.03, 0.04]} position={[1.75 + k * 0.12, 0.92, -2.15]} color="#212529" />
      ))}
      {/* 부품 서랍장 (왼쪽 벽) */}
      <group position={[-2.4, 0, 0.4]}>
        <Block size={[0.5, 1.5, 1.4]} position={[0, 0.75, 0]} color="#ADB5BD" />
        {Array.from({ length: 8 }, (_, k) => (
          <Block key={k} size={[0.02, 0.25, 0.55]} position={[0.26, 0.3 + Math.floor(k / 2) * 0.33, k % 2 ? 0.3 : -0.3]} color={binColors[k % 4]} />
        ))}
      </group>
      {/* 로봇 프로토타입 */}
      <Table position={[0.6, 0, 0.8]} size={[1.4, 0.9]} color={theme.furniture} legColor="#495057" />
      <group position={[0.6, 0.78, 0.8]}>
        <Block size={[0.4, 0.3, 0.3]} position={[0, 0.25, 0]} color={theme.primary} />
        <Block size={[0.28, 0.22, 0.24]} position={[0, 0.52, 0]} color="#DEE2E6" />
        <Block size={[0.06, 0.06, 0.02]} position={[-0.06, 0.54, 0.13]} color={theme.glow} emissive={theme.glow} emissiveIntensity={1.2} />
        <Block size={[0.06, 0.06, 0.02]} position={[0.06, 0.54, 0.13]} color={theme.glow} emissive={theme.glow} emissiveIntensity={1.2} />
        {[-0.15, 0.15].map((x) => (
          <Cyl key={x} radius={0.07} height={0.06} position={[x, 0.07, 0.17]} rotation={[Math.PI / 2, 0, 0]} color="#212529" />
        ))}
      </group>
      <Cyl radius={0.2} height={0.6} position={[0.0, 0.3, 1.6]} color="#495057" />
      {/* 박스 더미 */}
      {[
        [-2.1, 0.25, 2.1, 0.6],
        [-1.5, 0.2, 2.25, 0.5],
        [-2.0, 0.72, 2.1, 0.45],
      ].map(([x, y, z, s], i) => (
        <Block key={i} size={[s, s * 0.8, s]} position={[x, y, z]} color="#D9B27C" />
      ))}
      <Plant position={[2.3, 0, 2.3]} potColor="#868E96" />
    </>
  )
}

/* ---------------- Presentation Room ---------------- */
function Presentation({ theme }: P) {
  return (
    <>
      {/* 무대 + 스크린 + 연단 */}
      <Block size={[2.8, 0.16, 1.3]} position={[1.2, 0.08, -2.05]} color="#D9CFC1" />
      <WallBoard position={[1.2, 1.75, BACK]} size={[2.3, 1.3]} frame="#343A40" surface="#FFFFFF">
        <Block size={[1.0, 0.1, 0.01]} position={[-0.4, 0.4, 0]} color={theme.primary} />
        <Block size={[0.8, 0.5, 0.01]} position={[0.45, -0.1, 0]} color={theme.secondary} />
        {[0, 1, 2].map((i) => (
          <Block key={i} size={[0.7, 0.05, 0.01]} position={[-0.5, 0.15 - i * 0.15, 0]} color="#ADB5BD" />
        ))}
      </WallBoard>
      <group position={[2.1, 0.16, -1.7]}>
        {/* 연단 뒤(무대 위)에 서서 청중을 보고 발표 */}
        <Interactive act="present" place={fixedSpot(-0.05, -0.45, [-0.3, 1], 0.16)}>
          <Block size={[0.5, 1.0, 0.4]} position={[0, 0.5, 0]} color="#8A6E52" />
          <Block size={[0.6, 0.05, 0.45]} position={[0, 1.02, 0]} rotation={[0.25, 0, 0]} color="#A88B6C" />
          <Cyl radius={0.02} height={0.3} position={[-0.1, 1.2, 0.05]} color="#212529" />
        </Interactive>
      </group>
      {/* 청중석 */}
      {[0.3, 1.3].map((z) =>
        [-0.6, 0.4, 1.4, 2.3].map((x) => <Chair key={`${x}${z}`} position={[x, 0, z]} color="#495057" seatColor={theme.primary} />),
      )}
      {/* 연습 녹화용 카메라 삼각대 */}
      <group position={[-2.1, 0, 1.9]} rotation={[0, -0.7, 0]}>
        {[0, 2.1, 4.2].map((a) => (
          <Block key={a} size={[0.03, 1.2, 0.03]} position={[Math.cos(a) * 0.15, 0.6, Math.sin(a) * 0.15]} color="#212529" />
        ))}
        <Block size={[0.3, 0.2, 0.25]} position={[0, 1.3, 0]} color="#212529" />
        <Cyl radius={0.06} height={0.12} position={[0, 1.3, -0.17]} rotation={[Math.PI / 2, 0, 0]} color="#495057" />
      </group>
      <PendantLamp position={[1.2, 2.4, -1.4]} drop={0.35} color={theme.lighting} shape="dome" />
      <Plant position={[-2.3, 0, -0.6]} potColor="#FFFFFF" />
      <Plant position={[2.4, 0, 2.3]} scale={0.8} potColor="#FFFFFF" />
    </>
  )
}

/* ---------------- Finance Room ---------------- */
function Finance({ theme }: P) {
  const ticker = Array.from({ length: 14 }, (_, i) => (i * 7) % 3 === 0)
  return (
    <>
      <Rug position={[0.3, 0, 0.2]} size={[3.4, 2.4]} color="#2C3A57" />
      {/* 티커 LED */}
      {ticker.map((up, i) => (
        <Block key={i} size={[0.28, 0.06, 0.02]} position={[-2.3 + i * 0.36, 2.6, BACK + 0.02]} color={up ? '#51CF66' : '#FF6B6B'} emissive={up ? '#51CF66' : '#FF6B6B'} emissiveIntensity={1.4} />
      ))}
      {/* 트레이딩 데스크: 2×2 모니터 */}
      <Table position={[0.3, 0, -2.05]} size={[2.4, 0.8]} color={theme.furniture} legColor="#121C33" />
      {[-0.35, 0.35].flatMap((x) =>
        [0, 1].map((r) => <Monitor key={`${x}${r}`} position={[0.3 + x, 0.78 + r * 0.42, -2.25]} screen="#0B1324" glow={r ? '#51CF66' : '#FF8787'} />),
      )}
      <Monitor position={[1.35, 0.78, -2.1]} rotation={-0.4} screen="#0B1324" glow={theme.accent} />
      <Chair position={[0.3, 0, -1.25]} color="#121C33" seatColor={theme.accent} />
      {/* 차트 보드 (왼쪽 벽) */}
      <WallBoard position={[LEFT, 1.75, -0.6]} rotationY={FACE_X} size={[1.8, 1.0]} frame={theme.accent} surface="#0B1324">
        {[0.1, -0.1, 0.05, 0.25, 0.15, 0.35, 0.3].map((y, i, arr) =>
          i === 0 ? null : (
            <Block
              key={i}
              size={[0.26, 0.03, 0.01]}
              position={[-0.75 + (i - 0.5) * 0.25, (y + arr[i - 1]) / 2, 0]}
              rotation={[0, 0, Math.atan2(y - arr[i - 1], 0.25)]}
              color="#51CF66"
              emissive="#51CF66"
              emissiveIntensity={1}
            />
          ),
        )}
      </WallBoard>
      {/* 금고 + 금화 */}
      <group position={[2.2, 0, -0.6]}>
        <Block size={[0.7, 0.8, 0.6]} position={[0, 0.4, 0]} color="#343A40" />
        <Cyl radius={0.1} height={0.04} position={[-0.36, 0.45, 0]} rotation={[0, 0, Math.PI / 2]} color={theme.accent} />
      </group>
      {[0, 1, 2].map((k) => (
        <Cyl key={k} radius={0.09} height={0.04 + k * 0.04} position={[2.0 + k * 0.2, 0.82 + (0.04 + k * 0.04) / 2, -0.6]} color={theme.accent} />
      ))}
      <Armchair position={[0.9, 0, 1.4]} rotation={Math.PI} color="#2C3A57" cushion="#CED6E2" />
      <Plant position={[2.3, 0, 2.3]} potColor="#2C3A57" />
    </>
  )
}

/* ---------------- Reflection Room ---------------- */
function Reflection({ theme }: P) {
  return (
    <>
      <Rug position={[0.5, 0, 0.3]} size={[2.8, 2.8]} color="#F2DCC0" round />
      {/* 저널 책상 */}
      <Table position={[-1.2, 0, -2.15]} size={[1.8, 0.7]} color={theme.furniture} legColor="#5A3A22" />
      <Block size={[0.5, 0.02, 0.35]} position={[-1.2, 0.79, -2.05]} color="#FFFDF5" />
      <Block size={[0.02, 0.025, 0.35]} position={[-1.2, 0.8, -2.05]} color="#B5651D" />
      <Cyl radius={0.05} height={0.12} position={[-0.55, 0.84, -2.25]} color="#FFF4E0" emissive="#FFB347" emissiveIntensity={0.8} />
      <Mug position={[-1.8, 0.83, -2.2]} color={theme.secondary} />
      <Chair position={[-1.2, 0, -1.4]} color={theme.furniture} seatColor={theme.secondary} />
      {/* 액자 · 창 · 줄조명 */}
      <WallBoard position={[-1.2, 1.8, BACK]} size={[0.6, 0.5]} frame={theme.furniture} surface={theme.secondary}>
        <Ball radius={0.1} scale={[1, 1, 0.2]} color={theme.accent} />
      </WallBoard>
      <WallWindow position={[1.4, 1.75, BACK]} size={[1.4, 1.1]} frame={theme.furniture} />
      {Array.from({ length: 12 }, (_, i) => (
        <Ball key={i} radius={0.04} position={[-2.5 + i * 0.45, 2.55 - Math.sin((i / 11) * Math.PI) * 0.15, BACK + 0.05]} color="#FFE8A3" />
      ))}
      {/* 안락의자 + 사이드 테이블 */}
      <Armchair position={[1.3, 0, -0.6]} rotation={-Math.PI * 0.75} color={theme.primary} cushion={theme.secondary} />
      <Cyl radius={0.25} height={0.5} position={[2.15, 0.25, -1.4]} color={theme.furniture} />
      <FloorLamp position={[2.3, 0, 0.4]} shade={theme.lighting} />
      <Bookshelf position={[-2.5, 0, -0.4]} rotation={FACE_X} theme={theme} seed={41} frame={theme.furniture} />
      <Cyl radius={0.32} height={0.15} position={[0.2, 0.075, 1.2]} color={theme.accent} />
      <Plant position={[2.3, 0, 2.3]} potColor={theme.furniture} />
    </>
  )
}

/* ---------------- Wellness Room ---------------- */
function Wellness({ theme }: P) {
  return (
    <>
      {/* 요가 매트 · 명상 쿠션 */}
      <Interactive act="stretch" place={fixedSpot(-0.9, 0.8, [0.4, 1], 0.03)}>
        <Block size={[0.7, 0.03, 1.8]} position={[-0.9, 0.015, 0.8]} color="#B197FC" />
      </Interactive>
      <Interactive act="meditate" sit place={fixedSpot(0.2, 1.6, [0.5, 1], 0.22)}>
        <Cyl radius={0.3} height={0.15} position={[0.2, 0.075, 1.6]} color={theme.secondary} />
      </Interactive>
      {/* 덤벨 */}
      {[0, 0.3].map((z) => (
        <group key={z} position={[0.3, 0.08, 0.4 + z]}>
          <Block size={[0.3, 0.04, 0.04]} color="#495057" />
          <Block size={[0.06, 0.14, 0.14]} position={[-0.15, 0, 0]} color={theme.primary} />
          <Block size={[0.06, 0.14, 0.14]} position={[0.15, 0, 0]} color={theme.primary} />
        </group>
      ))}
      {/* 러닝머신 */}
      <group position={[1.6, 0, -1.6]} rotation={[0, -0.3, 0]}>
        <Interactive act="run" place={fixedSpot(0, 0.15, [0, -1], 0.2)}>
        <Block size={[0.8, 0.18, 1.7]} position={[0, 0.09, 0]} color="#343A40" />
        <Block size={[0.65, 0.02, 1.5]} position={[0, 0.19, 0.05]} color="#495057" />
        {[-0.38, 0.38].map((x) => (
          <Block key={x} size={[0.05, 1.1, 0.05]} position={[x, 0.6, -0.75]} color="#ADB5BD" />
        ))}
        <Block size={[0.8, 0.25, 0.1]} position={[0, 1.15, -0.75]} color="#343A40" />
        <Block size={[0.35, 0.15, 0.02]} position={[0, 1.18, -0.69]} color={theme.glow} emissive={theme.glow} emissiveIntensity={0.9} />
        </Interactive>
      </group>
      {/* 휴식 침대 (왼쪽 벽) */}
      <group position={[-2.1, 0, -1.4]}>
        {/* 발끝이 침대 끝, 머리가 베개 쪽으로 눕기 */}
        <Interactive act="lie" sit place={fixedSpot(0, 0.62, [0, 1], 0.47)}>
          <Block size={[1.1, 0.35, 2.0]} position={[0, 0.175, 0]} color="#E9ECEF" />
          <Block size={[1.0, 0.12, 1.9]} position={[0, 0.41, 0]} color="#FFFFFF" />
          <Block size={[0.9, 0.12, 0.35]} position={[0, 0.52, -0.75]} color={theme.secondary} />
          <Block size={[1.02, 0.1, 1.1]} position={[0, 0.5, 0.35]} color={theme.accent} />
        </Interactive>
      </group>
      <Clock position={[-1.5, 2.3, BACK]} color={theme.primary} />
      <WallWindow position={[LEFT, 1.75, 1.2]} rotationY={FACE_X} size={[1.3, 1.1]} frame="#FFFFFF" />
      {/* 물병 */}
      {[0, 0.15].map((x) => (
        <Cyl key={x} radius={0.05} height={0.25} position={[0.9 + x, 0.125, 0.3]} color="#A5D8FF" />
      ))}
      <Plant position={[2.3, 0, 2.3]} scale={1.3} potColor="#FFFFFF" />
      <Plant position={[-2.3, 0, 2.3]} potColor={theme.secondary} />
      <Plant position={[1.0, 0, -2.3]} scale={0.8} potColor="#FFFFFF" />
      <PendantLamp position={[0, 2.4, 0.5]} drop={0.35} color={globalPalette.warmWhite} shape="dome" />
    </>
  )
}

/* ---------------- Writing Studio ---------------- */
function Writing({ theme }: P) {
  return (
    <>
      <Rug position={[-0.2, 0, 0.4]} size={[2.8, 2.2]} color="#F3E6D3" />
      {/* 조용한 글쓰기 책상 + 위 선반 */}
      <Table position={[-0.6, 0, -2.1]} size={[1.9, 0.75]} color={theme.furniture} legColor={theme.accent} />
      <Block size={[0.4, 0.02, 0.28]} position={[-0.8, 0.79, -2.0]} color="#D6C6B0" />
      <Block size={[0.4, 0.27, 0.02]} position={[-0.8, 0.93, -2.14]} rotation={[-0.25, 0, 0]} color="#FFFFFF" emissive={theme.glow} emissiveIntensity={0.4} />
      <Block size={[0.32, 0.01, 0.42]} position={[-0.1, 0.785, -1.95]} rotation={[0, -0.15, 0]} color="#FFFFFF" />
      {[0, 1, 2].map((k) => (
        <Block key={k} size={[0.25, 0.01, 0.02]} position={[-0.1, 0.795, -2.08 + k * 0.08]} rotation={[0, -0.15, 0]} color="#B8A890" />
      ))}
      <Cyl radius={0.05} height={0.14} position={[0.2, 0.85, -2.25]} color={theme.accent} />
      <Block size={[0.01, 0.16, 0.01]} position={[0.19, 0.98, -2.25]} rotation={[0, 0, 0.2]} color="#3A2E2E" />
      <Chair position={[-0.6, 0, -1.3]} color={theme.accent} seatColor={theme.secondary} />
      <Block size={[1.6, 0.05, 0.28]} position={[-0.6, 1.75, -2.6]} color={theme.furniture} />
      {[0, 1, 2, 3, 4].map((k) => (
        <Block key={k} size={[0.09, 0.3, 0.2]} position={[-1.2 + k * 0.11, 1.93, -2.6]} color={['#D9A5A0', '#C8A27C', '#A3B6C8', '#E6C98B', '#B5A1C9'][k]} />
      ))}
      <Plant position={[-0.2, 1.78, -2.6]} scale={0.3} potColor="#FFFFFF" />
      {/* 메모 보드 (왼쪽 벽) */}
      <WallBoard position={[LEFT, 1.65, -0.6]} rotationY={FACE_X} size={[1.5, 1.0]} frame={theme.accent} surface="#F7EBDD">
        {['#FFE066', '#FFC9DE', '#D0EBFF', '#FFFFFF', '#B2F2BB'].map((c, i) => (
          <Block key={c} size={[0.32, 0.32, 0.01]} position={[-0.5 + (i % 3) * 0.5, 0.2 - Math.floor(i / 3) * 0.42, 0]} rotation={[0, 0, (i - 2) * 0.06]} color={c} />
        ))}
      </WallBoard>
      <Bookshelf position={[-2.5, 0, 1.0]} rotation={FACE_X} theme={theme} seed={51} frame={theme.furniture} />
      {/* 매달린 화분 */}
      {[0.9, 1.6].map((x, i) => (
        <group key={x} position={[x, 2.1 - i * 0.25, -1.5]}>
          <Block size={[0.01, 0.6, 0.01]} position={[0, 0.45, 0]} color="#8A7560" />
          <Cyl radius={0.14} radiusBottom={0.1} height={0.15} color="#E8B7A4" />
          <Ball radius={0.18} position={[0, 0.12, 0]} color="#8FAE88" />
        </group>
      ))}
      <Armchair position={[1.2, 0, 0.9]} rotation={-Math.PI * 0.75} color={theme.secondary} cushion="#FFFFFF" />
      <FloorLamp position={[2.2, 0, 0.0]} shade={theme.lighting} />
      <Plant position={[-2.3, 0, 2.3]} potColor={theme.secondary} />
    </>
  )
}

/* ---------------- Strategy Room ---------------- */
function Strategy({ theme }: P) {
  return (
    <>
      <Rug position={[0.5, 0, 0.6]} size={[3.4, 2.6]} color={softTone(theme.primary, 0.55)} />
      {/* 전략 다이어그램 보드 */}
      <WallBoard position={[0.4, 1.8, BACK]} size={[2.6, 1.3]} frame={theme.accent} surface="#FBFAF2">
        {[
          [-0.9, 0.35],
          [-0.9, -0.2],
          [0, 0.1],
          [0.85, 0.4],
          [0.85, -0.25],
        ].map(([x, y], i) => (
          <Block key={i} size={[0.42, 0.22, 0.01]} position={[x, y, 0]} color={i === 2 ? theme.accent : softTone(theme.primary, 0.5)} />
        ))}
        {[
          [-0.45, 0.22, -0.3],
          [-0.45, -0.05, 0.3],
          [0.42, 0.25, 0.3],
          [0.42, -0.07, -0.35],
        ].map(([x, y, r], i) => (
          <Block key={i} size={[0.5, 0.02, 0.01]} position={[x, y, 0.005]} rotation={[0, 0, r]} color={theme.primary} />
        ))}
      </WallBoard>
      {/* 지도가 놓인 회의 테이블 */}
      <Block size={[2.4, 0.08, 1.3]} position={[0.5, 0.76, 0.5]} color={theme.furniture} />
      {[-0.5, 1.5].map((x) => (
        <Block key={x} size={[0.12, 0.72, 1.0]} position={[x, 0.36, 0.5]} color="#5C4528" />
      ))}
      <Block size={[1.4, 0.01, 0.8]} position={[0.5, 0.805, 0.5]} color="#D8E2C0" />
      {[
        [0.2, 0.3, 0.3],
        [0.7, 0.6, 0.25],
        [0.9, 0.35, 0.2],
      ].map(([x, z, r], i) => (
        <Ball key={i} radius={r * 0.4} position={[x, 0.82, z]} scale={[1.6, 0.25, 1]} color="#9DB67A" />
      ))}
      {[0.0, 0.9].map((x) => (
        <Cyl key={x} radius={0.04} height={0.12} position={[x, 0.87, 0.7]} color={theme.accent} />
      ))}
      {[-0.1, 1.1].map((x) => (
        <group key={x}>
          <Chair position={[x, 0, 1.5]} color="#5C4528" seatColor={theme.primary} />
          <Chair position={[x, 0, -0.5]} rotation={Math.PI} color="#5C4528" seatColor={theme.primary} />
        </group>
      ))}
      {/* 신문 더미 · 뉴스 거치대 */}
      <group position={[2.2, 0, -1.6]}>
        <Block size={[0.6, 0.7, 0.4]} position={[0, 0.35, 0]} color="#5C4528" />
        {[0, 1, 2, 3, 4, 5].map((k) => (
          <Block key={k} size={[0.5, 0.025, 0.34]} position={[0, 0.72 + k * 0.03, 0]} rotation={[0, (k % 3) * 0.08, 0]} color={k % 2 ? '#F1EFE6' : '#E3E0D4'} />
        ))}
      </group>
      <Bookshelf position={[-1.9, 0, -2.5]} theme={theme} seed={61} frame="#5C4528" />
      <Clock position={[-0.9, 2.4, BACK]} color={theme.accent} />
      <Plant position={[2.3, 0, 2.3]} potColor={theme.accent} />
      <PendantLamp position={[0.5, 2.3, 0.5]} drop={0.5} color={theme.glow} shape="dome" />
    </>
  )
}

/* ---------------- QT Room ---------------- */
function QT({ theme }: P) {
  return (
    <>
      <Rug position={[-0.6, 0, -0.4]} size={[2.6, 2.2]} color="#EFE6D4" />
      {/* 나무 십자가 + 뒤에서 비치는 빛 */}
      <Block size={[1.3, 1.9, 0.02]} position={[-1.5, 1.6, BACK + 0.005]} color={theme.glow} emissive={theme.glow} emissiveIntensity={0.55} />
      <Block size={[0.14, 1.5, 0.1]} position={[-1.5, 1.6, BACK + 0.06]} color="#7A5533" />
      <Block size={[0.8, 0.14, 0.1]} position={[-1.5, 1.95, BACK + 0.06]} color="#7A5533" />
      <pointLight position={[-1.5, 1.8, -2.2]} color={theme.lighting} intensity={2.5} distance={3} decay={2} />
      {/* 독서대 위 펼쳐진 성경 */}
      <group position={[-1.5, 0, -1.55]}>
        <Interactive act="look" place={fixedSpot(0, 0.5, [0, -1])}>
        <Block size={[0.12, 0.9, 0.12]} position={[0, 0.45, 0]} color={theme.furniture} />
        <Block size={[0.5, 0.05, 0.5]} position={[0, 0.025, 0]} color={theme.furniture} />
        <group position={[0, 1.0, 0]} rotation={[0.45, 0, 0]}>
          <Block size={[0.66, 0.04, 0.46]} color={theme.furniture} />
          <Block size={[0.62, 0.05, 0.42]} position={[0, 0.03, 0]} color="#5A1E1E" />
          <Block size={[0.28, 0.03, 0.4]} position={[-0.15, 0.065, 0]} rotation={[0, 0, 0.08]} color="#FFFDF4" />
          <Block size={[0.28, 0.03, 0.4]} position={[0.15, 0.065, 0]} rotation={[0, 0, -0.08]} color="#FFFDF4" />
          <Block size={[0.01, 0.005, 0.38]} position={[0.02, 0.085, 0]} color={theme.accent} />
        </group>
        </Interactive>
      </group>
      {/* 기도 의자 — 무릎 꿇고 십자가 쪽으로 기도 */}
      <Interactive act="pray" sit place={fixedSpot(-1.5, -0.62, [0, -1], 0.3)}>
        <Block size={[1.0, 0.22, 0.35]} position={[-1.5, 0.11, -0.6]} color={theme.furniture} />
        <Block size={[0.9, 0.06, 0.3]} position={[-1.5, 0.25, -0.6]} color="#C9A9A0" />
      </Interactive>
      {/* 촛대 */}
      {[-2.2, -0.8].map((x) => (
        <group key={x} position={[x, 0, -2.35]}>
          <Cyl radius={0.12} height={0.04} position={[0, 0.02, 0]} color={theme.accent} />
          <Cyl radius={0.03} height={0.9} position={[0, 0.47, 0]} color={theme.accent} />
          <Cyl radius={0.05} height={0.16} position={[0, 1.0, 0]} color="#FFFDF4" />
          <Ball radius={0.035} position={[0, 1.12, 0]} scale={[1, 1.6, 1]} color="#FFD27A" />
        </group>
      ))}
      {/* 묵상 테이블 + 성경 · 노트 */}
      <Table position={[1.3, 0, 0.6]} size={[1.4, 0.8]} color={theme.furniture} legColor="#6E4E30" />
      <Block size={[0.3, 0.07, 0.4]} position={[1.0, 0.81, 0.6]} color="#2B2B2B" />
      <Block size={[0.24, 0.01, 0.3]} position={[1.0, 0.85, 0.6]} color={theme.accent} />
      <Block size={[0.36, 0.01, 0.26]} position={[1.55, 0.785, 0.65]} rotation={[0, 0.2, 0]} color="#FFFFFF" />
      <Mug position={[1.85, 0.83, 0.4]} color={theme.secondary} />
      <Chair position={[1.3, 0, 1.3]} color={theme.furniture} seatColor={theme.secondary} />
      <WallWindow position={[LEFT, 1.75, -0.3]} rotationY={FACE_X} size={[1.2, 1.2]} frame="#FFFFFF" />
      <Bookshelf position={[-2.5, 0, 1.2]} rotation={FACE_X} theme={theme} seed={71} frame={theme.furniture} />
      <Plant position={[2.3, 0, -2.2]} potColor="#FFFFFF" />
      <Plant position={[2.3, 0, 2.3]} scale={0.8} potColor={theme.secondary} />
    </>
  )
}

/* ---------------- Library (책) ---------------- */
function Library({ theme }: P) {
  return (
    <>
      <Rug position={[0.2, 0, 0.7]} size={[3.2, 2.4]} color="#8A4B3A" />
      <Rug position={[0.2, 0.02, 0.7]} size={[2.8, 2.0]} color={theme.secondary} />
      {[-2.0, -0.65, 0.7, 2.0].map((x, i) => (
        <Bookshelf key={x} position={[x, 0, -2.5]} theme={theme} seed={80 + i} frame={theme.furniture} />
      ))}
      <Bookshelf position={[-2.5, 0, -1.0]} rotation={FACE_X} theme={theme} seed={85} frame={theme.furniture} />
      <Bookshelf position={[-2.5, 0, 0.35]} rotation={FACE_X} theme={theme} seed={86} frame={theme.furniture} />
      {/* 사다리 */}
      <group position={[-0.65, 0, -2.15]} rotation={[-0.22, 0, 0]}>
        {[-0.2, 0.2].map((x) => (
          <Block key={x} size={[0.05, 2.4, 0.05]} position={[x, 1.2, 0]} color="#A8683A" />
        ))}
        {[0.4, 0.8, 1.2, 1.6, 2.0].map((y) => (
          <Block key={y} size={[0.4, 0.04, 0.04]} position={[0, y, 0]} color="#A8683A" />
        ))}
      </group>
      {/* 독서 의자 두 개 + 사이드 테이블 */}
      <Armchair position={[-0.5, 0, 1.0]} rotation={Math.PI * 0.85} color={theme.primary} cushion={theme.secondary} />
      <Armchair position={[1.0, 0, 1.0]} rotation={-Math.PI * 0.85} color={theme.accent} cushion={theme.secondary} />
      <Cyl radius={0.28} height={0.55} position={[0.25, 0.275, 1.6]} color={theme.furniture} />
      <Block size={[0.24, 0.05, 0.18]} position={[0.2, 0.58, 1.55]} color={theme.primary} />
      <Block size={[0.22, 0.05, 0.16]} position={[0.22, 0.63, 1.57]} color={theme.accent} />
      <Mug position={[0.4, 0.6, 1.7]} color="#FFFFFF" />
      <FloorLamp position={[-1.4, 0, 1.9]} shade={theme.lighting} />
      {/* 책 더미 */}
      {[0, 1, 2, 3].map((k) => (
        <Block key={k} size={[0.34 - k * 0.02, 0.07, 0.24]} position={[1.6, 0.035 + k * 0.07, -0.2]} rotation={[0, k * 0.25, 0]} color={[theme.primary, theme.accent, '#3B5BDB', '#E8C468'][k]} />
      ))}
      <Plant position={[2.3, 0, 2.3]} potColor={theme.secondary} />
      <PendantLamp position={[0.25, 2.3, 1.0]} drop={0.5} color={theme.glow} shape="dome" />
    </>
  )
}

const MAP: Partial<Record<RoomId, (p: P) => React.JSX.Element>> = {
  dataLab: DataLab,
  research: Research,
  career: Career,
  planning: Planning,
  focus: Focus,
  visit: Visit,
  accomplish: Accomplish,
  maker: Maker,
  presentation: Presentation,
  finance: Finance,
  reflection: Reflection,
  wellness: Wellness,
  writing: Writing,
  strategy: Strategy,
  qt: QT,
  library: Library,
}

/** Visit Room — 친구들의 오피스로 통하는 문(포털) 세 개 + 누가 접속했는지 보는 보드 */
function Visit({ theme }: P) {
  const doors: [number, string][] = [
    [-2.0, '#F2A98B'],
    [-0.8, '#9C8ADE'],
    [0.4, '#7FB6D9'],
  ]
  return (
    <>
      <Rug position={[0, 0, 0.3]} size={[3.6, 3]} color={theme.secondary} round />
      {doors.map(([x, c]) => (
        <group key={x}>
          {/* 아치 문틀 */}
          <Block size={[1.0, 1.9, 0.1]} position={[x, 0.95, BACK + 0.08]} color={softTone(c, 0.55, '#FFFFFF')} />
          <Block size={[0.8, 1.7, 0.06]} position={[x, 0.85, BACK + 0.14]} color={c} emissive={c} emissiveIntensity={0.35} />
          <Cyl radius={0.5} height={0.1} position={[x, 1.9, BACK + 0.08]} rotation={[Math.PI / 2, 0, 0]} color={softTone(c, 0.55, '#FFFFFF')} />
          <Cyl radius={0.4} height={0.06} position={[x, 1.7, BACK + 0.14]} rotation={[Math.PI / 2, 0, 0]} color={c} emissive={c} emissiveIntensity={0.35} />
          <Ball radius={0.05} position={[x + 0.28, 0.9, BACK + 0.2]} color="#E9C46A" />
        </group>
      ))}
      {/* 접속자 보드 */}
      <WallBoard position={[LEFT, 1.7, -0.6]} rotationY={FACE_X} size={[1.4, 0.9]} frame={theme.accent} surface="#FFFDF8">
        {[0, 1, 2].map((i) => (
          <group key={i}>
            <Ball radius={0.06} position={[-0.45, 0.22 - i * 0.22, 0.01]} color={['#69DB7C', '#69DB7C', '#CED4DA'][i]} />
            <Block size={[0.6, 0.06, 0.01]} position={[0.05, 0.22 - i * 0.22, 0]} color="#E9DFD4" />
          </group>
        ))}
      </WallBoard>
      <Table position={[0.2, 0, 1.0]} size={[1.0, 0.7]} color={theme.furniture} legColor={theme.base} />
      <Ball radius={0.16} position={[0.2, 0.95, 1.0]} color="#9AD0F5" />
      <Armchair position={[-1.2, 0, 1.3]} rotation={0.6} color={theme.primary} cushion={theme.secondary} />
      <Plant position={[2.2, 0, -2.2]} scale={1.1} potColor={theme.base} />
      <FloorLamp position={[-2.3, 0, 2.2]} shade={theme.lighting} />
    </>
  )
}

/** Accomplish Room — 트로피 장식장 · 상장 액자 · 시상대 */
function Accomplish({ theme }: P) {
  const gold = theme.primary
  return (
    <>
      <Rug position={[0, 0, 0.2]} size={[3.4, 2.8]} color="#2F3A57" />
      <Rug position={[0, 0, 0.2]} size={[3.0, 2.4]} color={theme.secondary} />
      {/* 트로피 장식장 */}
      <Block size={[2.6, 2.1, 0.45]} position={[-0.4, 1.05, -2.48]} color={theme.furniture} />
      {[0.55, 1.15, 1.75].map((y) => (
        <Block key={y} size={[2.4, 0.04, 0.38]} position={[-0.4, y, -2.43]} color="#FBF6EA" />
      ))}
      {[-1.3, -0.7, -0.1, 0.5].map((x, i) => (
        <group key={x}>
          <Cyl radius={0.07} radiusBottom={0.04} height={0.18} position={[x, 0.68 + (i % 2) * 0.6, -2.4]} color={gold} />
          <Cyl radius={0.05} height={0.04} position={[x, 0.59 + (i % 2) * 0.6, -2.4]} color="#3E3A36" />
          <Ball radius={0.06} position={[x + 0.25, 1.24 - (i % 2) * 0.6, -2.4]} color={['#D9A93F', '#C0C4CC', '#C98B5B', '#D9A93F'][i]} />
        </group>
      ))}
      <Cyl radius={0.1} radiusBottom={0.05} height={0.28} position={[-0.4, 1.95, -2.4]} color={gold} />
      {/* 상장 액자 (왼쪽 벽) */}
      {[-1.3, -0.2, 0.9].map((z) => (
        <WallBoard key={z} position={[LEFT, 1.75, z]} rotationY={FACE_X} size={[0.75, 0.55]} frame={gold} surface="#FFFDF6">
          <Block size={[0.45, 0.04, 0.01]} position={[0, 0.1, 0]} color="#2F3A57" />
          <Ball radius={0.06} position={[0.18, -0.1, 0.01]} color="#D64550" />
        </WallBoard>
      ))}
      {/* 시상대 */}
      <Block size={[0.6, 0.45, 0.6]} position={[0.9, 0.225, 0.9]} color="#FBF6EA" />
      <Block size={[0.6, 0.3, 0.6]} position={[0.3, 0.15, 0.9]} color="#E9E2D3" />
      <Block size={[0.6, 0.2, 0.6]} position={[1.5, 0.1, 0.9]} color="#E9E2D3" />
      <Cyl radius={0.12} radiusBottom={0.06} height={0.3} position={[0.9, 0.6, 0.9]} color={gold} />
      <Armchair position={[-1.6, 0, 1.2]} rotation={0.7} color={theme.furniture} cushion={theme.secondary} />
      <Plant position={[2.2, 0, -2.2]} scale={1.1} potColor={theme.base} />
      <FloorLamp position={[2.2, 0, 2.2]} shade={theme.lighting} />
    </>
  )
}

export default function ExtraFurniture({ id, theme }: { id: RoomId; theme: RoomTheme }) {
  const Comp = MAP[id]
  return Comp ? <Comp theme={theme} /> : null
}
