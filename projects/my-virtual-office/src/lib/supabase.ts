import { createClient } from '@supabase/supabase-js'

/*
 * Supabase 연결 (.env.local 의 VITE_SUPABASE_URL · VITE_SUPABASE_ANON_KEY)
 * 값이 없으면 null → 예전처럼 이 컴퓨터의 개발 서버 · 브라우저 저장소로 동작
 */

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabase = url && key ? createClient(url, key, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'pkce' } }) : null
export const cloudEnabled = !!supabase
