import { useEffect, useState, useSyncExternalStore } from 'react'
import { supabase } from '../../lib/supabase'
import type { Group, GroupMessage } from './MeetingGroups'

/*
 * Meeting Room 그룹 (Supabase) — 앱 전체가 함께 쓰는 하나의 저장소
 * groups · group_members (캐릭터 모두 읽기), group_messages (내 그룹만), 실시간 반영
 * 만들기 · 들어가기 · 나가기 · 암호는 서버 함수(rpc)가 규칙(6명 · 암호 · 한 그룹)을 지킴
 */

let groups: Group[] = []
let uid: string | null = null
/** 화면에서 쓰는 내 id (소유자는 'host') — 서버의 내 user id 를 이걸로 바꿔서 보여 줌 */
let selfId: string | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
let started = false

type GroupRow = { id: string; name: string; host_id: string; has_pass: boolean; created_at: string }
type MemberRow = { group_id: string; user_id: string; name: string; seat: number }
type MsgRow = { id: string; group_id: string; user_id: string | null; name: string; text: string; created_at: string }

const asSelf = (id: string | null) => (id && id === uid && selfId ? selfId : id)

async function refresh() {
  if (!supabase) return
  const [{ data: gs }, { data: ms }] = await Promise.all([
    supabase.from('groups').select('*').order('created_at', { ascending: false }),
    supabase.from('group_members').select('*'),
  ])
  const members = (ms as MemberRow[] | null) ?? []
  const mine = members.find((m) => m.user_id === uid)?.group_id
  let msgs: MsgRow[] = []
  if (mine) {
    const { data } = await supabase.from('group_messages').select('*').eq('group_id', mine).order('created_at', { ascending: true }).limit(300)
    msgs = (data as MsgRow[] | null) ?? []
  }
  groups = ((gs as GroupRow[] | null) ?? []).map((g) => ({
    id: g.id,
    name: g.name,
    hostId: asSelf(g.host_id) ?? g.host_id,
    passHash: g.has_pass ? 'set' : null,
    at: g.created_at,
    members: members
      .filter((m) => m.group_id === g.id)
      .sort((a, b) => a.seat - b.seat)
      .map((m) => ({ id: asSelf(m.user_id) ?? m.user_id, name: m.name, seat: m.seat })),
    messages:
      g.id === mine
        ? msgs.map((m): GroupMessage => ({ id: m.id, from: m.user_id ? (asSelf(m.user_id) ?? m.user_id) : 'system', name: m.name, text: m.text, at: m.created_at }))
        : [],
  }))
  emit()
}

function start() {
  if (started || !supabase) return
  started = true
  void supabase.auth.getSession().then(({ data }) => {
    uid = data.session?.user.id ?? null
    void refresh()
  })
  supabase.auth.onAuthStateChange((_e, s) => {
    uid = s?.user.id ?? null
    void refresh()
  })
  supabase
    .channel('groups-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'groups' }, () => void refresh())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'group_members' }, () => void refresh())
    .on('postgres_changes', { event: '*', schema: 'public', table: 'group_messages' }, () => void refresh())
    .subscribe()
}

/** 화면의 내 id 알려 주기 (소유자 'host' 등) */
export function setGroupSelf(id: string | null) {
  if (selfId === id) return
  selfId = id
  void refresh()
}

export function useCloudGroups(): Group[] {
  useEffect(start, [])
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => groups,
  )
}

/** 서버 함수 호출 — 실패하면 사람이 읽을 메시지를 돌려줌 */
async function call(fn: string, args: Record<string, unknown>): Promise<string | null> {
  if (!supabase) return '서버에 연결되지 않았어요'
  const { error } = await supabase.rpc(fn, args)
  await refresh()
  return error ? error.message : null
}

export const cloudGroups = {
  create: (name: string, pass: string) => call('create_group', { p_name: name, p_pass: pass || null }),
  join: (groupId: string, pass: string) => call('join_group', { p_group: groupId, p_pass: pass || null }),
  leave: (groupId: string) => call('leave_group', { p_group: groupId }),
  setPass: (groupId: string, pass: string) => call('set_group_pass', { p_group: groupId, p_pass: pass }),
  send: async (groupId: string, name: string, text: string) => {
    if (!supabase || !uid) return '로그인이 필요해요'
    const { error } = await supabase.from('group_messages').insert({ group_id: groupId, user_id: uid, name, text })
    await refresh()
    return error ? error.message : null
  },
}

/* ---- 그룹별 Meeting Room 공간 (회의 안건 · 보드 · 파일) ---- */

export interface SpaceData {
  posts: unknown[]
  files: unknown[]
  agenda: unknown[]
}
const EMPTY: SpaceData = { posts: [], files: [], agenda: [] }

export function useCloudSpace<T extends object>(groupId: string | null): [T | null, (v: T) => void] {
  const [data, setData] = useState<T | null>(null)
  useEffect(() => {
    if (!supabase || !groupId) return
    let alive = true
    const load = async () => {
      const { data: row } = await supabase!.from('group_space').select('data').eq('group_id', groupId).maybeSingle()
      if (alive) setData(((row as { data: T } | null)?.data ?? (EMPTY as T)) as T)
    }
    void load()
    const ch = supabase
      .channel(`space-${groupId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_space', filter: `group_id=eq.${groupId}` }, () => void load())
      .subscribe()
    return () => {
      alive = false
      void supabase!.removeChannel(ch)
    }
  }, [groupId])
  const save = (v: T) => {
    setData(v)
    if (supabase && groupId) void supabase.from('group_space').update({ data: v, updated_at: new Date().toISOString() }).eq('group_id', groupId)
  }
  return [data, save]
}
