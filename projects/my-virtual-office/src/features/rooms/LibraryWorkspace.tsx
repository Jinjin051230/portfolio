import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { deleteFile, getFile, openFile, storeFiles, today, uid, useLocalState } from '../../lib/storage'
import type { FileMeta } from '../../lib/storage'
import { Section } from './common'

/* Library: 읽은 책 독서록 · ING / FINISH / WISH · 별점 · 한 줄 평 · 이미지 */

type Status = 'ing' | 'finish' | 'wish'
type Filter = 'all' | Status

const STATUS: Record<Status, { label: string; color: string }> = {
  ing: { label: 'ING', color: '#2B8A3E' },
  finish: { label: 'FINISH', color: '#2B5F5A' },
  wish: { label: 'WISH', color: '#D98E5B' },
}

interface Book {
  id: string
  title: string
  author: string
  status: Status
  rating: number
  oneLine: string
  started: string
  finished: string
  page: number | ''
  pages: number | ''
  review: string
  quotes: string
  cover: FileMeta | null
  images: FileMeta[]
  addedAt: string
}

/** IndexedDB에 저장된 이미지를 화면에 표시 */
function BlobImage({ meta, alt, className }: { meta: FileMeta; alt: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    let made: string | null = null
    void getFile(meta.id, meta.owner).then((blob) => {
      if (!live || !blob) return
      made = URL.createObjectURL(blob)
      setUrl(made)
    })
    return () => {
      live = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [meta.id])
  return url ? <img src={url} alt={alt} className={className} /> : <div className={`${className ?? ''} ws-img-loading`} />
}

function Stars({ value, onChange, size = 18 }: { value: number; onChange?: (v: number) => void; size?: number }) {
  return (
    <span className="ws-stars" style={{ fontSize: size }} role={onChange ? 'radiogroup' : undefined} aria-label={`별점 ${value}점`}>
      {[1, 2, 3, 4, 5].map((n) =>
        onChange ? (
          <button key={n} type="button" className={n <= value ? 'on' : ''} onClick={() => onChange(n === value ? 0 : n)} aria-label={`${n}점`}>
            ★
          </button>
        ) : (
          <span key={n} className={n <= value ? 'on' : ''}>
            ★
          </span>
        ),
      )}
    </span>
  )
}

function ImagePicker({ label, multiple, onAdd }: { label: string; multiple?: boolean; onAdd: (m: FileMeta[]) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <button type="button" className="ws-img-add" onClick={() => ref.current?.click()}>
        🖼️ {label}
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        multiple={multiple}
        hidden
        onChange={async (e) => {
          if (e.target.files?.length) onAdd(await storeFiles(e.target.files))
          e.target.value = ''
        }}
      />
    </>
  )
}

const SPINES = ['#2B5F5A', '#D98E5B', '#3B5BDB', '#B5651D', '#862E5C', '#5C6B2E']

export default function LibraryWorkspace({ accent }: { accent: string }) {
  const [books, setBooks] = useLocalState<Book[]>('mvo-library', () => [])
  const [filter, setFilter] = useState<Filter>('all')
  const [openId, setOpenId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [status, setStatus] = useState<Status>('ing')

  const update = (id: string, p: Partial<Book>) => setBooks(books.map((b) => (b.id === id ? { ...b, ...p } : b)))
  const setBookStatus = (b: Book, s: Status) =>
    update(b.id, {
      status: s,
      started: s === 'ing' && !b.started ? today() : b.started,
      finished: s === 'finish' && !b.finished ? today() : b.finished,
    })

  const add = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    const b: Book = {
      id: uid(),
      title: title.trim(),
      author: author.trim(),
      status,
      rating: 0,
      oneLine: '',
      started: status === 'ing' ? today() : '',
      finished: status === 'finish' ? today() : '',
      page: '',
      pages: '',
      review: '',
      quotes: '',
      cover: null,
      images: [],
      addedAt: new Date().toISOString(),
    }
    setBooks([b, ...books])
    setTitle('')
    setAuthor('')
  }

  const year = today().slice(0, 4)
  const finishedThisYear = books.filter((b) => b.status === 'finish' && b.finished.startsWith(year)).length
  const rated = books.filter((b) => b.rating > 0)
  const avg = rated.length ? (rated.reduce((s, b) => s + b.rating, 0) / rated.length).toFixed(1) : '–'
  const shown = filter === 'all' ? books : books.filter((b) => b.status === filter)
  const open = books.find((b) => b.id === openId)

  /* ---------- 독서록 상세 ---------- */
  if (open) {
    const pct = open.pages ? Math.min(100, (Number(open.page || 0) / Number(open.pages)) * 100) : 0
    return (
      <div className="ws-book-detail" style={{ ['--c' as string]: accent }}>
        <button className="ws-back" onClick={() => setOpenId(null)}>
          ← 책 목록
        </button>
        <div className="ws-book-hero">
          <div className="ws-cover-big">
            {open.cover ? (
              <BlobImage meta={open.cover} alt={`${open.title} 표지`} className="ws-cover-img" />
            ) : (
              <div className="ws-cover-blank" style={{ background: SPINES[books.indexOf(open) % SPINES.length] }}>
                {open.title}
              </div>
            )}
            <ImagePicker
              label={open.cover ? '표지 바꾸기' : '표지 넣기'}
              onAdd={(m) => {
                if (open.cover) void deleteFile(open.cover.id, open.cover.owner)
                update(open.id, { cover: m[0] ?? null })
              }}
            />
          </div>
          <div className="ws-book-meta">
            <input className="ws-title-input" value={open.title} onChange={(e) => update(open.id, { title: e.target.value })} aria-label="책 제목" />
            <input className="ws-author-input" value={open.author} placeholder="저자" onChange={(e) => update(open.id, { author: e.target.value })} />
            <div className="ws-status-switch">
              {(Object.keys(STATUS) as Status[]).map((s) => (
                <button key={s} className={open.status === s ? 'on' : ''} style={{ ['--s' as string]: STATUS[s].color }} onClick={() => setBookStatus(open, s)}>
                  {STATUS[s].label}
                </button>
              ))}
            </div>
            <Stars value={open.rating} onChange={(rating) => update(open.id, { rating })} size={26} />
            <input className="ws-oneline" value={open.oneLine} placeholder="한 줄 평" onChange={(e) => update(open.id, { oneLine: e.target.value })} />
          </div>
        </div>

        <div className="ws-inline-form" style={{ marginBottom: 12 }}>
          <label className="ws-until">
            시작
            <input type="date" value={open.started} onChange={(e) => update(open.id, { started: e.target.value })} />
          </label>
          <label className="ws-until">
            완독
            <input type="date" value={open.finished} onChange={(e) => update(open.id, { finished: e.target.value })} />
          </label>
        </div>

        {open.status === 'ing' && (
          <Section title="읽는 중" hint={open.pages ? `${pct.toFixed(0)}%` : undefined}>
            <div className="ws-progress" style={{ ['--c' as string]: STATUS.ing.color, height: 10 }}>
              <i style={{ width: `${pct}%` }} />
            </div>
            <label className="ws-until" style={{ marginTop: 8 }}>
              <input type="number" min={0} value={open.page} onChange={(e) => update(open.id, { page: e.target.value === '' ? '' : Number(e.target.value) })} />/
              <input type="number" min={1} value={open.pages} onChange={(e) => update(open.id, { pages: e.target.value === '' ? '' : Number(e.target.value) })} />
              쪽
            </label>
          </Section>
        )}

        <Section title="독서록">
          <textarea className="ws-textarea ws-review" rows={9} value={open.review} placeholder="읽으면서 든 생각, 줄거리, 나에게 남은 것" onChange={(e) => update(open.id, { review: e.target.value })} />
        </Section>
        <Section title="기억하고 싶은 문장">
          <textarea className="ws-textarea ws-scripture" rows={4} value={open.quotes} placeholder="“…” (p. 123)" onChange={(e) => update(open.id, { quotes: e.target.value })} />
        </Section>
        <Section title="이미지" hint="밑줄 친 페이지 · 사진 · 그림">
          <div className="ws-gallery">
            {open.images.map((m) => (
              <figure key={m.id}>
                <button type="button" onClick={() => void openFile(m)} aria-label="크게 보기">
                  <BlobImage meta={m} alt={m.name} className="ws-thumb" />
                </button>
                <button
                  className="ws-x"
                  aria-label="이미지 삭제"
                  onClick={() => {
                    void deleteFile(m.id, m.owner)
                    update(open.id, { images: open.images.filter((x) => x.id !== m.id) })
                  }}
                >
                  ×
                </button>
              </figure>
            ))}
            <ImagePicker label="이미지 넣기" multiple onAdd={(m) => update(open.id, { images: [...open.images, ...m] })} />
          </div>
        </Section>
        <button
          className="ws-danger ws-delete-book"
          onClick={() => {
            if (confirm(`'${open.title}'을(를) 삭제할까요?`)) {
              ;[open.cover, ...open.images].forEach((m) => m && void deleteFile(m.id, m.owner))
              setBooks(books.filter((b) => b.id !== open.id))
              setOpenId(null)
            }
          }}
        >
          책 삭제
        </button>
      </div>
    )
  }

  /* ---------- 책 목록 ---------- */
  return (
    <>
      <div className="ws-stats" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        <div>
          <strong>{finishedThisYear}</strong>
          <span>{year} 완독</span>
        </div>
        <div>
          <strong>{books.filter((b) => b.status === 'ing').length}</strong>
          <span>읽는 중</span>
        </div>
        <div>
          <strong>★ {avg}</strong>
          <span>평균 별점</span>
        </div>
      </div>

      <div className="ws-filter">
        {(['all', 'ing', 'finish', 'wish'] as Filter[]).map((f) => (
          <button key={f} className={filter === f ? 'on' : ''} style={{ ['--s' as string]: f === 'all' ? accent : STATUS[f].color }} onClick={() => setFilter(f)}>
            {f === 'all' ? '전체' : STATUS[f].label} <b>{f === 'all' ? books.length : books.filter((b) => b.status === f).length}</b>
          </button>
        ))}
      </div>

      <ul className="ws-books">
        {shown.length === 0 && <li className="ws-empty">아직 책이 없어요</li>}
        {shown.map((b) => (
          <li key={b.id}>
            <button className="ws-book" onClick={() => setOpenId(b.id)}>
              {b.cover ? (
                <BlobImage meta={b.cover} alt="" className="ws-cover-sm" />
              ) : (
                <span className="ws-cover-sm ws-cover-blank" style={{ background: SPINES[books.indexOf(b) % SPINES.length] }} />
              )}
              <span className="ws-book-text">
                <span className="ws-book-top">
                  <span className="ws-badge" style={{ background: STATUS[b.status].color }}>
                    {STATUS[b.status].label}
                  </span>
                  <Stars value={b.rating} size={13} />
                </span>
                <strong>{b.title}</strong>
                <small>{b.oneLine || (b.author ? b.author : '한 줄 평을 남겨 보세요')}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <form onSubmit={add} className="ws-inline-form">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="책 제목" />
        <input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="저자" className="ws-short" />
        <select value={status} onChange={(e) => setStatus(e.target.value as Status)} className="ws-short">
          <option value="ing">ING</option>
          <option value="finish">FINISH</option>
          <option value="wish">WISH</option>
        </select>
        <button type="submit" style={{ background: accent }}>
          + 책
        </button>
      </form>
    </>
  )
}
