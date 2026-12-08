import { useMemo, useState } from 'react'
import { today } from '../../lib/storage'
import { addDays, useLibrary, type NewItem } from '../store'
import type { WordEntry } from '../wordImport'

/*
 * 단어 여러 개 한 번에 3F 단어장에 더하기 (파일 · 긴 목록)
 * 단어장은 하나 — 파일마다 따로 보지 않고, 아직 없는 단어만 더함 (이미 있는 단어는 빈 칸만 채움)
 * 저장 전에 개수 · 예시를 보여 주고 허락받음.
 * 외우기는 하루에 N개씩 나눠서 시작 (2000개가 하루에 몰리지 않게)
 */

const PACES = [10, 20, 30, 50, 100]
const LABEL: Record<string, string> = { ko: '뜻', en: '영어 뜻', syn: '동의어', usage: '쓰는 상황', examples: '예문', pron: '발음', ant: '반의어', pattern: '문장 구성' }

const fileTitle = (fileName: string) =>
  fileName
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim()

export function WordImport({ words, source, onDone }: { words: WordEntry[]; source: string; onDone: (msg: string) => void }) {
  const { items, addMany, updateMany } = useLibrary()
  const [pace, setPace] = useState(30)
  const [busy, setBusy] = useState(false)

  const existing = useMemo(() => new Map(items.filter((it) => it.floor === '3F' && it.section === 'words').map((it) => [it.title.trim().toLowerCase(), it])), [items])
  // 파일 안에서 겹친 단어도 한 번만
  const fresh = useMemo(() => {
    const seen = new Set<string>()
    return words.filter((w) => {
      const k = w.word.trim().toLowerCase()
      if (!k || existing.has(k) || seen.has(k)) return false
      seen.add(k)
      return true
    })
  }, [words, existing])
  const fills = useMemo(
    () =>
      words.filter((w) => {
        const it = existing.get(w.word.toLowerCase())
        return it && Object.entries(w.fields).some(([k, v]) => v && !it.fields?.[k]?.trim())
      }).length,
    [words, existing],
  )
  const dup = words.length - fresh.length
  const levels = useMemo(() => {
    const c: Record<string, number> = {}
    fresh.forEach((w) => w.level && (c[w.level] = (c[w.level] ?? 0) + 1))
    return Object.entries(c).sort()
  }, [fresh])
  const days = Math.ceil(fresh.length / pace)
  const sample = fresh.slice(0, 4)

  const save = () => {
    setBusy(true)
    const t = today()
    const from = fileTitle(source)
    const news: NewItem[] = fresh.map((w, i) => ({
      floor: '3F',
      section: 'words',
      title: w.word,
      body: '',
      fields: { ...w.fields, from: `${from}${w.level ? ` · ${w.level}` : ''}`, ...(w.pos ? { pos: w.pos } : {}) },
      ...(w.level ? { tags: [w.level] } : {}),
      // 하루에 pace 개씩 외우기 시작
      review: { next: addDays(t, Math.floor(i / pace)), step: 0 },
    }))
    // 파일 순서 그대로 (목록 맨 앞에 붙음)
    addMany(news)
    // 이미 있는 단어: 비어 있는 칸만 채움
    const patches = words
      .filter((w) => existing.has(w.word.toLowerCase()))
      .map((w) => {
        const it = existing.get(w.word.toLowerCase())!
        const add = Object.fromEntries(Object.entries(w.fields).filter(([k, v]) => v && !it.fields?.[k]?.trim()))
        return Object.keys(add).length ? { id: it.id, patch: { fields: { ...it.fields, ...add } } } : null
      })
      .filter((x): x is NonNullable<typeof x> => !!x)
    if (patches.length) updateMany(patches)
    onDone(
      fresh.length
        ? `새 단어 ${fresh.length.toLocaleString()}개를 단어장에 더했어요${patches.length ? ` · 이미 있던 ${patches.length}개는 빈 칸을 채웠어요` : ''}. 외우기는 오늘부터 하루 ${pace}개씩 열려요.`
        : `새 단어는 없었어요${patches.length ? ` · 이미 있던 ${patches.length}개의 빈 칸을 채웠어요` : ''}.`,
    )
  }

  return (
    <div className="lw-proposal recap wi">
      <small className="lw-why">
        "{source}"에서 단어 {words.length.toLocaleString()}개를 찾았어요. 그중 단어장에 없는 <b>새 단어 {fresh.length.toLocaleString()}개</b>
        {levels.length ? ` (${levels.map(([l, n]) => `${l} ${n}`).join(' · ')})` : ''}만 더할까요?
        {dup > 0 && ` 이미 있는 ${dup.toLocaleString()}개는 건너뛰어요${fills ? ` (그중 ${fills}개는 비어 있는 칸만 채움)` : ''}.`}
      </small>
      {!!sample.length && (
        <ul className="wi-sample">
          {sample.map((w) => (
            <li key={w.word}>
              <b>{w.word}</b> {w.pos && <small>{w.pos}</small>} {w.level && <span className="pl-kind">{w.level}</span>}
              <small className="lw-pre-wrap">
                {Object.entries(w.fields)
                  .slice(0, 3)
                  .map(([k, v]) => `${LABEL[k] ?? k}: ${v.split('\n')[0]}`)
                  .join('  ·  ')}
              </small>
            </li>
          ))}
          {fresh.length > sample.length && <li className="wi-more">… 그리고 새 단어 {(fresh.length - sample.length).toLocaleString()}개</li>}
        </ul>
      )}
      <div className="wi-opts">
        <div className="lw-field">
          <span>외우기 — 하루에</span>
          <div className="lw-seg small">
            {PACES.map((p) => (
              <button type="button" key={p} className={pace === p ? 'on' : ''} onClick={() => setPace(p)}>
                {p}개
              </button>
            ))}
          </div>
        </div>
      </div>
      <small className="lw-note">{fresh.length ? `하루 ${pace}개씩이면 ${days}일 동안 새 카드가 열려요.` : '이 파일의 단어는 모두 단어장에 이미 있어요.'}</small>
      <div className="lw-actions">
        <button className="lw-btn" disabled={busy || (!fresh.length && !fills)} onClick={save}>
          {fresh.length ? `새 단어 ${fresh.length.toLocaleString()}개 더하기` : `빈 칸 ${fills}개 채우기`}
        </button>
        <button className="lw-btn ghost" disabled={busy} onClick={() => onDone('취소했어요. 아무것도 저장하지 않았습니다.')}>
          버리기
        </button>
      </div>
    </div>
  )
}
