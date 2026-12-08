import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { today } from '../../lib/storage'
import { HOST_ID } from './identity'
import type { Identity } from './identity'

/*
 * Google 로그인 (Supabase Auth) → profiles 표의 내 상태로 역할을 정함
 *   소유자 Gmail      → owner (오피스 id 는 예전처럼 'host')
 *   승인됨 · 기한 안   → member
 *   승인 대기          → pending
 *   거절 · 정지 · 차단 → guest (유령)
 * 역할은 서버(profiles · RLS)가 정하고, 화면은 그걸 보여 주기만 함
 */

export interface Profile {
  id: string
  email: string
  name: string
  /** 내가 정한 아이디 (겹치지 않음) — 없으면 아직 안 정한 것 */
  username: string | null
  status: 'pending' | 'active' | 'suspended' | 'blocked' | 'rejected'
  is_owner: boolean
  expires_at: string | null
  approved_at: string | null
  rejected_at: string | null
  rejected_from: 'application' | 'member' | null
  /** 캐릭터 모양 (Avatar) */
  avatar: unknown
  created_at: string
}

export function toIdentity(p: Profile): Identity {
  const expired = !!p.expires_at && p.expires_at < today()
  const role: Identity['role'] = p.is_owner ? 'owner' : p.status === 'active' && !expired ? 'member' : p.status === 'pending' ? 'pending' : 'guest'
  return { id: p.is_owner ? HOST_ID : p.id, role, name: p.username || p.name || p.email.split('@')[0], email: p.email, since: p.created_at.slice(0, 10) }
}

/** Google 로 로그인 (처음이면 자동으로 승인 요청이 됨) */
export function signInWithGoogle() {
  if (!supabase) return
  void supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}${location.pathname}` } })
}

export function useCloudAuth() {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  // 세션 확인 중에는 입장 화면을 띄우지 않음 (깜빡임 방지)
  const [ready, setReady] = useState(!supabase)

  useEffect(() => {
    if (!supabase) return
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      if (!data.session) setReady(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const refresh = useCallback(async () => {
    if (!supabase || !session) return
    const { data } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle()
    setProfile((data as Profile | null) ?? null)
    setReady(true)
  }, [session])

  useEffect(() => {
    if (!session) return
    void refresh()
    // 소유자가 승인 · 거절하면 바로 반영 (실시간 + 혹시 몰라 10초마다)
    const ch = supabase!
      .channel(`me-${session.user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles', filter: `id=eq.${session.user.id}` }, () => void refresh())
      .subscribe()
    const t = setInterval(() => void refresh(), 10000)
    return () => {
      clearInterval(t)
      void supabase!.removeChannel(ch)
    }
  }, [session, refresh])

  const signOut = useCallback(async () => {
    if (!supabase) return
    await supabase.auth.signOut()
    setProfile(null)
  }, [])

  // 로그아웃하면 프로필도 안 보이게
  return { enabled: !!supabase, ready, session, profile: session ? profile : null, refresh, signOut }
}
