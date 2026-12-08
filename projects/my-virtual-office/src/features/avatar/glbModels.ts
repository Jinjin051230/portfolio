import { useEffect, useState } from 'react'

/*
 * 3D 모델 캐릭터 목록 (public/models/manifest.json — `npm run models` 로 만듦)
 * 각 캐릭터: 모델 파일 + 동작 파일(걷기 · 앉기 · 손 흔들기 …)
 */

export type ModelAnim = 'idle' | 'walk' | 'run' | 'sit' | 'wave' | 'dance' | 'jump' | 'lie' | 'cheer' | 'bow'

export interface ModelEntry {
  id: string
  label: string
  model: string
  anims: Partial<Record<ModelAnim, string>>
  thumb: string | null
  /** 모델이 다른 방향을 보고 있으면 돌려서 맞춤 (라디안) */
  rotationY: number
  /** 화면 속 키 (기본 1.45 — 다른 캐릭터와 비슷하게) */
  height: number
}

let cache: ModelEntry[] | null = null
let loading: Promise<ModelEntry[]> | null = null

function load() {
  if (!loading)
    loading = fetch('/models/manifest.json')
      .then((r) => (r.ok ? (r.json() as Promise<ModelEntry[]>) : []))
      .catch(() => [] as ModelEntry[])
      .then((list) => (cache = Array.isArray(list) ? list : []))
  return loading
}

export function useModelList(): ModelEntry[] {
  const [list, setList] = useState<ModelEntry[]>(cache ?? [])
  useEffect(() => {
    let alive = true
    void load().then((l) => alive && setList(l))
    return () => {
      alive = false
    }
  }, [])
  return list
}

export function useModelEntry(id: string): ModelEntry | null | undefined {
  const list = useModelList()
  if (!id) return null
  if (!cache) return undefined // 아직 목록을 불러오는 중
  return list.find((m) => m.id === id) ?? null
}
