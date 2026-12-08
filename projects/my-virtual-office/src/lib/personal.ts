import { useSyncExternalStore } from 'react'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { isEmptyish, isShared } from './sync'

/*
 * 내 방 기록을 내 계정에 (Supabase user_data 표)
 * - 로그인한 사람마다 브라우저 저장 칸을 따로 씀 (u:<내 id>:mvo-library …) → 한 브라우저에 여러 계정이어도 안 섞임
 * - 바꾸면 계정에 저장, 다른 기기(폰 · 아이패드)에서 로그인하면 계정 것을 먼저 받아 옴, 실시간으로 따라감
 * - 처음 로그인한 소유자는 이 컴퓨터에 쓰던 기록을 계정으로 한 번 옮김
 */

/** 계정에 저장하지 않는 것 (모두 함께 쓰는 것 · 기기 설정) */
const NOT_PERSONAL = new Set(['mvo-avatar', 'mvo-identity', 'mvo-owner-pass', 'mvo-lounge', 'mvo-notices', 'mvo-groups', 'mvo-session-id', 'mvo-view-as'])
export const isPersonal = (key: string) => key.startsWith('mvo-') && !NOT_PERSONAL.has(key) && !isShared(key)

let uid: string | null = null
let version = 0
const listeners = new Set<() => void>()
const notify = () => {
  version++
  listeners.forEach((l) => l())
}

/** 지금 로그인한 (승인된) 사람의 id — 없으면 이 기기에만 저장 */
export const currentUid = () => uid

/** 지금 로그인한 사람의 저장 칸 이름 */
export const personalKey = (key: string) => (uid && isPersonal(key) ? `u:${uid}:${key}` : key)

/** 로그인한 사람이 바뀌면 다시 그리기 위한 값 */
export function usePersonalVersion() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => version,
  )
}

/** 이 기록이 어느 방 것인지 (공유한 방 기록을 다른 사람이 볼 때 씀) */
const ROOM_OF: Record<string, string> = {
  'mvo-library': 'library',
  'mvo-study-subjects': 'study',
  'mvo-study-subjects-gradecalc': 'study',
  'mvo-study-m-subjects': 'studyM',
  'mvo-study-m-subjects-gradecalc': 'studyM',
  'mvo-accomplish': 'accomplish',
  'mvo-projects': 'project',
  'mvo-creative': 'creative',
  'mvo-focus': 'focus',
  'mvo-finance': 'finance',
  'mvo-writing': 'writing',
  'mvo-qt': 'qt',
  'mvo-strategy-news': 'strategy',
  'mvo-challenge-v1': 'challenge',
  'mvo-datalab': 'dataLab',
}
function roomOfKey(key: string): string | null {
  if (ROOM_OF[key]) return ROOM_OF[key]
  const m = key.match(/^mvo-room-(\w+)$/)
  if (m) return m[1]
  const c = key.match(/^mvo-(research|career|planning|maker|presentation|reflection|wellness)/)
  return c ? c[1] : null
}

/* ---- 합치기: 여러 기기에서 동시에 쓴 목록을 잃지 않게 ----
 * 보통은 마지막에 저장한 것이 이김. 합치기를 등록한 칸(도서관 기록 등)은 항목마다 더 최근 것을 골라 합침 */
type Merger = (local: string, remote: string) => string
const mergers = new Map<string, Merger>()
export function registerMerge(key: string, fn: Merger) {
  mergers.set(key, fn)
}
/** 받은 값을 이 기기 값과 합쳐서 저장 · 화면 갱신 — 합친 값이 받은 값과 다르면 다시 올림 */
function receive(key: string, remote: string) {
  if (!uid) return
  const sk = `u:${uid}:${key}`
  const local = localStorage.getItem(sk)
  const fn = mergers.get(key)
  let next = remote
  if (fn && local !== null && local !== remote) {
    try {
      next = fn(local, remote)
    } catch {
      next = remote
    }
  }
  lastSent.set(key, remote)
  if (local !== next) {
    localStorage.setItem(sk, next)
    window.dispatchEvent(new StorageEvent('storage', { key: sk, newValue: next }))
  }
  if (next !== remote) pushPersonal(key, next)
}

