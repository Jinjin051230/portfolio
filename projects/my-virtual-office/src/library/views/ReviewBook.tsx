import { createContext, Fragment, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import type { FileMeta } from '../../lib/storage'
import type { ReviewBook, ReviewFigure } from '../ai'
import { findFile, pdfFigure } from '../pdfFigure'
import { safeSvg } from '../svgSafe'
import './review.css'

/*
 * 2F 복습 책 — 자료 내용을 정리한 복습 (주인의 "CS 332 Glossary" 페이지 구성을 따름)
 *   정리 노트 · 그림 노트 · Atlas · 용어 · 퀴즈
 *   본문에 나오는 용어는 밑줄 — 누르면 옆에 뜻 카드
 *   그림 노트: 자료 PDF 의 그림을 그대로(쪽 · 영역) + 자료의 설명, 자료에 없으면 사서가 그린 그림
 */

type Term = { en: string; ko: string; tag: string; def: string; meaning: string; example: string; tip: string; notation: string; short: string }
type Ctx = { open: (t: Term) => void; find: (name: string) => Term | undefined; re: RegExp | null; files: FileMeta[]; figures: ReviewFigure[]; zoom: (i: number) => void }
const C = createContext<Ctx | null>(null)
const useBook = () => useContext(C)!

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')

/** 용어 이름 → 다른 이름들 ("Page Table Entry (PTE)" → 그 자체 · Page Table Entry · PTE) */
function aliases(t: Term) {
  const out = new Set<string>()
  for (const raw of [t.en, t.ko]) {
    const s = raw.trim()
    if (!s) continue
    out.add(s)
    const m = s.match(/^(.*?)\s*\(([^)]+)\)\s*$/)
    if (m) {
      out.add(m[1].trim())
      m[2].split(/[,/·]/).forEach((x) => out.add(x.trim()))
    }
  }
  return [...out].filter((x) => x.length >= 2 && !/^\d+$/.test(x))
}

function useTerms(book: ReviewBook) {
  return useMemo(() => {
    const list: Term[] = book.terms.map((t) => ({ ...t, notation: '', short: '' }))
    const by = new Map<string, Term>()
    const put = (t: Term) => aliases(t).forEach((a) => by.has(norm(a)) || by.set(norm(a), t))
    list.forEach(put)
    for (const s of book.atlas.subjects)
      for (const k of s.keyTerms) {
        const hit = by.get(norm(k.en))
        if (hit) {
          if (!hit.notation && k.notation) hit.notation = k.notation
          if (!hit.short) hit.short = k.short
          continue
        }
        const t: Term = { en: k.en, ko: k.ko, tag: '', def: k.short, meaning: '', example: '', tip: k.tip, notation: k.notation, short: k.short }
        list.push(t)
        put(t)
      }
    const names = [...by.keys()].sort((a, b) => b.length - a.length)
    // 영어 이름은 단어 경계에서만, 한국어는 그대로
    const re = names.length ? new RegExp(names.map((n) => (/[a-z0-9]/i.test(n) ? `(?<![A-Za-z0-9])${esc(n)}(?![A-Za-z0-9])` : esc(n))).join('|'), 'gi') : null
    return { list, find: (n: string) => by.get(norm(n)), re }
  }, [book])
}

/** 글 속 용어 → 누르면 뜻 · [p12] → 쪽 표시 */
export function Linked({ text, once = true }: { text: string; once?: boolean }) {
  const { re, find, open } = useBook()
  const parts: ReactNode[] = []
  const seen = new Set<Term>()
  const pages = (s: string, k: string) =>
    s.split(/(\[p[\d\s,\-–~]+\])/g).map((p, i) =>
      /^\[p[\d\s,\-–~]+\]$/.test(p) ? (
        <span key={`${k}p${i}`} className="rb-pg">
          {p.slice(1, -1)}
        </span>
      ) : (
        <Fragment key={`${k}t${i}`}>{p}</Fragment>
      ),
    )
  if (!re) return <>{pages(text, 'a')}</>
  let last = 0
  for (const m of text.matchAll(re)) {
    const t = find(m[0])
    if (!t || (once && seen.has(t))) continue
    seen.add(t)
    parts.push(...pages(text.slice(last, m.index), `${m.index}`))
    parts.push(
      <button key={`k${m.index}`} className="rb-tl" onClick={() => open(t)} title={`${t.en} — ${t.ko}`}>
        {m[0]}
      </button>,
    )
    last = m.index! + m[0].length
  }
  parts.push(...pages(text.slice(last), 'end'))
  return <>{parts}</>
}

