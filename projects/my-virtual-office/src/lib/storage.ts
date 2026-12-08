import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { pushShared } from './sync'
import { currentUid, personalKey, pushPersonal, usePersonalVersion } from './personal'
import { supabase } from './supabase'

/* 브라우저 저장소 도우미
 * - 텍스트 데이터: localStorage (useLocalState)
 * - 파일(PDF, 이미지 등): IndexedDB
 * 서버(Supabase) 연결 후에는 이 레이어만 교체하면 됨 */

export const uid = () => Math.random().toString(36).slice(2, 10)

/** 미리보기(유령): 저장된 내용은 읽지 않고 빈 화면만 · 저장도 안 함 */
export const StoragePreview = createContext(false)
const LOCAL_EVENT = 'mvo-local-change'

function readStored<T>(storageKey: string): T | undefined {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw) return JSON.parse(raw) as T
  } catch {
    /* 기본값 사용 */
  }
  return undefined
}

export function useLocalState<T>(key: string, init: () => T) {
  const preview = useContext(StoragePreview)
  // 로그인한 사람마다 저장 칸이 다름 (내 방 기록) — 로그인이 바뀌면 그 사람 칸으로
  usePersonalVersion()
  const storageKey = personalKey(key)
  // 값은 "어느 칸에서 읽었는지"와 함께 들고 있음 → 다른 칸에 절대 쓰지 않음
  const [state, setState] = useState<{ k: string; v: T; fromInit: boolean }>(() => {
    const stored = preview ? undefined : readStored<T>(storageKey)
    return { k: storageKey, v: stored ?? init(), fromInit: stored === undefined }
  })
  // 칸이 바뀌면 (로그인 · 로그아웃) 그 칸의 값을 바로 다시 읽음 — 이전 칸의 값을 옮겨 쓰지 않음
  let cur = state
  if (state.k !== storageKey) {
    const stored = preview ? undefined : readStored<T>(storageKey)
    cur = { k: storageKey, v: stored ?? init(), fromInit: stored === undefined }
    setState(cur)
  }
  const value = cur.v
  const setValue = useCallback((next: T | ((prev: T) => T)) => {
    setState((s) => ({ k: s.k, v: typeof next === 'function' ? (next as (p: T) => T)(s.v) : next, fromInit: false }))
  }, [])
  const [self] = useState(() => ({}))
  useEffect(() => {
    if (preview || state.k !== storageKey) return
    try {
      const next = JSON.stringify(state.v)
      if (localStorage.getItem(state.k) !== next) {
        localStorage.setItem(state.k, next)
        // 처음 만든 기본값(빈 목록 등)은 서버로 올리지 않음 — 진짜 데이터를 덮어쓰지 않게
        if (!state.fromInit) {
          pushShared(key, next)
          pushPersonal(key, next)
        }
        // 같은 탭의 다른 화면(같은 칸을 쓰는 곳)도 바로 따라오게
        window.dispatchEvent(new CustomEvent(LOCAL_EVENT, { detail: { key: state.k, raw: next, from: self } }))
      }
    } catch {
      /* 저장 실패는 무시 */
    }
  }, [key, storageKey, state, preview, self])
  // 다른 탭 · 다른 기기에서 바뀌면 따라감 (그 칸의 값으로)
  useEffect(() => {
    if (preview) return
    const apply = (raw: string) => {
      try {
        const v = JSON.parse(raw) as T
        setState((s) => (s.k === storageKey ? { k: storageKey, v, fromInit: false } : s))
      } catch {
        /* 무시 */
      }
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === storageKey && e.newValue !== null) apply(e.newValue)
    }
    const onLocal = (e: Event) => {
      const d = (e as CustomEvent<{ key: string; raw: string; from: object }>).detail
      if (d.key === storageKey && d.from !== self) apply(d.raw)
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener(LOCAL_EVENT, onLocal)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener(LOCAL_EVENT, onLocal)
    }
  }, [storageKey, preview, self])
  return [value, setValue] as const
}

/* ---------------- IndexedDB 파일 저장 ---------------- */

const DB_NAME = 'mvo-files'
const STORE = 'files'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await openDb()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const req = fn(tx.objectStore(STORE))
    req.onsuccess = () => resolve(req.result as T)
    req.onerror = () => reject(req.error)
  })
}

/*
 * 파일: 이 기기(IndexedDB)에 두고, 로그인한 캐릭터면 계정 저장소(Supabase Storage 'files/<내 id>/<파일 id>')에도 올림
 * 다른 기기에서 열면 계정 저장소에서 받아 와 이 기기에도 저장
 */
const BUCKET = 'files'
export const putFile = (id: string, blob: Blob) => run<IDBValidKey>('readwrite', (s) => s.put(blob, id))
const getLocal = (id: string) => run<Blob | undefined>('readonly', (s) => s.get(id))

/** owner = 올린 사람 id (계정 저장소 폴더) */
export async function getFile(id: string, owner?: string): Promise<Blob | undefined> {
  const local = await getLocal(id).catch(() => undefined)
  if (local || !supabase || !owner) return local
  const { data } = await supabase.storage.from(BUCKET).download(`${owner}/${id}`)
  if (data) void putFile(id, data)
  return data ?? undefined
}

/** 이 기기에만 있던 파일(로그인 전에 넣은 것 · 인터넷 없을 때 넣은 것)을 계정 저장소에 올림 — 올렸으면 owner 가 붙은 정보를 돌려줌 */
export async function uploadLocalFile(meta: FileMeta): Promise<FileMeta | null> {
  const me = currentUid()
  if (!supabase || !me || meta.owner) return null
  const blob = await getLocal(meta.id).catch(() => undefined)
  if (!blob) return null
  const { error } = await supabase.storage.from(BUCKET).upload(`${me}/${meta.id}`, blob, { contentType: meta.type || undefined, upsert: true })
  return error ? null : { ...meta, owner: me }
}

export async function deleteFile(id: string, owner?: string) {
  await run<undefined>('readwrite', (s) => s.delete(id)).catch(() => undefined)
  const me = currentUid()
  if (supabase && me && (owner ?? me) === me) await supabase.storage.from(BUCKET).remove([`${me}/${id}`])
}

export interface FileMeta {
  id: string
  name: string
  size: number
  type: string
  addedAt: string
  /** 계정 저장소에 올린 사람 (없으면 그 기기에만 있음) */
  owner?: string
}

export async function storeFiles(list: FileList | File[]): Promise<FileMeta[]> {
  const metas: FileMeta[] = []
  const me = currentUid()
  for (const f of Array.from(list)) {
    const id = uid()
    await putFile(id, f)
    let owner: string | undefined
    if (supabase && me) {
      const { error } = await supabase.storage.from(BUCKET).upload(`${me}/${id}`, f, { contentType: f.type || undefined, upsert: true })
      if (!error) owner = me
    }
    metas.push({ id, name: f.name, size: f.size, type: f.type, addedAt: new Date().toISOString(), ...(owner ? { owner } : {}) })
  }
  return metas
}

export async function openFile(meta: FileMeta) {
  const blob = await getFile(meta.id, meta.owner)
  if (!blob) return
  const url = URL.createObjectURL(blob)
  window.open(url, '_blank', 'noopener')
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** 이 기기 시간대의 날짜 YYYY-MM-DD (toISOString 은 UTC 라 저녁 · 새벽에 하루가 어긋남) */
export const localDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const today = () => localDate(new Date())