/* ---- 계정으로 올리기 (0.6초 모아서) ---- */
const pending = new Map<string, string>()
let timer: ReturnType<typeof setTimeout> | null = null
const lastSent = new Map<string, string>()

export function pushPersonal(key: string, raw: string) {
  if (!supabase || !uid || !isPersonal(key) || lastSent.get(key) === raw) return
  pending.set(key, raw)
  if (timer) clearTimeout(timer)
  timer = setTimeout(flush, 600)
}

/** 저장 상태 (화면 표시용): 올리는 중 · 못 올림(인터넷 없음 등 — 다시 시도함) */
export type SaveState = 'ok' | 'saving' | 'offline'
let saveState: SaveState = 'ok'
const saveListeners = new Set<() => void>()
const setSave = (s: SaveState) => {
  if (saveState === s) return
  saveState = s
  saveListeners.forEach((l) => l())
}
/** 지금 로그인한 계정 id 와 저장 상태 (화면 표시용) */
export function useSaveState() {
  usePersonalVersion()
  const s = useSyncExternalStore(
    (l) => (saveListeners.add(l), () => saveListeners.delete(l)),
    () => saveState,
  )
  return { uid, state: s }
}
let retry: ReturnType<typeof setTimeout> | null = null

async function flush() {
  if (!supabase || !uid || !pending.size) return
  if (timer) clearTimeout(timer)
  timer = null
  const batch = new Map(pending)
  setSave('saving')
  const rows = [...batch.entries()].map(([key, raw]) => {
    let value: unknown
    try {
      value = JSON.parse(raw)
    } catch {
      value = raw
    }
    return { user_id: uid, key, room_id: roomOfKey(key), value, updated_at: new Date().toISOString() }
  })
  batch.forEach((_, k) => pending.delete(k))
  const { error } = await supabase
    .from('user_data')
    .upsert(rows, { onConflict: 'user_id,key' })
    .then(
      (r) => r,
      (e: unknown) => ({ error: e }),
    )
  if (error) {
    // 못 올렸으면 다시 줄 세움 (그사이 더 새 값이 들어왔으면 그게 우선) → 인터넷이 돌아오면 다시
    batch.forEach((raw, k) => !pending.has(k) && pending.set(k, raw))
    setSave('offline')
    if (retry) clearTimeout(retry)
    retry = setTimeout(() => void flush(), 8000)
    return
  }
  batch.forEach((raw, k) => lastSent.set(k, raw))
  setSave(pending.size ? 'saving' : 'ok')
}

/** 다시 보이거나 인터넷이 돌아오면: 못 올린 것 올리고, 그사이 다른 기기에서 바뀐 것 받아 옴 (휴대폰이 잠들면 실시간 알림을 놓침) */
async function resync() {
  if (!supabase || !uid) return
  await flush()
  const me = uid
  const { data, error } = await supabase.from('user_data').select('key, value').eq('user_id', me)
  if (error || uid !== me) return
  for (const r of (data as { key: string; value: unknown }[] | null) ?? []) {
    const raw = JSON.stringify(r.value)
    if (pending.has(r.key) || lastSent.get(r.key) === raw) continue
    const local = localStorage.getItem(`u:${me}:${r.key}`)
    // 합치기가 없는 칸은, 이 기기에 아직 안 올린 고침이 없을 때만 받아 옴
    if (!mergers.has(r.key) && local !== null && local !== lastSent.get(r.key)) continue
    receive(r.key, raw)
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => void flush())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flush()
    else void resync()
  })
  window.addEventListener('online', () => void resync())
}

/* ---- 로그인 / 로그아웃 ---- */
let channel: RealtimeChannel | null = null
let starting: string | null = null

