import { useState } from 'react'
import type { FormEvent } from 'react'
import { today, uid, useLocalState } from '../../lib/storage'
import type { FileMeta } from '../../lib/storage'
import { FileShelf, ItemList, Section } from './common'
import type { Item } from './common'

/* 여러 방에서 함께 쓰는 '카드 모음' 작업 공간
 * 방마다 필드 구성(config)만 다르게 줘서 논문 · 지원 현황 · 실험 · 회고 등을 관리 */

export type Field =
  | { key: string; label: string; type: 'text' | 'textarea' | 'url' | 'date' | 'number'; placeholder?: string; unit?: string }
  | OptionField
  | { key: string; label: string; type: 'checklist'; placeholder?: string; withDue?: boolean }
  | { key: string; label: string; type: 'files' }
  | { key: string; label: string; type: 'log'; placeholder?: string }

type OptionField = { key: string; label: string; type: 'stage' | 'select'; options: string[] }
type LogEntry = { id: string; text: string; date: string }
type Value = string | number | Item[] | FileMeta[] | LogEntry[]

export interface Entry {
  id: string
  title: string
  createdAt: string
  values: Record<string, Value>
}

export interface CollectionConfig {
  storageKey: string
  heading: string
  itemName: string
  titlePlaceholder: string
  /** 제목 대신 오늘 날짜로 새 항목 만들기 (회고 · 웰니스) */
  dateTitled?: boolean
  fields: Field[]
  cardMeta?: (e: Entry) => string
  summary?: (entries: Entry[]) => { label: string; value: string }[]
  seed?: () => Entry[]
}

const str = (v: Value | undefined) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '')
const arr = <T,>(v: Value | undefined) => (Array.isArray(v) ? (v as T[]) : [])
export const num = (v: Value | undefined) => (typeof v === 'number' ? v : Number(v) || 0)
export const get = (e: Entry, key: string) => e.values[key]

