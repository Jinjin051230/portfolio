import { useCallback, useEffect, useMemo, type ReactNode } from 'react'
import { uploadLocalFile, useLocalState, uid, today, type FileMeta } from '../lib/storage'
import { registerMerge, useSaveState } from '../lib/personal'
import { STEPS, StoreCtx, addDays, type Item, type Level, type NewItem, type Settings } from './store'

const ITEMS_KEY = 'mvo-lib-items'
/** 지운 표시는 60일 뒤에 정리 */
const TOMBSTONE_DAYS = 60

/**
 * 두 기기의 기록 합치기 — 항목마다 더 최근에 고친 쪽을 고름 (지운 것도 "고친 것")
 * 순서는 이 기기 순서를 지키고, 다른 기기에서 새로 생긴 것은 맨 앞에
 */
function mergeItems(localRaw: string, remoteRaw: string) {
  const local = JSON.parse(localRaw) as Item[]
  const remote = JSON.parse(remoteRaw) as Item[]
  if (!Array.isArray(local) || !Array.isArray(remote)) return remoteRaw
  const pick = new Map<string, Item>()
  for (const it of [...local, ...remote]) {
    const had = pick.get(it.id)
    if (!had || (it.updatedAt ?? '') >= (had.updatedAt ?? '')) pick.set(it.id, it)
  }
  const localIds = new Set(local.map((it) => it.id))
  const fresh = remote.filter((it) => !localIds.has(it.id)).map((it) => pick.get(it.id)!)
  const cut = new Date(Date.now() - TOMBSTONE_DAYS * 86400000).toISOString()
  const out = [...fresh, ...local.map((it) => pick.get(it.id)!)].filter((it) => !(it.deleted && it.updatedAt < cut))
  return JSON.stringify(out)
}
registerMerge(ITEMS_KEY, mergeItems)

/** 도서관 기록 저장소 (계정 저장 · 기기 이어쓰기는 useLocalState 가 맡음) */
export function LibraryStore({ children }: { children: ReactNode }) {
  const [all, setItems] = useLocalState<Item[]>(ITEMS_KEY, () => [])
  const items = useMemo(() => all.filter((it) => !it.deleted), [all])
  const [settings, setSettings] = useLocalState<Settings>('mvo-lib-settings', () => ({ diaryForLibrarian: false }))

  const make = (n: NewItem): Item => {
    const now = new Date().toISOString()
    return { ...n, id: uid(), createdAt: now, updatedAt: now }
  }
  const add = useCallback((n: NewItem) => {
    const it = make(n)
    setItems((prev) => [it, ...prev])
    return it
  }, [setItems])
  const addMany = useCallback((ns: NewItem[]) => {
    const its = ns.map(make)
    setItems((prev) => [...its, ...prev])
    return its
  }, [setItems])
  const update = useCallback((id: string, patch: Partial<Item>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch, updatedAt: new Date().toISOString() } : it)))
  }, [setItems])
  const updateMany = useCallback((patches: { id: string; patch: Partial<Item> }[]) => {
    const by = new Map(patches.map((p) => [p.id, p.patch]))
    const now = new Date().toISOString()
    setItems((prev) => prev.map((it) => (by.has(it.id) ? { ...it, ...by.get(it.id), updatedAt: now } : it)))
  }, [setItems])
  const remove = useCallback((id: string) => {
    // 바로 빼지 않고 "지움" 표시만 (다른 기기에 아직 남은 것과 합쳐도 되살아나지 않게)
    const now = new Date().toISOString()
    setItems((prev) =>
      prev.map((it) =>
        it.id === id
          ? { id, floor: it.floor, section: it.section, title: '', body: '', deleted: true, createdAt: it.createdAt, updatedAt: now }
          : it.links?.includes(id)
            ? { ...it, links: it.links.filter((l) => l !== id), updatedAt: now }
            : it,
      ),
    )
  }, [setItems])
  const review = useCallback((id: string, level: Level) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it
        const step = level === '모름' ? 0 : level === '헷갈림' ? (it.review?.step ?? 0) : Math.min((it.review?.step ?? 0) + 1, STEPS.length - 1)
        return { ...it, review: { step, level, next: addDays(today(), STEPS[step]) }, updatedAt: new Date().toISOString() }
      }),
    )
  }, [setItems])

  // 로그인하면 이 기기에만 있던 파일도 계정에 올림 (다른 기기에서 열 수 있게)
  const { uid: me } = useSaveState()
  const unsent = useMemo(() => {
    const ids = new Map<string, FileMeta>()
    for (const it of items) for (const f of [...(it.files ?? []), ...(it.versions ?? []).flatMap((v) => v.files ?? [])]) if (!f.owner) ids.set(f.id, f)
    return [...ids.values()]
  }, [items])
  useEffect(() => {
    if (!me || !unsent.length) return
    let stop = false
    void (async () => {
      const done = new Map<string, FileMeta>()
      for (const f of unsent) {
        if (stop) return
        const up = await uploadLocalFile(f)
        if (up) done.set(f.id, up)
      }
      if (stop || !done.size) return
      const fix = (fs?: FileMeta[]) => fs?.map((f) => done.get(f.id) ?? f)
      setItems((prev) => prev.map((it) => (it.files?.some((f) => done.has(f.id)) || it.versions?.some((v) => v.files?.some((f) => done.has(f.id))) ? { ...it, files: fix(it.files), versions: it.versions?.map((v) => ({ ...v, files: fix(v.files) })), updatedAt: new Date().toISOString() } : it)))
    })()
    return () => {
      stop = true
    }
  }, [me, unsent, setItems])

  const value = useMemo(() => ({ items, settings, setSettings, add, addMany, update, updateMany, remove, review }), [items, settings, setSettings, add, addMany, update, updateMany, remove, review])
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>
}

