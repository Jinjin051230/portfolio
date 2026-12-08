import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { uid, useLocalState } from '../../lib/storage'

/*
 * Lounge 공지 저장소
 * - Supabase 연결 시: notices 표 (모두 읽기 · 소유자만 쓰기, 실시간)
 * - 아니면: 예전처럼 mvo-notices (이 컴퓨터 개발 서버 공유)
 */

export interface Notice {
  id: string
  title: string
  body: string
  pinned: boolean
  at: string
}

type Row = { id: string; title: string; body: string; pinned: boolean; created_at: string }
const fromRow = (r: Row): Notice => ({ id: r.id, title: r.title, body: r.body, pinned: r.pinned, at: r.created_at })

export function useNotices() {
  const [local, setLocal] = useLocalState<Notice[]>('mvo-notices', () => [])
  const [cloud, setCloud] = useState<Notice[]>([])

  const load = useCallback(async () => {
    if (!supabase) return
    const { data } = await supabase.from('notices').select('*').order('created_at', { ascending: false })
    setCloud(((data as Row[] | null) ?? []).map(fromRow))
  }, [])

  useEffect(() => {
    if (!supabase) return
    void load()
    const ch = supabase
      .channel(`notices-${uid()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notices' }, () => void load())
      .subscribe()
    return () => {
      void supabase!.removeChannel(ch)
    }
  }, [load])

  if (!supabase) {
    return {
      notices: local,
      add: (title: string, body: string) => setLocal((ns) => [{ id: uid(), title, body, pinned: false, at: new Date().toISOString() }, ...ns]),
      update: (id: string, p: Partial<Notice>) => setLocal((ns) => ns.map((n) => (n.id === id ? { ...n, ...p } : n))),
      remove: (id: string) => setLocal((ns) => ns.filter((n) => n.id !== id)),
      /** 예전(맥 서버) 공지 — 클라우드에서만 의미 있음 */
      legacy: [] as Notice[],
      importLegacy: async () => {},
    }
  }

  const db = supabase
  const after = () => void load()
  return {
    notices: cloud,
    add: (title: string, body: string) => void db.from('notices').insert({ title, body }).then(after),
    update: (id: string, p: Partial<Notice>) => {
      const patch: Record<string, unknown> = {}
      if (p.title !== undefined) patch.title = p.title
      if (p.body !== undefined) patch.body = p.body
      if (p.pinned !== undefined) patch.pinned = p.pinned
      void db.from('notices').update(patch).eq('id', id).then(after)
    },
    remove: (id: string) => void db.from('notices').delete().eq('id', id).then(after),
    // 맥 개발 서버에 있던 예전 공지 (아직 안 옮긴 것만)
    legacy: local.filter((l) => !cloud.some((c) => c.title === l.title && c.body === l.body)),
    importLegacy: async () => {
      const rows = local
        .filter((l) => !cloud.some((c) => c.title === l.title && c.body === l.body))
        .map((l) => ({ title: l.title, body: l.body, pinned: l.pinned, created_at: l.at }))
      if (rows.length) await db.from('notices').insert(rows)
      after()
    },
  }
}
