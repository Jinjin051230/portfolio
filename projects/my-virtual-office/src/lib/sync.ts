/*
 * 공유 데이터 동기화 (server/syncPlugin.ts 와 짝)
 * - 시작할 때 서버의 공유 데이터를 localStorage 로 받아오고
 * - 다른 사람이 바꾸면 localStorage + storage 이벤트로 화면을 갱신
 * - 내가 바꾸면 서버로 올림 (useLocalState 가 pushShared 를 부름)
 * 서버가 없으면(정적 배포 등) 예전처럼 이 브라우저에만 저장
 */

export const SHARED_KEYS = new Set(['mvo-lounge', 'mvo-notices', 'mvo-groups'])
/** 그룹별 Meeting Room 공간 (mvo-meeting-g-<그룹 id>) */
const SHARED_PREFIX = 'mvo-meeting-g-'
export const isShared = (key: string) => SHARED_KEYS.has(key) || key.startsWith(SHARED_PREFIX)

const CLIENT = Math.random().toString(36).slice(2, 10)
const last: Record<string, string> = {}
let online = false
type PresenceListener = (list: { id: string }[]) => void
const presenceListeners = new Set<PresenceListener>()

export const syncOnline = () => online

/** [] · {} · 빈 목록만 든 객체 → 아직 아무것도 안 적은 상태 */
export function isEmptyish(raw: string) {
  try {
    const v = JSON.parse(raw) as unknown
    const empty = (x: unknown): boolean =>
      x == null || x === '' || (Array.isArray(x) && x.length === 0) || (typeof x === 'object' && !Array.isArray(x) && Object.values(x as object).every(empty))
    return empty(v)
  } catch {
    return false
  }
}

function applyRemote(key: string, value: string) {
  last[key] = value
  if (localStorage.getItem(key) === value) return
  localStorage.setItem(key, value)
  window.dispatchEvent(new StorageEvent('storage', { key, newValue: value }))
}

export function pushShared(key: string, value: string) {
  if (!online || !isShared(key) || last[key] === value) return
  last[key] = value
  void fetch(`/api/sync/kv/${encodeURIComponent(key)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ value, from: CLIENT }),
  }).catch(() => {})
}

/** 앱을 그리기 전에 한 번 — 서버 데이터를 먼저 받아 둠 (서버가 없으면 바로 넘어감) */
export async function initSync() {
  try {
    const ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), 1500)
    const r = await fetch('/api/sync/state', { signal: ctl.signal })
    clearTimeout(t)
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return
    const { kv } = (await r.json()) as { kv: Record<string, string> }
    online = true
    const keys = new Set([...SHARED_KEYS, ...Object.keys(kv).filter(isShared)])
    for (const key of keys) {
      const local = localStorage.getItem(key)
      const remote = typeof kv[key] === 'string' ? kv[key] : null
      // 서버에 없거나 비어 있는데 이 브라우저에 내용이 있으면 → 이 브라우저 것을 올림 (빈 값이 진짜 내용을 덮지 않게)
      if (local && !isEmptyish(local) && (remote === null || isEmptyish(remote))) pushShared(key, local)
      else if (remote !== null) applyRemote(key, remote)
    }
    const es = new EventSource('/api/sync/events')
    es.onmessage = (e: MessageEvent<string>) => {
      const m = JSON.parse(e.data) as { type: 'kv'; key: string; value: string; from: string } | { type: 'presence'; list: { id: string }[] }
      if (m.type === 'kv') {
        if (m.from !== CLIENT && isShared(m.key)) applyRemote(m.key, m.value)
      } else if (m.type === 'presence') presenceListeners.forEach((fn) => fn(m.list))
    }
  } catch {
    /* 서버 없음 → 이 브라우저에만 */
  }
}

/* ---- 접속자 ---- */

export function sendPresence(state: { id: string }) {
  if (!online) return
  void fetch('/api/sync/presence', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ state }) }).catch(() => {})
}

export function sendLeave(id: string) {
  if (!online) return
  navigator.sendBeacon('/api/sync/leave', new Blob([JSON.stringify({ id })], { type: 'application/json' }))
}

export function onPresence(fn: PresenceListener) {
  presenceListeners.add(fn)
  return () => {
    presenceListeners.delete(fn)
  }
}
