import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { Profile } from './cloudAuth'

/*
 * 소유자의 사람 관리 (Supabase profiles 표) — Lounge 화면이 예전 모양(Person) 그대로 쓰도록 바꿔 줌
 * 승인 · 거절 · 차단은 서버 규칙(RLS)상 소유자만 됨
 */

export type CloudStatus = 'pending_approval' | 'active' | 'rejected' | 'suspended' | 'blocked'
export interface CloudPerson {
  id: string
  name: string
  email: string
  status: CloudStatus
  rooms: string[]
  expiresAt: string
  since: string
  approvedAt?: string
  rejectedAt?: string
  rejectedFrom?: 'invite' | 'application' | 'member'
}
export interface LogItem {
  id: string
  text: string
  at: string
}

const toPerson = (p: Profile): CloudPerson => ({
  id: p.id,
  name: p.username || p.name || p.email.split('@')[0],
  email: p.email,
  status: p.status === 'pending' ? 'pending_approval' : p.status,
  rooms: [],
  expiresAt: p.expires_at ?? '',
  since: p.created_at.slice(0, 10),
  approvedAt: p.approved_at?.slice(0, 10),
  rejectedAt: p.rejected_at?.slice(0, 10),
  rejectedFrom: p.rejected_from ?? undefined,
})

function toPatch(p: Partial<CloudPerson>) {
  const out: Record<string, unknown> = {}
  if (p.status) out.status = p.status === 'pending_approval' ? 'pending' : p.status
  if ('expiresAt' in p) out.expires_at = p.expiresAt || null
  if ('approvedAt' in p) out.approved_at = p.approvedAt ? new Date().toISOString() : null
  if ('rejectedAt' in p) out.rejected_at = p.rejectedAt ? new Date().toISOString() : null
  if ('rejectedFrom' in p) out.rejected_from = p.rejectedFrom === 'invite' ? 'application' : (p.rejectedFrom ?? null)
  return out
}

/** owner=true 일 때만 불러옴 (아니면 null) */
export function useCloudPeople(owner: boolean) {
  const on = !!supabase && owner
  const [people, setPeople] = useState<CloudPerson[]>([])
  const [log, setLog] = useState<LogItem[]>([])

  const load = useCallback(async () => {
    if (!supabase) return
    const [{ data: ps }, { data: ls }] = await Promise.all([
      supabase.from('profiles').select('*').eq('is_owner', false).order('created_at', { ascending: false }),
      supabase.from('activity_log').select('*').order('created_at', { ascending: false }).limit(50),
    ])
    setPeople(((ps as Profile[] | null) ?? []).map(toPerson))
    setLog(((ls as { id: string; text: string; created_at: string }[] | null) ?? []).map((l) => ({ id: l.id, text: l.text, at: l.created_at })))
  }, [])

  useEffect(() => {
    if (!on || !supabase) return
    void load()
    const ch = supabase
      .channel(`owner-people-${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => void load())
      .subscribe()
    return () => {
      void supabase!.removeChannel(ch)
    }
  }, [on, load])

  const setPerson = useCallback(
    async (id: string, p: Partial<CloudPerson>, msg: string) => {
      if (!supabase) return
      setPeople((cur) => cur.map((x) => (x.id === id ? { ...x, ...p } : x)))
      await supabase.from('profiles').update(toPatch(p)).eq('id', id)
      await supabase.from('activity_log').insert({ text: msg })
      void load()
    },
    [load],
  )
  const removePerson = useCallback(
    async (id: string, msg: string) => {
      if (!supabase) return
      setPeople((cur) => cur.filter((x) => x.id !== id))
      await supabase.from('profiles').delete().eq('id', id)
      await supabase.from('activity_log').insert({ text: msg })
      void load()
    },
    [load],
  )

  return on ? { people, log, setPerson, removePerson } : null
}
