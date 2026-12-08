import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNotices } from './noticesStore'

/*
 * Lounge 공지사항 — 소유자만 쓰고 고칠 수 있고, 들어온 모든 사람(캐릭터 · 유령)이 봄
 * 서버 연결 후: notices 테이블, 쓰기는 소유자만 RLS, 읽기는 Lounge에 들어올 수 있는 모두
 */


const fmt = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`
}

export default function LoungeNotices({ canWrite, accent }: { canWrite: boolean; accent: string }) {
  const { notices, add, update, remove, legacy, importLegacy } = useNotices()
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [writing, setWriting] = useState(false)
  const [open, setOpen] = useState<string | null>(null)

  const sorted = [...notices].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at.localeCompare(a.at))

  const reset = () => {
    setTitle('')
    setBody('')
    setEditing(null)
    setWriting(false)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    if (editing) update(editing, { title: title.trim(), body })
    else add(title.trim(), body)
    reset()
  }

  return (
    <section className="lounge-notices">
      <div className="ln-head">
        <strong>📢 공지사항</strong>
        {canWrite && !writing && (
          <button type="button" style={{ background: accent }} onClick={() => setWriting(true)}>
            + 공지 쓰기
          </button>
        )}
      </div>

      {canWrite && writing && (
        <form className="ln-form" onSubmit={submit}>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="제목" autoFocus />
          <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="모든 방문자에게 보여줄 내용" rows={4} />
          <div className="ln-form-actions">
            <button type="button" onClick={reset}>
              취소
            </button>
            <button type="submit" style={{ background: accent, color: '#fff' }}>
              {editing ? '수정하기' : '올리기'}
            </button>
          </div>
        </form>
      )}

      {canWrite && legacy.length > 0 && (
        <div className="ln-import">
          <span>💾 맥 서버에 예전 공지 {legacy.length}개가 있어요</span>
          <button type="button" onClick={() => void importLegacy()}>
            가져오기
          </button>
        </div>
      )}
      {sorted.length === 0 && <p className="ln-empty">{canWrite ? '아직 공지가 없어요. 들어오는 모든 사람에게 보여줄 공지를 써 보세요.' : '아직 공지가 없어요.'}</p>}
      <ul className="ln-list">
        {sorted.map((n) => (
          <li key={n.id} className={n.pinned ? 'pinned' : ''}>
            <button type="button" className="ln-title" onClick={() => setOpen(open === n.id ? null : n.id)} aria-expanded={open === n.id}>
              {n.pinned && <span className="ln-pin">📌</span>}
              <b>{n.title}</b>
              <small>{fmt(n.at)}</small>
            </button>
            {(open === n.id || n.pinned) && n.body && <p className="ln-body">{n.body}</p>}
            {canWrite && (
              <div className="ln-tools">
                <button type="button" onClick={() => update(n.id, { pinned: !n.pinned })}>
                  {n.pinned ? '고정 해제' : '상단 고정'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(n.id)
                    setTitle(n.title)
                    setBody(n.body)
                    setWriting(true)
                  }}
                >
                  수정
                </button>
                <button type="button" className="ws-danger" onClick={() => remove(n.id)}>
                  삭제
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