/** 로그인한 캐릭터(승인됨)로 시작 — 계정의 기록을 먼저 받아 온 뒤에 화면을 바꿈 (빈 값이 진짜 기록을 덮지 않게) */
export async function startPersonal(newUid: string | null, migrateLocal: boolean) {
  if (newUid === uid || newUid === starting) return
  if (channel && supabase) void supabase.removeChannel(channel)
  channel = null
  if (!newUid || !supabase) {
    uid = null
    notify()
    return
  }
  starting = newUid
  const { data, error } = await supabase.from('user_data').select('key, value').eq('user_id', newUid)
  if (error) {
    starting = null
    return
  }
  const rows = (data as { key: string; value: unknown }[] | null) ?? []
  const cloud = new Map<string, string>()
  const remerged: [string, string][] = []
  for (const r of rows) {
    const raw = JSON.stringify(r.value)
    cloud.set(r.key, raw)
    const sk = `u:${newUid}:${r.key}`
    // 이 기기에 남아 있던 것(인터넷 없을 때 쓴 것 등)과 합침
    const local = localStorage.getItem(sk)
    const fn = mergers.get(r.key)
    let next = raw
    if (fn && local !== null && local !== raw) {
      try {
        next = fn(local, raw)
      } catch {
        next = raw
      }
    }
    localStorage.setItem(sk, next)
    lastSent.set(r.key, raw)
    if (next !== raw) remerged.push([r.key, next])
  }
  // 계정에 아직 없는 칸인데 이 기기(이 계정 칸)에 있는 것도 올림
  for (const k of Object.keys(localStorage)) {
    const pre = `u:${newUid}:`
    if (!k.startsWith(pre)) continue
    const key = k.slice(pre.length)
    const raw = localStorage.getItem(k)
    if (isPersonal(key) && !cloud.has(key) && raw !== null && !isEmptyish(raw)) remerged.push([key, raw])
  }
  // 소유자: 이 기기에 예전부터 쓰던 기록(로그인 전 기록)을 계정으로 옮김
  // 계정에 없거나 비어 있는 것만 — 이미 내용이 있는 계정 기록은 덮어쓰지 않음 (로그인할 때마다 확인)
  if (migrateLocal) {
    const up: { user_id: string; key: string; room_id: string | null; value: unknown }[] = []
    // 저장소 목록을 먼저 복사 (옮기면서 새 칸을 만들면 목록 순서가 바뀌어 같은 기록을 두 번 보게 됨)
    const localKeys = [...new Set(Object.keys(localStorage))]
    for (const k of localKeys) {
      if (!isPersonal(k)) continue
      const raw = localStorage.getItem(k)
      if (raw === null || isEmptyish(raw)) continue
      const there = cloud.get(k)
      if (there !== undefined && !isEmptyish(there)) {
        // 합치기가 있는 칸(도서관 기록)은 계정 것과 합침 — 다른 기기에서 먼저 쓴 게 있어도 이 기기 기록을 잃지 않게
        const fn = mergers.get(k)
        if (!fn) continue
        let merged: string
        try {
          merged = fn(raw, there)
        } catch {
          continue
        }
        if (merged === there) continue
        localStorage.setItem(`u:${newUid}:${k}`, merged)
        up.push({ user_id: newUid, key: k, room_id: roomOfKey(k), value: JSON.parse(merged) })
        lastSent.set(k, merged)
        continue
      }
      localStorage.setItem(`u:${newUid}:${k}`, raw)
      try {
        up.push({ user_id: newUid, key: k, room_id: roomOfKey(k), value: JSON.parse(raw) })
        lastSent.set(k, raw)
      } catch {
        /* JSON 이 아니면 건너뜀 */
      }
    }
    if (up.length) {
      const { error: upErr } = await supabase.from('user_data').upsert(up, { onConflict: 'user_id,key' })
      // 화면에 알림 (옮긴 개수 · 실패하면 이유)
      window.dispatchEvent(new CustomEvent('mvo-migrated', { detail: upErr ? { error: upErr.message } : { count: up.length } }))
    }
  }
  uid = newUid
  starting = null
  remerged.forEach(([k, raw]) => pushPersonal(k, raw))
  // 다른 기기에서 바꾸면 따라감
  channel = supabase
    .channel(`mine-${newUid}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'user_data', filter: `user_id=eq.${newUid}` }, (p) => {
      const row = p.new as { key?: string; value?: unknown } | undefined
      if (!row?.key || uid !== newUid) return
      const raw = JSON.stringify(row.value)
      if (lastSent.get(row.key) === raw) return
      receive(row.key, raw)
    })
    .subscribe()
  notify()
}
