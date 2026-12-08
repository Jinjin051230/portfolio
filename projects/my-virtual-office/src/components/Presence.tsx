import { useEffect, useRef, useState } from 'react'
import type { MutableRefObject, ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { Vector3 } from 'three'
import type { Group } from 'three'
import type { Avatar } from '../features/avatar/avatarTypes'
import type { ActionPlay } from '../features/avatar/actions'
import type { PresenceState } from '../features/presence/presenceChannel'
import { START_ROOM } from '../scenes/RoomLayout'
import { meetingSeat, planPath, roomSpot } from '../scenes/navigation'
import type { WayPoint } from '../scenes/navigation'
import type { RoomId } from '../scenes/roomThemes'
import type { Spot } from '../scenes/interaction'
import { Avatar3D } from './AvatarModel'
import { GrayGhost } from './GhostModel'

/* 사무실 안의 사람들 — 모두 Lounge에서 시작해 자기가 연 방으로 계단을 따라 걸어감 */

const SPEED = 2.6

/** 목표 방이 바뀌면 경로를 다시 계산해 걸어가는 래퍼 */
function Walker({
  room,
  slot,
  seat,
  spot,
  posOut,
  children,
}: {
  room: RoomId
  slot: number
  /** Meeting Room 의자 번호 (그룹에 있을 때) */
  seat?: number | null
  /** 방 안에서 누른 자리 (있으면 의자 번호보다 우선) */
  spot?: Spot | null
  posOut?: MutableRefObject<Vector3>
  children: (moving: boolean) => ReactNode
}) {
  const ref = useRef<Group>(null)
  const bob = useRef<Group>(null)
  const st = useRef({ pos: new Vector3(...roomSpot(START_ROOM, slot)), queue: [] as WayPoint[], room: START_ROOM as RoomId, heading: Math.PI / 4 })
  const [moving, setMoving] = useState(false)

  const target = spot && spot.room === room ? spot : null
  const seated = !target && room === 'meeting' && seat !== null && seat !== undefined ? meetingSeat(seat) : null
  const restHeading = target ? target.heading : seated ? seated.heading : Math.PI / 4
  const end = target?.p ?? seated?.p
  useEffect(() => {
    const s = st.current
    const head = s.queue[0]
    const approach = target?.approach
    s.queue = head ? [head, ...planPath(head.room, room, slot, end, approach)] : planPath(s.room, room, slot, end, approach)
  }, [room, slot, end?.[0], end?.[1], end?.[2], target?.seq]) // eslint-disable-line react-hooks/exhaustive-deps

  useFrame(({ clock }, dt) => {
    const s = st.current
    const g = ref.current
    if (!g) return
    // 화면이 느린 기기(폰)에서도 걷는 속도가 같도록 (너무 큰 간격만 자름)
    let step = Math.min(dt, 0.25) * Math.max(SPEED, s.queue.length * 0.6)
    while (step > 0 && s.queue.length) {
      const target = new Vector3(...s.queue[0].p)
      const d = target.clone().sub(s.pos)
      const len = d.length()
      if (Math.hypot(d.x, d.z) > 0.02) s.heading = Math.atan2(d.x, d.z)
      if (len <= step) {
        s.pos.copy(target)
        s.room = s.queue[0].room
        s.queue.shift()
        step -= len
      } else {
        s.pos.addScaledVector(d, step / len)
        step = 0
      }
    }
    const walking = s.queue.length > 0
    if (walking !== moving) setMoving(walking)
    if (!walking) s.heading += (restHeading - s.heading) * Math.min(1, dt * 3)
    g.position.copy(s.pos)
    posOut?.current.copy(s.pos)
    let diff = s.heading - g.rotation.y
    diff = Math.atan2(Math.sin(diff), Math.cos(diff))
    g.rotation.y += diff * Math.min(1, dt * 10)
    if (bob.current) bob.current.position.y = walking ? Math.abs(Math.sin(clock.getElapsedTime() * 9)) * 0.05 : 0
  })

  return (
    <group ref={ref}>
      <group ref={bob}>{children(moving)}</group>
    </group>
  )
}

const SIT: ActionPlay = { id: 'sit', seq: -1 }
const sitting = (room: RoomId, seat?: number | null) => room === 'meeting' && seat !== null && seat !== undefined

/** 보여줄 동작: 가구에서 하는 동작(앉기 · 책 읽기) > Meeting 자동 착석 > 메뉴 동작 */
function shownAction(room: RoomId, seat: number | null | undefined, spot: Spot | null | undefined, action: ActionPlay | null | undefined): ActionPlay | null {
  const target = spot && spot.room === room ? spot : null
  if (target) return target.act ? { id: target.act, seq: target.seq } : (action ?? null)
  return sitting(room, seat) ? SIT : (action ?? null)
}

function slotOf(id: string) {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return 1 + (h % 7)
}

function Clickable({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <group
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        document.body.style.cursor = ''
      }}
    >
      {children}
    </group>
  )
}

export default function Presence({
  me,
  others,
  myPos,
  onPersonClick,
}: {
  me: { kind: 'avatar' | 'ghost'; avatar: Avatar | null; room: RoomId; action: ActionPlay | null; tone: 'pending' | 'guest'; seat: number | null; spot: Spot | null }
  others: PresenceState[]
  myPos: MutableRefObject<Vector3>
  /** null = 내 캐릭터, 아니면 다른 사람 id */
  onPersonClick: (id: string | null) => void
}) {
  return (
    <>
      <Walker room={me.room} slot={0} seat={me.seat} spot={me.spot} posOut={myPos}>
        {(moving) => (
          <Clickable onClick={() => onPersonClick(null)}>
            {me.kind === 'avatar' && me.avatar ? (
              <Avatar3D avatar={me.avatar} walking={moving} action={shownAction(me.room, me.seat, me.spot, me.action)} />
            ) : (
              <GrayGhost moving={moving} action={shownAction(me.room, me.seat, me.spot, me.action)} tone={me.tone} />
            )}
          </Clickable>
        )}
      </Walker>
      {others.map((o, i) => (
        <Walker key={o.id} room={o.room} slot={slotOf(o.id)} seat={o.seat ?? null} spot={o.spot}>
          {(moving) => (
            <Clickable onClick={() => onPersonClick(o.id)}>
              {o.kind === 'avatar' && o.avatar ? (
                <Avatar3D avatar={o.avatar} walking={moving} action={shownAction(o.room, o.seat, o.spot, o.action)} />
              ) : (
                <GrayGhost seed={i + 1} moving={moving} action={shownAction(o.room, o.seat, o.spot, o.action)} tone={o.tone ?? 'guest'} />
              )}
            </Clickable>
          )}
        </Walker>
      ))}
    </>
  )
}
