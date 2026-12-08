import { uid, today } from '../../lib/storage'
import { pushShared } from '../../lib/sync'

/*
 * 이 브라우저의 방문자 신원 (서버 연결 전 미리보기)
 * 서버 연결 후: Supabase Auth 세션 + workspace_members.status 가 role 을 결정 (클라이언트가 정하지 않음)
 */

export type Role = 'owner' | 'member' | 'pending' | 'guest'

export interface Identity {
  /** 오피스 주인 id — 소유자는 항상 'host' */
  id: string
  role: Role
  name: string
  email?: string
  since: string
}

export const HOST_ID = 'host'
const KEY = 'mvo-identity'
const PASS_KEY = 'mvo-owner-pass'
/** 소유자 로그인 표시 — 탭(세션)마다 따로. 같은 브라우저의 다른 계정/새 탭/링크로 들어온 사람은 소유자가 아님 */
const OWNER_SESSION_KEY = 'mvo-owner-session'
/** 빌드에 고정된 소유자 암호 해시 (.env.local 의 VITE_OWNER_HASH). 있으면 다른 브라우저에서 새 암호를 만들 수 없음 */
const FIXED_OWNER_HASH = (import.meta.env.VITE_OWNER_HASH as string | undefined)?.trim() || null
export const LOUNGE_KEY = 'mvo-lounge'

export function loadIdentity(): Identity | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const i = JSON.parse(raw) as Identity
    // 소유자는 이 탭에서 암호로 로그인했을 때만. 입장 링크(?join=)로 들어오면 항상 방문자로 시작
    if (i.role === 'owner' && (!isOwnerSession() || new URLSearchParams(location.search).has('join'))) return null
    return i
  } catch {
    /* 무시 */
  }
  return null
}

export function isOwnerSession() {
  try {
    return sessionStorage.getItem(OWNER_SESSION_KEY) === '1'
  } catch {
    return false
  }
}

export function saveIdentity(i: Identity | null) {
  try {
    if (i?.role !== 'owner') sessionStorage.removeItem(OWNER_SESSION_KEY)
    if (i) localStorage.setItem(KEY, JSON.stringify(i))
    else localStorage.removeItem(KEY)
  } catch {
    /* 무시 */
  }
  return i
}

export const newVisitor = (role: Role, name: string, email?: string): Identity => ({ id: `u-${uid()}`, role, name, email, since: today() })

async function sha(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}
export { sha as hashText }

/** 소유자 암호: 처음이면 새로 정하고, 있으면 확인 (미리보기용 — 실제로는 서버 로그인) */
export async function ownerSignIn(pass: string): Promise<'created' | 'ok' | 'wrong'> {
  const h = await sha(`mvo:${pass}`)
  let r: 'created' | 'ok' | 'wrong'
  if (FIXED_OWNER_HASH) {
    r = FIXED_OWNER_HASH === h ? 'ok' : 'wrong'
  } else {
    const saved = localStorage.getItem(PASS_KEY)
    if (!saved) {
      // 입장 링크로 들어온 사람은 소유자 암호를 새로 만들 수 없음
      if (new URLSearchParams(location.search).has('join')) return 'wrong'
      localStorage.setItem(PASS_KEY, h)
      r = 'created'
    } else r = saved === h ? 'ok' : 'wrong'
  }
  if (r !== 'wrong') sessionStorage.setItem(OWNER_SESSION_KEY, '1')
  return r
}

/* ---- 승인 신청: Lounge 의 사람 목록(mvo-lounge.people)에 pending_approval 로 추가 ---- */

interface LoungePerson {
  id: string
  name: string
  email: string
  status: string
  rooms: string[]
  expiresAt: string
  since: string
}

function readLounge(): { people?: LoungePerson[]; [k: string]: unknown } {
  try {
    return JSON.parse(localStorage.getItem(LOUNGE_KEY) ?? '{}')
  } catch {
    return {}
  }
}

export function submitApplication(name: string, email: string) {
  const d = readLounge()
  const people = d.people ?? []
  const existing = people.find((p) => p.email.toLowerCase() === email.toLowerCase())
  const next = existing
    ? people.map((p) => (p === existing ? { ...p, name, status: 'pending_approval', since: today() } : p))
    : [...people, { id: uid(), name, email, status: 'pending_approval', rooms: ['lounge'], expiresAt: '', since: today() }]
  const log = [{ id: uid(), text: `${email} 승인 요청 (Apply)`, at: new Date().toISOString() }, ...((d.log as unknown[]) ?? [])].slice(0, 50)
  const value = JSON.stringify({ links: [], guests: [], visibility: {}, ...d, people: next, log })
  localStorage.setItem(LOUNGE_KEY, value)
  pushShared(LOUNGE_KEY, value)
  // 같은 탭의 Lounge 화면도 바로 갱신
  window.dispatchEvent(new StorageEvent('storage', { key: LOUNGE_KEY, newValue: localStorage.getItem(LOUNGE_KEY) }))
}

/** 내 신청서의 현재 상태 (소유자가 승인하면 active) */
export function applicationStatus(email?: string): string | null {
  if (!email) return null
  const p = (readLounge().people ?? []).find((x) => x.email.toLowerCase() === email.toLowerCase())
  return p ? p.status : null
}
