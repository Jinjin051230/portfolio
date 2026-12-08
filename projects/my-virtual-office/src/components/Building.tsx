import { PLATE_THICKNESS, stairLayouts } from '../scenes/RoomLayout'
import type { StairDirection, StairLayout } from '../scenes/RoomLayout'
import { Block } from './Primitives'

const STEP_RISE = 0.3
const DIRS: Record<StairDirection, [number, number]> = {
  'x+': [1, 0],
  'x-': [-1, 0],
  'z+': [0, 1],
  'z-': [0, -1],
}

/** 플레이트 사이를 잇는 흰색 계단 (아래 플레이트까지 꽉 찬 블록) */
function Stair({ stair }: { stair: StairLayout }) {
  const rise = stair.toY - stair.fromY
  const count = Math.max(1, Math.round(rise / STEP_RISE))
  const stepRise = rise / count
  const tread = stair.length / count
  const [dx, dz] = DIRS[stair.direction]
  const alongX = dx !== 0
  const bottom = stair.fromY - PLATE_THICKNESS
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const offset = (count - 0.5 - i) * tread
        const h = stair.fromY + (i + 1) * stepRise
        const x = stair.top[0] - dx * offset
        const z = stair.top[1] - dz * offset
        const body = h - bottom
        return (
          <group key={i}>
            <Block
              size={alongX ? [tread, body, stair.width] : [stair.width, body, tread]}
              position={[x, bottom + body / 2, z]}
              color={i % 2 ? '#EDEDEA' : '#F3F3F0'}
              roughness={0.8}
            />
            <Block size={alongX ? [tread, 0.02, stair.width] : [stair.width, 0.02, tread]} position={[x, h + 0.01, z]} color="#FFFFFF" />
          </group>
        )
      })}
    </>
  )
}

export default function Building() {
  return (
    <>
      {stairLayouts.map((s) => (
        <Stair key={s.id} stair={s} />
      ))}
    </>
  )
}