const TABS = [
  { k: 'notes', t: '강의 다시 보기' },
  { k: 'figs', t: '그림 노트' },
  { k: 'atlas', t: 'Atlas' },
  { k: 'terms', t: '용어' },
  { k: 'quiz', t: '퀴즈' },
] as const
type Tab = (typeof TABS)[number]['k']

export function ReviewBookView({ book, files, heading }: { book: ReviewBook; files: FileMeta[]; heading: string }) {
  const { list, find, re } = useTerms(book)
  const [tab, setTab] = useState<Tab>('notes')
  const [sel, setSel] = useState<Term | null>(null)
  const [zoomAt, setZoom] = useState<number | null>(null)
  const ctx: Ctx = { open: setSel, find, re, files, figures: book.figures, zoom: setZoom }
  const atlasName = book.atlas.name || 'Atlas'

  return (
    <C.Provider value={ctx}>
      <div className="rb">
        <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
          <defs>
            <marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" className="rb-mk" />
            </marker>
            <marker id="ahA" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" className="rb-mkA" />
            </marker>
          </defs>
        </svg>
        <header className="rb-top">
          <div className="rb-brand">
            <h2>{heading}</h2>
            <span>
              용어 {list.length} · 그림 {book.figures.length} · 주제 {book.atlas.subjects.length}
            </span>
          </div>
          <div className="rb-tabs" role="tablist">
            {TABS.map((x) => (
              <button key={x.k} role="tab" aria-selected={tab === x.k} onClick={() => setTab(x.k)}>
                {x.k === 'atlas' ? atlasName : x.t}
              </button>
            ))}
          </div>
        </header>
        <div className="rb-body">
          {tab === 'notes' && <Notes book={book} />}
          {tab === 'figs' && <Figs book={book} />}
          {tab === 'atlas' && <Atlas book={book} name={atlasName} onTab={setTab} />}
          {tab === 'terms' && <Terms list={list} />}
          {tab === 'quiz' && <Quiz book={book} />}
        </div>
        {sel && (
          <aside className="rb-panel" aria-live="polite">
            <div className="rb-panel-h">
              <span>용어</span>
              <button onClick={() => setSel(null)}>닫기 ✕</button>
            </div>
            <TermCard t={sel} />
          </aside>
        )}
        {zoomAt !== null && book.figures[zoomAt] && <Lightbox fig={book.figures[zoomAt]} onClose={() => setZoom(null)} />}
      </div>
    </C.Provider>
  )
}

/* ---------- 정리 노트 ---------- */

function Notes({ book }: { book: ReviewBook }) {
  return (
    <div className="rb-notes">
      {book.summary && (
        <section className="rb-note rb-note-key">
          <h4>오늘 수업 요약</h4>
          {book.summary.split('\n').filter(Boolean).map((l, i) => (
            <p key={i}>
              <Linked text={l} />
            </p>
          ))}
        </section>
      )}
      {book.sections.map((s, i) => (
        <section key={i} className="rb-sec">
          <div className="rb-sec-h">
            <h3>
              <span className="rb-num">{String(i + 1).padStart(2, '0')}</span> {s.heading}
              {s.ko && <small>{s.ko}</small>}
            </h3>
            {s.pages && <span className="rb-ref">{s.pages}</span>}
          </div>
          {s.fig !== undefined && book.figures[s.fig] && <SlideShot f={book.figures[s.fig]} i={s.fig} />}
          <ul className="rb-points">
            {s.points.map((p, j) => (
              <li key={j}>
                <Linked text={p} />
              </li>
            ))}
          </ul>
          {s.explain && (
            <div className="rb-explain">
              <span className="rb-lbl">풀어 보기</span>
              <p>
                <Linked text={s.explain} />
              </p>
            </div>
          )}
        </section>
      ))}
      {!book.sections.length && !book.summary && <p className="rb-empty">정리 노트가 비어 있어요.</p>}
    </div>
  )
}

