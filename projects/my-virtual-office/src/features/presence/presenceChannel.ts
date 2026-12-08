import { useEffect, useRef, useState } from 'react'
import type { Avatar } from '../avatar/avatarTypes'
import type { ActionPlay } from '../avatar/actions'
import type { RoomId } from '../../scenes/roomThemes'
import type { Spot } from '../../scenes/interaction'
import { onPresence, sendLeave, sendPresence } from '../../lib/sync'
import { supabase } from '../../lib/supabase'
import type { RealtimeChannel } from '@supabase/supabase-js'

/*
 * 실시간 접속자 위치 (Presence)
 * 지금: 같은 브라우저의 다른 탭끼리 BroadcastChannel 로 주고받음 (화면 확인용)
 * 서버 연결 후: Supabase Realtime presence 채널로 이 파일만 교체 → 다른 기기 · 다른 사람도 보임
 *   - 서버가 workspace_members.status / guest_sessions 를 확인해서 kind 를 정함 (클라이언트가 정하지 않음)
 */

export type PresenceKind = 'avatar' | 'ghost'
export interface PresenceState {
  id: string
  kind: PresenceKind
  avatar?: Avatar
  room: RoomId
  action?: ActionPlay | null
  /** 유령 색: 승인 대기(웜그레이) · 링크 게스트(그레이) */
  tone?: 'pending' | 'guest'
  /** 보여줄 이름 · 지금 있는 오피스(주인 id) · 내가 공유한 방 · 그룹 · 의자 */
  name?: string
  office?: string
  /** 이 사람의 오피스 (캐릭터만, 놀러갈 때 사용) */
  home?: string
  shared?: RoomId[]
  group?: string | null
  seat?: number | null
  /** 방 안에서 간 자리 (터치로 이동 · 의자에 앉기 등) */
  spot?: Spot | null
  t: number
}

const CHANNEL = 'mvo-presence'
const TTL = 7000

function sessionId() {
  try {
    let id = sessionStorage.getItem('mvo-session-id')
    if (!id) {
      id = Math.random().toString(36).slice(2, 10)
      sessionStorage.setItem('mvo-session-id', id)
    }
    return id
  } catch {
    return Math.random().toString(36).slice(2, 10)
  }
}

type Msg = { type: 'state'; state: PresenceState } | { type: 'leave'; id: string }

/** 내 위치를 알리고, 다른 접속자 목록을 받음 */
export type PresenceMe = Omit<PresenceState, 'id' | 't'>
export function usePresence(me: PresenceMe) {
  const id = useRef(sessionId()).current
  const [others, setOthers] = useState<Record<string, PresenceState>>({})
  const chan = useRef<BroadcastChannel | null>(null)
  const meRef = useRef(me)
  meRef.current = me
  // Supabase Realtime Presence — 어디서 접속하든 (다른 와이파이 · 핸드폰 · 밖) 서로 보임
  const [cloudOthers, setCloudOthers] = useState<Record<string, PresenceState>>({})
  const cloudChan = useRef<RealtimeChannel | null>(null)
  useEffect(() => {
    if (!supabase) return
    const ch = supabase.channel('office-presence', { config: { presence: { key: id } } })
    ch.on('presence', { event: 'sync' }, () => {
      const st = ch.presenceState<PresenceState>()
      const now = Date.now()
      const n: Record<string, PresenceState> = {}
      for (const [k, metas] of Object.entries(st)) {
        if (k === id || !metas[0]) continue
        n[k] = { ...metas[0], id: k, t: now }
      }
      setCloudOthers(n)
    }).subscribe((status) => {
      if (status === 'SUBSCRIBED') void ch.track({ ...meRef.current, id, t: Date.now() })
    })
    cloudChan.current = ch
    return () => {
      cloudChan.current = null
      void supabase!.removeChannel(ch)
    }
  }, [id])

  // 다른 계정 · 다른 브라우저 접속자 (이 컴퓨터 개발 서버 — Supabase 가 없을 때만)
  useEffect(
    () =>
      onPresence((list) => {
        if (supabase) return
        const now = Date.now()
        setOthers((o) => {
          const n = { ...o }
          for (const s of list as PresenceState[]) if (s.id !== id) n[s.id] = { ...s, t: now }
          return n
        })
      }),
    [id],
  )

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    const c = new BroadcastChannel(CHANNEL)
    chan.current = c
    c.onmessage = (e: MessageEvent<Msg>) => {
      const m = e.data
      if (m.type === 'leave') {
        setOthers((o) => {
          const n = { ...o }
          delete n[m.id]
          return n
        })
      } else if (m.state.id !== id) {
        setOthers((o) => ({ ...o, [m.state.id]: { ...m.state, t: Date.now() } }))
      }
    }
    const send = () => {
      const state = { id, ...meRef.current, t: Date.now() }
      c.postMessage({ type: 'state', state } satisfies Msg)
      if (!supabase) sendPresence(state)
    }
    send()
    const beat = setInterval(() => {
      send()
      setOthers((o) => {
        const now = Date.now()
        const alive = Object.fromEntries(Object.entries(o).filter(([, s]) => now - s.t < TTL))
        return Object.keys(alive).length === Object.keys(o).length ? o : alive
      })
    }, 2000)
    const leave = () => {
      c.postMessage({ type: 'leave', id } satisfies Msg)
      if (!supabase) sendLeave(id)
    }
    window.addEventListener('pagehide', leave)
    return () => {
      leave()
      clearInterval(beat)
      window.removeEventListener('pagehide', leave)
      c.close()
      chan.current = null
    }
  }, [id])

  // 방을 옮기거나 캐릭터를 바꾸면 바로 알림
  useEffect(() => {
    const state = { id, ...me, t: Date.now() }
    chan.current?.postMessage({ type: 'state', state } satisfies Msg)
    if (supabase) void cloudChan.current?.track(state)
    else sendPresence(state)
  }, [id, JSON.stringify({ ...me, avatar: undefined }), me.avatar]) // eslint-disable-line react-hooks/exhaustive-deps

  // 같은 브라우저 탭(BroadcastChannel) + 서버 접속자를 합침 (같은 id 는 하나로)
  return { id, others: Object.values({ ...others, ...cloudOthers }) }
}
