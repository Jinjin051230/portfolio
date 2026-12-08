import { useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { deleteFile, formatSize, openFile, storeFiles, uid } from '../../lib/storage'
import type { FileMeta } from '../../lib/storage'

/* 모든 방에서 함께 쓰는 작은 부품들 */

export interface Item {
  id: string
  text: string
  done: boolean
  due?: string
}

export interface Post {
  id: string
  kind: 'status' | 'note'
  text: string
  at: string
}

export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="ws-section">
      <div className="ws-section-head">
        <h4>{title}</h4>
        {hint && <span>{hint}</span>}
      </div>
      {children}
    </section>
  )
}

/** 체크리스트 (마감일 선택 가능) */
export function ItemList({
  items,
  onChange,
  placeholder,
  withDue = false,
  checkable = true,
}: {
  items: Item[]
  onChange: (items: Item[]) => void
  placeholder: string
  withDue?: boolean
  checkable?: boolean
}) {
  const [text, setText] = useState('')
  const [due, setDue] = useState('')
  const add = (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    onChange([...items, { id: uid(), text: text.trim(), done: false, due: withDue && due ? due : undefined }])
    setText('')
    setDue('')
  }
  const sorted = withDue ? [...items].sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999')) : items
  return (
    <div className="ws-items">
      <ul>
        {sorted.map((it) => (
          <li key={it.id} className={it.done ? 'done' : ''}>
            {checkable && (
              <input
                type="checkbox"
                checked={it.done}
                aria-label={it.text}
                onChange={() => onChange(items.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))}
              />
            )}
            <span className="ws-item-text">{it.text}</span>
            {it.due && <DueChip due={it.due} done={it.done} />}
            <button className="ws-x" aria-label="삭제" onClick={() => onChange(items.filter((x) => x.id !== it.id))}>
              ×
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="ws-inline-form">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} />
        {withDue && <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="ws-date" />}
        <button type="submit">추가</button>
      </form>
    </div>
  )
}

export function DueChip({ due, done }: { due: string; done?: boolean }) {
  const days = Math.ceil((new Date(due).getTime() - new Date(new Date().toISOString().slice(0, 10)).getTime()) / 86400000)
  const cls = done ? 'ok' : days < 0 ? 'late' : days <= 3 ? 'soon' : ''
  const label = done ? due.slice(5) : days < 0 ? `${-days}일 지남` : days === 0 ? '오늘' : `D-${days}`
  return <span className={`ws-due ${cls}`}>{label}</span>
}

/** 현황 업데이트 · 메모 보드 */
export function Board({ posts, onChange }: { posts: Post[]; onChange: (p: Post[]) => void }) {
  const [text, setText] = useState('')
  const [kind, setKind] = useState<Post['kind']>('status')
  const add = (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    onChange([{ id: uid(), kind, text: text.trim(), at: new Date().toISOString() }, ...posts])
    setText('')
  }
  return (
    <div className="ws-board">
      <form onSubmit={add} className="ws-board-form">
        <div className="ws-seg">
          <button type="button" className={kind === 'status' ? 'on' : ''} onClick={() => setKind('status')}>
            현황 업데이트
          </button>
          <button type="button" className={kind === 'note' ? 'on' : ''} onClick={() => setKind('note')}>
            메모
          </button>
        </div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder="지금 상황이나 메모를 남겨 주세요" />
        <button type="submit">올리기</button>
      </form>
      {posts.length === 0 && <p className="ws-empty">아직 올린 글이 없어요</p>}
      <ul className="ws-posts">
        {posts.map((p) => (
          <li key={p.id} className={p.kind}>
            <div>
              <span className="ws-kind">{p.kind === 'status' ? '현황' : '메모'}</span>
              <time>{new Date(p.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time>
              <button className="ws-x" aria-label="삭제" onClick={() => onChange(posts.filter((x) => x.id !== p.id))}>
                ×
              </button>
            </div>
            <p>{p.text}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** 파일 업로드 · 목록 (브라우저 IndexedDB에 저장) */
export function FileShelf({
  files,
  onChange,
  label = '파일 업로드',
  accept,
}: {
  files: FileMeta[]
  onChange: (files: FileMeta[]) => void
  label?: string
  accept?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const upload = async (list: FileList | null) => {
    if (!list || !list.length) return
    setBusy(true)
    try {
      const metas = await storeFiles(list)
      onChange([...files, ...metas])
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="ws-files">
      <div
        className={`ws-drop${drag ? ' drag' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setDrag(true)
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDrag(false)
          void upload(e.dataTransfer.files)
        }}
      >
        <button type="button" onClick={() => input.current?.click()} disabled={busy}>
          {busy ? '저장 중…' : `📎 ${label}`}
        </button>
        <span>또는 여기로 끌어다 놓기</span>
        <input ref={input} type="file" multiple hidden accept={accept} onChange={(e) => void upload(e.target.files)} />
      </div>
      {files.length > 0 && (
        <ul>
          {files.map((f) => (
            <li key={f.id}>
              <button className="ws-file-name" onClick={() => void openFile(f)} title="열기">
                {iconFor(f)} {f.name}
              </button>
              <span>{formatSize(f.size)}</span>
              <button
                className="ws-x"
                aria-label="파일 삭제"
                onClick={() => {
                  void deleteFile(f.id, f.owner)
                  onChange(files.filter((x) => x.id !== f.id))
                }}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function iconFor(f: FileMeta) {
  if (f.type.includes('pdf')) return '📕'
  if (f.type.startsWith('image/')) return '🖼️'
  if (f.type.includes('sheet') || f.name.endsWith('.csv')) return '📊'
  if (f.type.includes('word') || f.name.endsWith('.docx')) return '📄'
  return '📁'
}

export function progressOf(items: Item[]) {
  if (!items.length) return 0
  return (items.filter((i) => i.done).length / items.length) * 100
}

export function Progress({ value, color }: { value: number; color: string }) {
  return (
    <div className="ws-progress" style={{ ['--c' as string]: color }}>
      <i style={{ width: `${value}%` }} />
    </div>
  )
}