/* ---------- 그림 노트 ---------- */

function Figs({ book }: { book: ReviewBook }) {
  if (!book.figures.length) return <p className="rb-empty">그림 노트가 비어 있어요.</p>
  return (
    <div className="rb-figs">
      <p className="rb-lead">자료 속 그림은 그 쪽에서 그대로 가져왔어요 (누르면 크게). 자료에 없는 것은 사서가 그린 그림이에요. 밑줄 친 용어를 누르면 뜻이 나와요.</p>
      {book.figures.map((f, i) => (
        <FigureCard key={i} f={f} i={i} />
      ))}
    </div>
  )
}

function FigureCard({ f, i }: { f: ReviewFigure; i: number }) {
  const { find, open } = useBook()
  return (
    <figure className="rb-fig" id={`rb-fig-${i}`}>
      <figcaption className="rb-fig-h">
        <span className="rb-num">{`F${i + 1}`}</span>
        <h3>
          <Linked text={f.title} />
        </h3>
        <span className="rb-src">{f.source === 'pdf' ? `${f.file} · p${f.page}` : '사서가 그림'}</span>
      </figcaption>
      <FigureArt f={f} i={i} />
      {f.explain && (
        <blockquote className="rb-orig">
          <span className="rb-lbl">자료의 설명</span>
          <Linked text={f.explain} once={false} />
        </blockquote>
      )}
      {f.caption && (
        <p className="rb-cap">
          <Linked text={f.caption} />
        </p>
      )}
      {!!f.terms.length && (
        <div className="rb-chips">
          <span>관련 용어</span>
          {f.terms.map((n) => {
            const t = find(n)
            return (
              <button key={n} className="rb-chip" disabled={!t} onClick={() => t && open(t)}>
                {t ? t.en : n}
                {t?.ko && <small>{t.ko}</small>}
              </button>
            )
          })}
        </div>
      )}
    </figure>
  )
}

/** 정리 노트 칸 옆 슬라이드 그림 — 자료 파일이 이 기기에 없으면 조용히 생략 */
function SlideShot({ f, i }: { f: ReviewFigure; i: number }) {
  const { files } = useBook()
  if (f.source === 'pdf' && !findFile(files, f.file)) return null
  return (
    <div className="rb-slide">
      <FigureArt f={f} i={i} small />
    </div>
  )
}

function FigureArt({ f, i, small }: { f: ReviewFigure; i: number; small?: boolean }) {
  const { files, zoom } = useBook()
  const svg = useMemo(() => (f.source === 'draw' ? safeSvg(f.svg) : ''), [f])
  if (f.source === 'draw')
    return svg ? <div className={`rb-draw ${small ? 'small' : ''}`} dangerouslySetInnerHTML={{ __html: svg }} /> : <p className="rb-empty">그림을 그리지 못했어요.</p>
  const file = findFile(files, f.file)
  if (!file) return <p className="rb-empty">자료 “{f.file}”를 이 노트에서 찾지 못했어요 (p{f.page}).</p>
  return (
    <button className={`rb-shot ${small ? 'small' : ''}`} onClick={() => zoom(i)} title="크게 보기">
      <PdfImg file={file} page={f.page} box={f.box} alt={f.title} />
    </button>
  )
}

