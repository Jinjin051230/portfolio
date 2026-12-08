import { useSyncExternalStore } from 'react'
import { supabase } from '../lib/supabase'

/*
 * 이력서 작업실 ↔ Google Docs
 *   연결: 같은 Google 계정으로 한 번 더 로그인하면서 "이 앱이 만든 Docs 파일만" 권한(drive.file)을 받음
 *   받은 열쇠(1시간짜리)는 이 기기에만 보관 — 시간이 지나면 "다시 연결"
 *   쓰기: 이력서 본문을 Docs 한 문서로 (■ 줄은 제목, - 줄은 글머리표, 첫 줄은 이름)
 */

const KEY = 'mvo-gdocs-token'
const BACK = 'mvo-gdocs-return'
const SCOPE = 'https://www.googleapis.com/auth/drive.file'

type Tok = { token: string; exp: number }

let tok: Tok | null = (() => {
  try {
    const t = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Tok | null
    return t && t.exp > Date.now() ? t : null
  } catch {
    return null
  }
})()
const subs = new Set<() => void>()
const set = (t: Tok | null) => {
  tok = t
  if (t) localStorage.setItem(KEY, JSON.stringify(t))
  else localStorage.removeItem(KEY)
  subs.forEach((f) => f())
}

// 연결하고 돌아오면 Google 열쇠를 받아 둠 (우리가 연결을 누른 경우만)
supabase?.auth.onAuthStateChange((_e, s) => {
  const back = sessionStorage.getItem(BACK)
  if (back === null || !s?.provider_token) return
  sessionStorage.removeItem(BACK)
  set({ token: s.provider_token, exp: Date.now() + 55 * 60 * 1000 })
  if (back && location.hash !== back) location.hash = back
})

export function useGoogleDocs() {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => tok,
  )
}

export async function connectGoogleDocs() {
  if (!supabase) return '클라우드가 연결되지 않았어요.'
  const { data } = await supabase.auth.getSession()
  if (!data.session) return '먼저 로그인해 주세요.'
  sessionStorage.setItem(BACK, location.hash)
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${location.origin}${location.pathname}`,
      scopes: SCOPE,
      queryParams: { prompt: 'consent', include_granted_scopes: 'true', ...(data.session.user.email ? { login_hint: data.session.user.email } : {}) },
    },
  })
  return error ? error.message : null
}

export const docUrl = (id: string) => `https://docs.google.com/document/d/${id}/edit`

class DocsError extends Error {
  code: 'auth' | 'gone' | 'api' | 'off'
  constructor(code: 'auth' | 'gone' | 'api' | 'off', msg: string) {
    super(msg)
    this.code = code
  }
}
export { DocsError }

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  if (!tok || tok.exp < Date.now()) {
    set(null)
    throw new DocsError('auth', '연결이 끝났어요. 다시 연결해 주세요.')
  }
  const res = await fetch(`https://docs.googleapis.com/v1/documents${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${tok.token}`, 'Content-Type': 'application/json' },
  })
  if (res.status === 401) {
    set(null)
    throw new DocsError('auth', '연결이 끝났어요. 다시 연결해 주세요.')
  }
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string; status?: string } } & T
  if (res.status === 404) throw new DocsError('gone', 'Docs 문서를 찾지 못했어요 (지워졌을 수 있어요).')
  if (res.status === 403 && /has not been used|disabled/i.test(body.error?.message ?? '')) throw new DocsError('off', 'Google Cloud 에서 Google Docs API 를 켜야 해요.')
  if (!res.ok) throw new DocsError('api', body.error?.message ?? `Docs 오류 ${res.status}`)
  return body
}

export async function createDoc(title: string) {
  const d = await api<{ documentId: string }>('', { method: 'POST', body: JSON.stringify({ title: title || '이력서' }) })
  return d.documentId
}

/** 이력서 글 → Docs 문단 (모양 표시) */
function layout(body: string) {
  const lines = body.replace(/\r/g, '').split('\n')
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop()
  const firstText = lines.findIndex((l) => l.trim())
  return lines.map((raw, i) => {
    const l = raw.trimEnd()
    if (/^■\s*/.test(l.trim())) return { text: l.trim().replace(/^■\s*/, ''), kind: 'h' as const }
    if (/^\s*[-·•*]\s+/.test(l)) return { text: l.replace(/^\s*[-·•*]\s+/, ''), kind: 'li' as const }
    if (i === firstText) return { text: l.trim(), kind: 'name' as const }
    // 글머리표 바로 위의 줄은 항목 제목 (굵게)
    const next = lines.slice(i + 1).find((x) => x.trim())
    if (l.trim() && next && /^\s*[-·•*]\s+/.test(next)) return { text: l.trim(), kind: 'item' as const }
    return { text: l, kind: 'p' as const }
  })
}

/** 문서 내용을 이력서 본문으로 통째로 바꿈 */
export async function writeDoc(id: string, body: string) {
  const doc = await api<{ body: { content: { endIndex: number }[] } }>(`/${id}?fields=body.content.endIndex`)
  const end = doc.body.content[doc.body.content.length - 1]?.endIndex ?? 1
  const paras = layout(body)
  const text = paras.map((p) => p.text).join('\n') + '\n'
  const total = 1 + text.length
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const reqs: any[] = []
  if (end > 2) reqs.push({ deleteContentRange: { range: { startIndex: 1, endIndex: end - 1 } } })
  reqs.push({ insertText: { location: { index: 1 }, text } })
  const all = { startIndex: 1, endIndex: total }
  reqs.push({ updateParagraphStyle: { range: all, paragraphStyle: { namedStyleType: 'NORMAL_TEXT', alignment: 'START' }, fields: 'namedStyleType,alignment' } })
  reqs.push({ deleteParagraphBullets: { range: all } })
  reqs.push({ updateTextStyle: { range: all, textStyle: { bold: false }, fields: 'bold' } })
  let at = 1
  let liStart = -1
  const flushLi = (endAt: number) => {
    if (liStart >= 0) reqs.push({ createParagraphBullets: { range: { startIndex: liStart, endIndex: endAt }, bulletPreset: 'BULLET_DISC_CIRCLE_SQUARE' } })
    liStart = -1
  }
  for (const p of paras) {
    const r = { startIndex: at, endIndex: at + p.text.length + 1 }
    if (p.kind === 'li') {
      if (liStart < 0) liStart = at
    } else flushLi(at)
    if (p.kind === 'name') reqs.push({ updateParagraphStyle: { range: r, paragraphStyle: { namedStyleType: 'TITLE' }, fields: 'namedStyleType' } })
    if (p.kind === 'h') reqs.push({ updateParagraphStyle: { range: r, paragraphStyle: { namedStyleType: 'HEADING_2' }, fields: 'namedStyleType' } })
    if (p.kind === 'item' && p.text) reqs.push({ updateTextStyle: { range: { startIndex: at, endIndex: at + p.text.length }, textStyle: { bold: true }, fields: 'bold' } })
    at = r.endIndex
  }
  flushLi(at)
  await api(`/${id}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests: reqs }) })
}