export default function CollectionWorkspace({ config, accent }: { config: CollectionConfig; accent: string }) {
  const [entries, setEntries] = useLocalState<Entry[]>(config.storageKey, () => config.seed?.() ?? [])
  const [openId, setOpenId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [logDraft, setLogDraft] = useState('')

  const stageField = config.fields.find((f) => f.type === 'stage') as OptionField | undefined

  const add = (e: FormEvent) => {
    e.preventDefault()
    const t = config.dateTitled ? title.trim() || today() : title.trim()
    if (!t) return
    const values: Record<string, Value> = {}
    if (stageField) values[stageField.key] = stageField.options[0]
    if (config.dateTitled) values.date = today()
    const entry: Entry = { id: uid(), title: t, createdAt: new Date().toISOString(), values }
    setEntries([entry, ...entries])
    setOpenId(entry.id)
    setTitle('')
  }
  const setValue = (id: string, key: string, v: Value) => setEntries(entries.map((x) => (x.id === id ? { ...x, values: { ...x.values, [key]: v } } : x)))
  const setTitleOf = (id: string, t: string) => setEntries(entries.map((x) => (x.id === id ? { ...x, title: t } : x)))
  const open = entries.find((e) => e.id === openId)
  const summary = config.summary?.(entries)

  return (
    <>
      {summary && summary.length > 0 && (
        <div className="ws-stats" style={{ gridTemplateColumns: `repeat(${summary.length}, 1fr)` }}>
          {summary.map((s) => (
            <div key={s.label}>
              <strong>{s.value}</strong>
              <span>{s.label}</span>
            </div>
          ))}
        </div>
      )}

      <Section title={config.heading} hint={`${entries.length}개`}>
        {stageField && entries.length > 0 && (
          <div className="ws-stage-count">
            {stageField.options.map((o) => (
              <span key={o}>
                {o} <b>{entries.filter((e) => str(e.values[stageField.key]) === o).length}</b>
              </span>
            ))}
          </div>
        )}
        <div className="ws-cards">
          {entries.map((e) => (
            <button key={e.id} className={`ws-card${openId === e.id ? ' on' : ''}`} style={{ ['--c' as string]: accent }} onClick={() => setOpenId(openId === e.id ? null : e.id)}>
              {stageField && <span className="ws-card-code">{str(e.values[stageField.key])}</span>}
              <strong>{e.title}</strong>
              {config.cardMeta && <small>{config.cardMeta(e)}</small>}
            </button>
          ))}
        </div>
        <form onSubmit={add} className="ws-inline-form">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={config.dateTitled ? `${today()} (비워 두면 오늘 날짜)` : config.titlePlaceholder} />
          <button type="submit" style={{ background: accent }}>
            + {config.itemName}
          </button>
        </form>
      </Section>

      {open && (
        <div className="ws-detail" style={{ ['--c' as string]: accent }}>
          <div className="ws-detail-head">
            <input className="ws-title-input" value={open.title} onChange={(e) => setTitleOf(open.id, e.target.value)} aria-label="제목" />
            <button
              className="ws-danger"
              onClick={() => {
                if (confirm(`'${open.title}'을(를) 삭제할까요?`)) {
                  setEntries(entries.filter((x) => x.id !== open.id))
                  setOpenId(null)
                }
              }}
            >
              삭제
            </button>
          </div>
          {config.fields.map((f) => {
            const v = open.values[f.key]
            switch (f.type) {
              case 'stage':
                return (
                  <div key={f.key} className="ws-stages">
                    {f.options.map((o, i) => (
                      <button key={o} className={i <= f.options.indexOf(str(v)) ? 'on' : ''} onClick={() => setValue(open.id, f.key, o)}>
                        {o}
                      </button>
                    ))}
                  </div>
                )
              case 'select':
                return (
                  <Section key={f.key} title={f.label}>
                    <div className="ws-seg wrap">
                      {f.options.map((o) => (
                        <button key={o} type="button" className={str(v) === o ? 'on' : ''} onClick={() => setValue(open.id, f.key, o)}>
                          {o}
                        </button>
                      ))}
                    </div>
                  </Section>
                )
              case 'textarea':
                return (
                  <Section key={f.key} title={f.label}>
                    <textarea className="ws-textarea" rows={3} value={str(v)} placeholder={f.placeholder} onChange={(e) => setValue(open.id, f.key, e.target.value)} />
                  </Section>
                )
              case 'text':
              case 'date':
              case 'number':
              case 'url':
                return (
                  <Section key={f.key} title={f.label} hint={f.unit}>
                    <div className="ws-inline-form" style={{ marginTop: 0 }}>
                      <input
                        type={f.type === 'url' ? 'url' : f.type}
                        value={str(v)}
                        placeholder={f.placeholder}
                        step={f.type === 'number' ? 'any' : undefined}
                        onChange={(e) => setValue(open.id, f.key, f.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)}
                      />
                      {f.type === 'url' && str(v) && (
                        <a className="ws-link-btn" href={/^https?:\/\//.test(str(v)) ? str(v) : `https://${str(v)}`} target="_blank" rel="noopener noreferrer">
                          열기 ↗
                        </a>
                      )}
                    </div>
                  </Section>
                )
              case 'checklist':
                return (
                  <Section key={f.key} title={f.label}>
                    <ItemList items={arr<Item>(v)} onChange={(items) => setValue(open.id, f.key, items)} placeholder={f.placeholder ?? '추가'} withDue={f.withDue} />
                  </Section>
                )
              case 'files':
                return (
                  <Section key={f.key} title={f.label}>
                    <FileShelf files={arr<FileMeta>(v)} onChange={(files) => setValue(open.id, f.key, files)} />
                  </Section>
                )
              case 'log': {
                const logs = arr<LogEntry>(v)
                return (
                  <Section key={f.key} title={f.label}>
                    <ul className="ws-log">
                      {logs.map((l) => (
                        <li key={l.id}>
                          <time>{l.date.slice(5)}</time> {l.text}
                        </li>
                      ))}
                    </ul>
                    <form
                      className="ws-inline-form"
                      onSubmit={(e) => {
                        e.preventDefault()
                        if (!logDraft.trim()) return
                        setValue(open.id, f.key, [{ id: uid(), text: logDraft.trim(), date: today() }, ...logs])
                        setLogDraft('')
                      }}
                    >
                      <input value={logDraft} onChange={(e) => setLogDraft(e.target.value)} placeholder={f.placeholder ?? '기록 추가'} />
                      <button type="submit">기록</button>
                    </form>
                  </Section>
                )
              }
            }
          })}
        </div>
      )}
    </>
  )
}