function PdfImg({ file, page, box, alt }: { file: FileMeta; page: number; box?: number[]; alt: string }) {
  const [src, setSrc] = useState<string | null | undefined>(undefined)
  const key = `${file.id}:${page}:${box?.join(',')}`
  const [shown, setShown] = useState(key)
  if (shown !== key) {
    setShown(key)
    setSrc(undefined)
  }
  // 화면 가까이 왔을 때만 그림 (슬라이드가 수십 장이어도 한꺼번에 그리지 않게)
  const ref = useRef<HTMLSpanElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || near) return
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setNear(true), { rootMargin: '600px' })
    io.observe(el)
    return () => io.disconnect()
  }, [near])
  useEffect(() => {
    if (!near) return
    let alive = true
    void pdfFigure(file, page, box).then((s) => alive && setSrc(s))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, near])
  if (src === undefined) return <span ref={ref} className="rb-loading">자료에서 그림을 가져오는 중…</span>
  if (!src) return <span className="rb-loading">그림을 그리지 못했어요 — 이 기기에 자료 파일이 있는지 확인해 주세요.</span>
  return <img src={src} alt={alt} loading="lazy" />
}

function Lightbox({ fig, onClose }: { fig: ReviewFigure; onClose: () => void }) {
  const { files } = useBook()
  const [whole, setWhole] = useState(false)
  const file = findFile(files, fig.file)
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="rb-lb" role="dialog" aria-modal="true" aria-label={fig.title} onClick={onClose}>
      <div className="rb-lb-in" onClick={(e) => e.stopPropagation()}>
        <div className="rb-lb-bar">
          <b>{fig.title}</b>
          {fig.source === 'pdf' && (
            <button onClick={() => setWhole((w) => !w)}>{whole ? '그림만' : `p${fig.page} 쪽 전체`}</button>
          )}
          <button onClick={onClose}>닫기 ✕</button>
        </div>
        {file && <PdfImg file={file} page={fig.page} box={whole ? undefined : fig.box} alt={fig.title} />}
        {fig.caption && <p>{fig.caption}</p>}
      </div>
    </div>
  )
}

/* ---------- Atlas ---------- */

