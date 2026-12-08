import { useState } from 'react'
import type { FormEvent } from 'react'
import { uid } from '../../lib/storage'

/*
 * Grade Calculator — 항목별 비중(%) + 받은 점수 / 만점 → 예상 성적 · 잃은 퍼센트
 *  현재 성적 = Σ(비중 × 그 항목 득점률) / 채점된 항목 비중 합
 *  잃은 %   = Σ 비중 × (채점된 만점 − 받은 점수) / 그 항목 전체 만점   (과목 전체 100% 기준)
 *  최대 가능 = 100 − 잃은 %
 */

export interface GradeItem {
  id: string
  name: string
  earned: number | null
  total: number
}
export interface GradeCategory {
  id: string
  name: string
  weight: number
  items: GradeItem[]
}
export interface GradeData {
  categories: GradeCategory[]
}

/** NJIT 기본 등급표 (필요하면 과목마다 다를 수 있음) */
export const SCALE: [number, string][] = [
  [90, 'A'],
  [85, 'B+'],
  [80, 'B'],
  [75, 'C+'],
  [70, 'C'],
  [60, 'D'],
  [0, 'F'],
]
export const letterOf = (pct: number) => (SCALE.find(([min]) => pct >= min) ?? SCALE[SCALE.length - 1])[1]

export function computeGrade(d: GradeData) {
  let weighted = 0
  let gradedWeight = 0
  let lost = 0
  const perCat = d.categories.map((c) => {
    const graded = c.items.filter((i) => i.earned !== null && i.total > 0)
    const earned = graded.reduce((s, i) => s + (i.earned ?? 0), 0)
    const gradedTotal = graded.reduce((s, i) => s + i.total, 0)
    const allTotal = c.items.reduce((s, i) => s + (i.total > 0 ? i.total : 0), 0)
    const pct = gradedTotal > 0 ? (earned / gradedTotal) * 100 : null
    const catLost = allTotal > 0 ? (c.weight * (gradedTotal - earned)) / allTotal : 0
    if (pct !== null) {
      weighted += c.weight * pct
      gradedWeight += c.weight
    }
    lost += catLost
    return { id: c.id, pct, lost: catLost, done: graded.length, count: c.items.length }
  })
  const current = gradedWeight > 0 ? weighted / gradedWeight : null
  const weightSum = d.categories.reduce((s, c) => s + c.weight, 0)
  return { current, lost, max: Math.max(0, weightSum - lost), weightSum, perCat }
}

const num = (v: string) => (v.trim() === '' ? null : Number(v))

export default function GradeCalculator({ data, onChange, accent }: { data: GradeData; onChange: (d: GradeData) => void; accent: string }) {
  const [catName, setCatName] = useState('')
  const [catWeight, setCatWeight] = useState('')
  const r = computeGrade(data)
  const setCat = (id: string, patch: Partial<GradeCategory>) => onChange({ categories: data.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)) })

  const addCat = (e: FormEvent) => {
    e.preventDefault()
    const w = Number(catWeight)
    if (!catName.trim() || !(w > 0)) return
    onChange({ categories: [...data.categories, { id: uid(), name: catName.trim(), weight: w, items: [] }] })
    setCatName('')
    setCatWeight('')
  }

  return (
    <div className="gc">
      <div className="gc-summary">
        <div className="gc-big" style={{ background: accent }}>
          <span>예상 성적</span>
          <strong>{r.current === null ? '—' : letterOf(r.current)}</strong>
          <small>{r.current === null ? '점수를 넣어 주세요' : `${r.current.toFixed(1)}%`}</small>
        </div>
        <div>
          <span>잃은 퍼센트</span>
          <strong className="gc-lost">−{r.lost.toFixed(1)}%</strong>
          <small>과목 전체 100% 중</small>
        </div>
        <div>
          <span>최대 가능</span>
          <strong>{r.max.toFixed(1)}%</strong>
          <small>남은 걸 다 맞으면 {letterOf(r.max)}</small>
        </div>
      </div>
      {r.weightSum !== 100 && data.categories.length > 0 && <p className="gc-warn">비중 합이 {r.weightSum}%예요 (100%가 되도록 맞춰 주세요)</p>}

      {data.categories.map((c) => {
        const pc = r.perCat.find((p) => p.id === c.id)
        return (
          <div key={c.id} className="gc-cat">
            <div className="gc-cat-head">
              <input className="gc-name" value={c.name} onChange={(e) => setCat(c.id, { name: e.target.value })} />
              <label>
                <input type="number" min={0} max={100} value={c.weight} onChange={(e) => setCat(c.id, { weight: Number(e.target.value) || 0 })} />%
              </label>
              <span className="gc-cat-pct">{pc?.pct === null || pc?.pct === undefined ? '—' : `${pc.pct.toFixed(1)}%`}</span>
              <span className="gc-cat-lost">−{(pc?.lost ?? 0).toFixed(1)}%</span>
              <button className="ws-danger" onClick={() => onChange({ categories: data.categories.filter((x) => x.id !== c.id) })} aria-label="항목 삭제">
                ×
              </button>
            </div>
            {c.items.map((i) => (
              <div key={i.id} className="gc-item">
                <input value={i.name} onChange={(e) => setCat(c.id, { items: c.items.map((x) => (x.id === i.id ? { ...x, name: e.target.value } : x)) })} />
                <input
                  type="number"
                  placeholder="받은 점수"
                  value={i.earned ?? ''}
                  onChange={(e) => setCat(c.id, { items: c.items.map((x) => (x.id === i.id ? { ...x, earned: num(e.target.value) } : x)) })}
                />
                <span>/</span>
                <input
                  type="number"
                  placeholder="만점"
                  value={i.total || ''}
                  onChange={(e) => setCat(c.id, { items: c.items.map((x) => (x.id === i.id ? { ...x, total: Number(e.target.value) || 0 } : x)) })}
                />
                <button onClick={() => setCat(c.id, { items: c.items.filter((x) => x.id !== i.id) })} aria-label="삭제">
                  ×
                </button>
              </div>
            ))}
            <button className="gc-add-item" onClick={() => setCat(c.id, { items: [...c.items, { id: uid(), name: `${c.name} ${c.items.length + 1}`, earned: null, total: 100 }] })}>
              + 점수 추가
            </button>
          </div>
        )
      })}

      <form className="ws-inline-form" onSubmit={addCat}>
        <input value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="항목 (예: Homework, Midterm, Final)" />
        <input value={catWeight} onChange={(e) => setCatWeight(e.target.value)} placeholder="비중 %" type="number" className="ws-short" />
        <button type="submit" style={{ background: accent }}>
          + 항목
        </button>
      </form>
      <p className="ws-note">
        등급표: {SCALE.map(([m, l]) => `${l} ${m}+`).join(' · ')} — 받은 점수를 비워 두면 아직 채점 안 된 걸로 계산해요.
      </p>
    </div>
  )
}