function Atlas({ book, name, onTab }: { book: ReviewBook; name: string; onTab: (t: Tab) => void }) {
  const uid = useId().replace(/:/g, '')
  const { find, open } = useBook()
  const subs = book.atlas.subjects
  if (!subs.length) return <p className="rb-empty">Atlas 가 비어 있어요.</p>
  const go = (i: number) => document.getElementById(`${uid}-s${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  // 지도: 주제를 3개씩 줄로, 배운 순서대로 화살표
  const per = 3
  const W = 230
  const H = 66
  const gx = 50
  const gy = 40
  const rows = Math.ceil(subs.length / per)
  const pos = subs.map((_, i) => {
    const r = Math.floor(i / per)
    const c = r % 2 === 0 ? i % per : per - 1 - (i % per)
    return { x: 20 + c * (W + gx), y: 20 + r * (H + gy) }
  })
  const vw = 40 + per * W + (per - 1) * gx
  const vh = 40 + rows * H + (rows - 1) * gy

  return (
    <div className="rb-atlas">
      <section className="rb-hero">
        <span className="rb-eyebrow">이번 주 지도</span>
        <h2>
          {name.replace(/\s*Atlas$/i, '')} <span>Atlas</span>
        </h2>
        {book.atlas.lede && (
          <p className="rb-lede">
            <Linked text={book.atlas.lede} />
          </p>
        )}
        <div className="rb-map">
          <svg viewBox={`0 0 ${vw} ${vh}`} role="img" aria-label="이번 주 주제 지도">
            {pos.slice(1).map((p, i) => {
              const a = pos[i]
              const same = a.y === p.y
              const x1 = same ? (a.x < p.x ? a.x + W : a.x) : a.x + W / 2
              const y1 = same ? a.y + H / 2 : a.y + H
              const x2 = same ? (a.x < p.x ? p.x - 4 : p.x + W + 4) : p.x + W / 2
              const y2 = same ? p.y + H / 2 : p.y - 4
              return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className="lna" markerEnd="url(#ahA)" />
            })}
            {subs.map((s, i) => (
              <g key={i} className="rb-node" tabIndex={0} role="button" onClick={() => go(i)} onKeyDown={(e) => e.key === 'Enter' && go(i)}>
                <rect x={pos[i].x} y={pos[i].y} width={W} height={H} rx={10} className={i === 0 ? 'acc' : 'bx'} />
                <text x={pos[i].x + 14} y={pos[i].y + 26} className="tla">
                  {String(i + 1).padStart(2, '0')}
                </text>
                <text x={pos[i].x + 42} y={pos[i].y + 26} className="tb">
                  {s.title.length > 24 ? `${s.title.slice(0, 23)}…` : s.title}
                </text>
                <text x={pos[i].x + 42} y={pos[i].y + 48} className="tm">
                  {(s.ko || s.pages).slice(0, 26)}
                </text>
              </g>
            ))}
          </svg>
        </div>
      </section>

      {subs.map((s, i) => (
        <section key={i} className="rb-subj" id={`${uid}-s${i}`}>
          <div className="rb-subj-h">
            <span className="rb-pid">{String(i + 1).padStart(2, '0')}</span>
            <h3>
              {s.title}
              {s.ko && <span>{s.ko}</span>}
            </h3>
            {s.pages && <span className="rb-src">{s.pages}</span>}
          </div>
          {s.lede && (
            <p className="rb-lede">
              <Linked text={s.lede} />
            </p>
          )}
          {!!s.keyTerms.length && (
            <div className="rb-block">
              <h4>핵심 용어</h4>
              <div className="rb-aterms">
                {s.keyTerms.map((k) => {
                  const t = find(k.en)
                  return (
                    <button key={k.en} className="rb-aterm" onClick={() => t && open(t)}>
                      <span className="en">{k.en}</span>
                      {k.ko && <span className="kt">{k.ko}</span>}
                      {k.notation && <span className="nt">{k.notation}</span>}
                      <p>{k.short}</p>
                      {k.tip && <span className="tip">{k.tip}</span>}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          {!!s.figures.filter((n) => book.figures[n]).length && (
            <div className="rb-block">
              <h4>강의 그림</h4>
              <div className="rb-afigs">
                {s.figures
                  .filter((n) => book.figures[n])
                  .map((n) => (
                    <figure key={n} className="rb-afig">
                      <FigureArt f={book.figures[n]} i={n} small />
                      <figcaption>
                        <b>{book.figures[n].title}</b>
                        {book.figures[n].caption}
                      </figcaption>
                      <button
                        className="rb-link"
                        onClick={() => {
                          onTab('figs')
                          setTimeout(() => document.getElementById(`rb-fig-${n}`)?.scrollIntoView({ block: 'start' }), 50)
                        }}
                      >
                        그림 노트에서 보기 →
                      </button>
                    </figure>
                  ))}
              </div>
            </div>
          )}
          {!!s.traps.length && (
            <div className="rb-block">
              <h4>함정</h4>
              <div className="rb-traps">
                {s.traps.map((t, j) => (
                  <div key={j} className="rb-trap">
                    <b>{t.label || 'TRAP'}</b>
                    <span>
                      <Linked text={t.text} />
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {!!s.pairs.length && (
            <div className="rb-block">
              <h4>헷갈리는 짝</h4>
              <div className="rb-pairs">
                {s.pairs.map((p, j) => (
                  <div key={j}>
                    <b>
                      {p.a} <em>vs</em> {p.b}
                    </b>
                    <Linked text={p.diff} />
                  </div>
                ))}
              </div>
            </div>
          )}
          {!!s.quiz.length && (
            <div className="rb-block">
              <h4>확인 문제</h4>
              <QuizList items={s.quiz} />
            </div>
          )}
        </section>
      ))}
    </div>
  )
}

/* ---------- 용어 ---------- */

export function TermCard({ t }: { t: Term }) {
  const rows: [string, string, string][] = [
    ['f-ko', '한국어', t.ko],
    ['f-def', '정의', t.def],
    ['f-mean', '의미 · 쓰임', t.meaning],
    ['f-ex', '예시', t.example],
    ['f-not', '기호 · 공식', t.notation],
    ['f-tip', '외우는 팁', t.tip],
  ]
  return (
    <article className="rb-term">
      <div className="rb-term-h">
        <span className="en">{t.en}</span>
        {t.tag && <span className="rb-tag">{t.tag}</span>}
      </div>
      <div className="rb-fields">
        {rows
          .filter((r) => r[2])
          .map(([c, l, v]) => (
            <div key={l} className={`rb-fld ${c}`}>
              <span className="pill">{l}</span>
              <div className="body">
                <Linked text={v} />
              </div>
            </div>
          ))}
      </div>
    </article>
  )
}

function Terms({ list }: { list: Term[] }) {
  const [q, setQ] = useState('')
  const [mode, setMode] = useState<'list' | 'cards'>('list')
  const [i, setI] = useState(0)
  const [flip, setFlip] = useState(false)
  const shown = list.filter((t) => !q || `${t.en} ${t.ko} ${t.def} ${t.tag}`.toLowerCase().includes(q.toLowerCase()))
  const cur = shown[Math.min(i, shown.length - 1)]
  return (
    <div className="rb-terms">
      <div className="rb-tbar">
        <input type="search" value={q} onChange={(e) => (setQ(e.target.value), setI(0))} placeholder="용어 찾기 (영어 · 한국어)" />
        <div className="rb-seg">
          <button aria-pressed={mode === 'list'} onClick={() => setMode('list')}>
            목록
          </button>
          <button aria-pressed={mode === 'cards'} onClick={() => (setMode('cards'), setFlip(false))}>
            플래시카드
          </button>
        </div>
      </div>
      {mode === 'list' ? (
        shown.map((t) => <TermCard key={t.en} t={t} />)
      ) : cur ? (
        <div className="rb-fc">
          <div className="rb-fc-bar">
            {Math.min(i, shown.length - 1) + 1} / {shown.length}
          </div>
          <button className="rb-card" onClick={() => setFlip((f) => !f)}>
            {!flip ? (
              <>
                <span className="front-en">{cur.en}</span>
                <span className="hint">눌러서 뜻 보기</span>
              </>
            ) : (
              <>
                <span className="back-h">
                  {cur.en} · {cur.ko}
                </span>
                <span>{cur.def}</span>
                {cur.tip && <span className="tip">{cur.tip}</span>}
              </>
            )}
          </button>
          <div className="rb-fc-btns">
            <button onClick={() => (setI((n) => Math.max(0, n - 1)), setFlip(false))}>← 이전</button>
            <button onClick={() => (setI((n) => (n + 1) % shown.length), setFlip(false))}>다음 →</button>
          </div>
        </div>
      ) : null}
      {!shown.length && <p className="rb-empty">찾는 용어가 없어요.</p>}
    </div>
  )
}

/* ---------- 퀴즈 ---------- */

function QuizList({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="rb-quiz">
      {items.map((x, i) => (
        <details key={i}>
          <summary>
            <b>Q{i + 1}</b>
            <span>
              <Linked text={x.q} />
            </span>
          </summary>
          <p className="ans">
            <Linked text={x.a} />
          </p>
        </details>
      ))}
    </div>
  )
}

function Quiz({ book }: { book: ReviewBook }) {
  const all = [...book.quiz, ...book.atlas.subjects.flatMap((s) => s.quiz)]
  if (!all.length) return <p className="rb-empty">문제가 없어요.</p>
  return (
    <div className="rb-quizwrap">
      <p className="rb-lead">문제를 누르면 답이 나와요. 먼저 머릿속으로 답해 보세요.</p>
      <QuizList items={all} />
    </div>
  )
}
