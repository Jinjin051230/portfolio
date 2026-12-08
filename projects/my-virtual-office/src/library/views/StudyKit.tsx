import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { StudyFormula, StudyProblem, StudyTerm } from '../ai'
import { clearCards, clearGrades, grade, markCard, secOrder, useStudy } from '../study'
import './study.css'

/*
 * 2F 스터디 화면 (주인의 "CS241 이산수학 스터디" 페이지 구성을 도서관 유리 화면으로)
 *   모드 카드 → 용어 카드 · 공식 카드 · 챕터별 문제(한 문제씩 O/X · 문제 지도) · 플래시카드
 *   기록(O/X · 알아요)은 이 기기에 남음
 */

export type StudyTab = {
  k: string
  name: string
  ds: string
  ct: string
  render: () => ReactNode
}

/** 위쪽 큰 모드 카드 + 고른 화면 */
export function StudyTabs({ tabs, start }: { tabs: StudyTab[]; start?: string }) {
  const [cur, setCur] = useState(start ?? tabs[0]?.k)
  const tab = tabs.find((t) => t.k === cur) ?? tabs[0]
  if (!tab) return null
  return (
    <div className="sk">
      <nav className="sk-modes" role="tablist">
        {tabs.map((t, i) => (
          <button key={t.k} role="tab" className={`sk-mode c${(i % 7) + 1}`} aria-selected={t.k === tab.k} onClick={() => setCur(t.k)}>
            <span className="nm">{t.name}</span>
            <span className="ds">{t.ds}</span>
            <span className="ct">{t.ct}</span>
          </button>
        ))}
      </nav>
      <div className="sk-body">{tab.render()}</div>
    </div>
  )
}

/* ---------- 공통 ---------- */

/** 절(챕터)마다 색 c1~c7 */
function useChapters(secs: string[]) {
  return useMemo(() => {
    const list = [...new Set(secs.map((s) => s.trim()))].sort(secOrder)
    const col = (s: string) => `c${(list.indexOf(s.trim()) % 7) + 1}`
    return { list, col }
  }, [secs])
}

const Blk = ({ cls, label, children }: { cls: string; label: string; children: ReactNode }) => (
  <div className={`sk-blk ${cls}`}>
    <div className="lb">{label}</div>
    <div className="bd">{children}</div>
  </div>
)
const Txt = ({ t }: { t: string }) => <span className="sk-pre">{t}</span>

function Search({ q, setQ, n, ph }: { q: string; setQ: (s: string) => void; n: number; ph: string }) {
  return (
    <label className="sk-search">
      <span aria-hidden>⌕</span>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={ph} />
      {q && <span className="cnt">{n}건</span>}
    </label>
  )
}
/** 왼쪽 목차 (절 → 항목) — 누르면 그 카드로 */
const anchor = (k: string, name: string) => `sk-${k}-${name.replace(/[^\p{L}\p{N}]+/gu, '-')}`
function Toc({ groups, col }: { groups: { sec: string; items: { id: string; name: string }[] }[]; col: (s: string) => string }) {
  return (
    <nav className="sk-toc" aria-label="목차">
      {groups.map((g) => (
        <div key={g.sec} className={col(g.sec)}>
          <p className="h">{g.sec || '기타'}</p>
          {g.items.map((x) => (
            <button key={x.id} onClick={() => document.getElementById(x.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
              {x.name}
            </button>
          ))}
        </div>
      ))}
    </nav>
  )
}
const has = (q: string, ...xs: string[]) => !q || xs.join(' ').toLowerCase().includes(q.trim().toLowerCase())

function ChapterChips({ list, col, cur, set, count }: { list: string[]; col: (s: string) => string; cur: string; set: (s: string) => void; count: (s: string) => number }) {
  if (list.length < 2) return null
  return (
    <div className="sk-chips">
      <button className="sk-chip all" aria-pressed={cur === 'all'} onClick={() => set('all')}>
        전체
      </button>
      {list.map((s) => (
        <button key={s} className={`sk-chip ${col(s)}`} aria-pressed={cur === s} onClick={() => set(s)}>
          <i className="dot" />
          {s || '기타'}
          <span className="n">{count(s)}</span>
        </button>
      ))}
    </div>
  )
}

/* ---------- 용어 ---------- */

export function TermCards({ terms }: { terms: StudyTerm[] }) {
  const [q, setQ] = useState('')
  const [ch, setCh] = useState('all')
  const { list, col } = useChapters(terms.map((t) => t.sec))
  const shown = terms.filter((t) => (ch === 'all' || t.sec.trim() === ch) && has(q, t.en, t.ko, t.dk, t.de, t.use, t.ex, t.tag))
  if (!terms.length) return <p className="sk-empty">용어가 아직 없어요.</p>
  return (
    <div className="sk-list">
      <div className="sk-bar">
        <Search q={q} setQ={setQ} n={shown.length} ph="영어 · 한국어로 찾기" />
      </div>
      <ChapterChips list={list} col={col} cur={ch} set={setCh} count={(s) => terms.filter((t) => t.sec.trim() === s).length} />
      <div className="sk-legend">
        <span className="b-pink">Definition (KO)</span>
        <span className="b-mint">Definition (EN)</span>
        <span className="b-sky">Meaning &amp; Use</span>
        <span className="b-butter">Example</span>
        <span className="b-lilac">Notation</span>
        <span className="b-peach">Memory Tip</span>
      </div>
      <div className="sk-split">
        <Toc
          col={col}
          groups={list
            .map((s) => ({
              sec: s,
              items: shown.filter((t) => t.sec.trim() === s).map((t) => ({ id: anchor('t', t.en), name: t.en })),
            }))
            .filter((g) => g.items.length)}
        />
        <div className="sk-main">
          {list
            .filter((s) => shown.some((t) => t.sec.trim() === s))
            .map((s) => (
              <section key={s}>
                {list.length > 1 && <h3 className={`sk-sec ${col(s)}`}>{s || '기타'}</h3>}
                {shown
                  .filter((t) => t.sec.trim() === s)
                  .map((t) => (
                    <article key={t.en} id={anchor('t', t.en)} className={`sk-card ${col(s)}`}>
                      <header>
                        <h4>
                          <span className="hl">{t.en}</span>
                          <span className="ko">{t.ko}</span>
                        </h4>
                        {t.tag && <span className="sk-pill">{t.tag}</span>}
                      </header>
                      <div className="body">
                        {t.dk && (
                          <Blk cls="b-pink" label="Definition (KO)">
                            <Txt t={t.dk} />
                          </Blk>
                        )}
                        {t.de && (
                          <Blk cls="b-mint" label="Definition (EN)">
                            <Txt t={t.de} />
                          </Blk>
                        )}
                        {t.use && (
                          <Blk cls="b-sky" label="Meaning & Use">
                            <Txt t={t.use} />
                          </Blk>
                        )}
                        {t.ex && (
                          <Blk cls="b-butter" label="Example">
                            <Txt t={t.ex} />
                          </Blk>
                        )}
                        {t.no && (
                          <Blk cls="b-lilac" label="Notation">
                            <span className="sk-math">{t.no}</span>
                          </Blk>
                        )}
                        {t.tip && (
                          <Blk cls="b-peach" label="Memory Tip">
                            <Txt t={t.tip} />
                          </Blk>
                        )}
                      </div>
                    </article>
                  ))}
              </section>
            ))}
          {!shown.length && <p className="sk-empty">찾는 용어가 없어요.</p>}
        </div>
      </div>
    </div>
  )
}

/* ---------- 공식 ---------- */

export function FormulaCards({ formulas }: { formulas: StudyFormula[] }) {
  const [q, setQ] = useState('')
  const [ch, setCh] = useState('all')
  const { list, col } = useChapters(formulas.map((f) => f.cat))
  const shown = formulas.filter((f) => (ch === 'all' || f.cat.trim() === ch) && has(q, f.name, f.ko, f.f, f.ex, f.pit, ...f.how))
  if (!formulas.length) return <p className="sk-empty">공식이 아직 없어요.</p>
  return (
    <div className="sk-list">
      <div className="sk-bar">
        <Search q={q} setQ={setQ} n={shown.length} ph="공식 이름 · 기호로 찾기" />
      </div>
      <ChapterChips list={list} col={col} cur={ch} set={setCh} count={(s) => formulas.filter((f) => f.cat.trim() === s).length} />
      <div className="sk-legend">
        <span className="b-lilac">공식</span>
        <span className="b-lav">기호</span>
        <span className="b-sky">설명</span>
        <span className="b-mint">쓰는 법</span>
        <span className="b-butter">예제</span>
        <span className="b-peach">주의</span>
      </div>
      <div className="sk-split">
        <Toc
          col={col}
          groups={list
            .map((s) => ({
              sec: s,
              items: shown
                .filter((f) => f.cat.trim() === s)
                .map((f) => ({
                  id: anchor('f', f.name),
                  name: f.ko || f.name,
                })),
            }))
            .filter((g) => g.items.length)}
        />
        <div className="sk-main">
          {list
            .filter((s) => shown.some((f) => f.cat.trim() === s))
            .map((s) => (
              <section key={s}>
                {list.length > 1 && <h3 className={`sk-sec ${col(s)}`}>{s || '기타'}</h3>}
                {shown
                  .filter((f) => f.cat.trim() === s)
                  .map((f) => (
                    <article key={f.name} id={anchor('f', f.name)} className={`sk-card ${col(s)}`}>
                      <header>
                        <h4>
                          <span className="hl">{f.ko || f.name}</span>
                          {f.ko && <span className="ko">{f.name}</span>}
                        </h4>
                      </header>
                      <div className="body">
                        <div className="sk-fbig">{f.f}</div>
                        {!!f.parts.length && (
                          <Blk cls="b-lav" label="기호">
                            <dl className="sk-parts">
                              {f.parts.map((p) => (
                                <div key={p.sym}>
                                  <dt>{p.sym}</dt>
                                  <dd>{p.mean}</dd>
                                </div>
                              ))}
                            </dl>
                          </Blk>
                        )}
                        {f.ex && (
                          <Blk cls="b-sky" label="설명">
                            <Txt t={f.ex} />
                          </Blk>
                        )}
                        {!!f.how.length && (
                          <Blk cls="b-mint" label="쓰는 법">
                            <ol>
                              {f.how.map((h, i) => (
                                <li key={i}>{h}</li>
                              ))}
                            </ol>
                          </Blk>
                        )}
                        {!!f.exs.length && (
                          <Blk cls="b-butter" label="예제">
                            {f.exs.map((x, i) => (
                              <div key={i} className="sk-ex">
                                <p className="q">
                                  예 {i + 1}. <Txt t={x.q} />
                                </p>
                                <p className="a">
                                  → <Txt t={x.a} />
                                </p>
                              </div>
                            ))}
                          </Blk>
                        )}
                        {f.pit && (
                          <Blk cls="b-peach" label="주의">
                            <Txt t={f.pit} />
                          </Blk>
                        )}
                      </div>
                    </article>
                  ))}
              </section>
            ))}
          {!shown.length && <p className="sk-empty">찾는 공식이 없어요.</p>}
        </div>
      </div>
    </div>
  )
}

/* ---------- 챕터별 문제 ---------- */

function shuffle<T>(a: T[]) {
  const b = a.slice()
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[b[i], b[j]] = [b[j], b[i]]
  }
  return b
}

function Solution({ p }: { p: StudyProblem }) {
  return (
    <>
      {p.k && (
        <Blk cls="b-sky" label="핵심 개념">
          <Txt t={p.k} />
        </Blk>
      )}
      {p.s && (
        <Blk cls="b-mint" label="풀이 과정">
          <Txt t={p.s} />
        </Blk>
      )}
      {p.a && (
        <Blk cls="b-butter" label="답">
          <Txt t={p.a} />
        </Blk>
      )}
    </>
  )
}

export function ProblemDrill({ problems, scope }: { problems: StudyProblem[]; scope: string }) {
  const st = useStudy()
  const [ch, setCh] = useState('all')
  const [view, setView] = useState<'drill' | 'list'>('drill')
  const [mode, setMode] = useState<'' | 'wrong' | 'todo'>('')
  const [order, setOrder] = useState<string[] | null>(null)
  const [i, setI] = useState(0)
  const [open, setOpen] = useState(false)
  const [arm, setArm] = useState(false)
  const { list: chs, col } = useChapters(problems.map((p) => p.ch))
  const id = (p: StudyProblem) => `${scope}:${p.id}`
  let list = problems.filter((p) => ch === 'all' || p.ch.trim() === ch)
  if (mode === 'wrong') list = list.filter((p) => st.rec[id(p)] === 0)
  if (mode === 'todo') list = list.filter((p) => st.rec[id(p)] === undefined)
  if (order) list = [...list].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
  const at = Math.min(i, Math.max(0, list.length - 1))
  const p = list[at]
  const all = problems.map(id)
  const ok = all.filter((x) => st.rec[x] === 1).length
  const bad = all.filter((x) => st.rec[x] === 0).length
  const go = (n: number) => {
    if (!list.length) return
    setI((n + list.length) % list.length)
    setOpen(false)
  }
  if (!problems.length) return <p className="sk-empty">문제가 아직 없어요.</p>

  const keys = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).matches('input,textarea')) return
    if (e.key === 'ArrowRight') go(at + 1)
    else if (e.key === 'ArrowLeft') go(at - 1)
    else if (e.key === ' ') {
      e.preventDefault()
      setOpen((o) => !o)
    } else if (open && p && /^[oOxX]$/.test(e.key)) grade(id(p), e.key.toLowerCase() === 'o')
  }

  return (
    <div className="sk-list" onKeyDown={keys}>
      <ChapterChips list={chs} col={col} cur={ch} set={(s) => (setCh(s), setI(0), setOpen(false))} count={(s) => problems.filter((p) => p.ch.trim() === s).length} />
      <div className="sk-row">
        <span className="sk-seg">
          <button aria-pressed={view === 'drill'} onClick={() => setView('drill')}>
            한 문제씩
          </button>
          <button aria-pressed={view === 'list'} onClick={() => setView('list')}>
            목록
          </button>
        </span>
        {view === 'drill' && (
          <>
            <button className="sk-mbtn" aria-pressed={mode === 'wrong'} onClick={() => (setMode(mode === 'wrong' ? '' : 'wrong'), setI(0))}>
              틀린 문제만
            </button>
            <button className="sk-mbtn" aria-pressed={mode === 'todo'} onClick={() => (setMode(mode === 'todo' ? '' : 'todo'), setI(0))}>
              안 푼 문제만
            </button>
            <button className="sk-mbtn" aria-pressed={!!order} onClick={() => (setOrder(order ? null : shuffle(problems.map((x) => x.id))), setI(0))}>
              섞기
            </button>
            <button
              className="sk-mbtn"
              onClick={() => {
                if (!arm) {
                  setArm(true)
                  setTimeout(() => setArm(false), 2500)
                  return
                }
                clearGrades(all)
                setArm(false)
              }}
            >
              {arm ? '한 번 더 누르면 초기화' : '기록 초기화'}
            </button>
          </>
        )}
        <span className="sk-tally">
          {ok + bad}/{all.length} 풂 · <b className="o">✓ {ok}</b> <b className="x">✗ {bad}</b>
        </span>
      </div>
      <div className="sk-prog">
        <i style={{ width: `${(ok / all.length) * 100}%` }} className="o" />
        <i style={{ width: `${(bad / all.length) * 100}%` }} className="x" />
      </div>

      {view === 'list' ? (
        <ListView problems={list} col={col} id={id} />
      ) : (
        <div className="sk-drill">
          {p ? (
            <article className={`sk-dcard ${col(p.ch)}`} tabIndex={0}>
              <header>
                <span className="dnum">
                  {at + 1}
                  <small> / {list.length}</small>
                </span>
                <span className="ttl">
                  {p.ch} · {p.t}
                </span>
                <span className="grow" />
                {st.rec[id(p)] === 1 && <span className="sk-pill ok">지난 기록 ✓</span>}
                {st.rec[id(p)] === 0 && <span className="sk-pill no">지난 기록 ✗</span>}
              </header>
              <div className="body">
                <div className="sk-q">
                  <Txt t={p.q} />
                </div>
                {open && (
                  <>
                    <Solution p={p} />
                    <div className="sk-grade">
                      <button className={`o ${st.rec[id(p)] === 1 ? 'on' : ''}`} onClick={() => grade(id(p), true)}>
                        <b>O</b>
                        <span>맞았어요</span>
                      </button>
                      <button className={`x ${st.rec[id(p)] === 0 ? 'on' : ''}`} onClick={() => grade(id(p), false)}>
                        <b>X</b>
                        <span>틀렸어요</span>
                      </button>
                    </div>
                  </>
                )}
                <div className="sk-actions">
                  <button className="lw-btn ghost" onClick={() => go(at - 1)}>
                    ← 이전
                  </button>
                  <button className={`lw-btn ${open ? 'ghost' : ''}`} onClick={() => setOpen(!open)}>
                    {open ? '풀이 접기' : '풀이 보기'}
                  </button>
                  <button className={`lw-btn ${open ? '' : 'ghost'}`} onClick={() => go(at + 1)}>
                    다음 →
                  </button>
                </div>
                <p className="sk-kbd">Space 풀이 보기 · O 맞음 · X 틀림 · ← → 이동</p>
              </div>
            </article>
          ) : (
            <p className="sk-empty">조건에 맞는 문제가 없어요. 모드를 바꿔 보세요.</p>
          )}
          <aside className="sk-side">
            <h5>문제 지도 · {list.length}문제</h5>
            <div className="sk-map">
              {list.map((x, j) => (
                <button key={x.id} className={`${col(x.ch)} ${st.rec[id(x)] === 1 ? 'ok' : st.rec[id(x)] === 0 ? 'no' : ''} ${j === at ? 'cur' : ''}`} title={`${x.ch} · ${x.t}`} onClick={() => go(j)}>
                  {j + 1}
                </button>
              ))}
            </div>
            <div className="sk-mleg">
              <span>
                <i className="o" />
                맞음
              </span>
              <span>
                <i className="x" />
                틀림
              </span>
              <span>
                <i />안 풂
              </span>
            </div>
            <h5>챕터별 진행</h5>
            {chs.map((s) => {
              const ids = problems.filter((x) => x.ch.trim() === s).map(id)
              const o = ids.filter((x) => st.rec[x] === 1).length
              const b = ids.filter((x) => st.rec[x] === 0).length
              return (
                <div key={s} className={`sk-tp ${col(s)}`}>
                  <div className="r">
                    <span>{s || '기타'}</span>
                    <span>
                      {o + b ? `✓${o} ✗${b}` : '—'} · {ids.length}
                    </span>
                  </div>
                  <div className="sk-prog small">
                    <i style={{ width: `${(o / ids.length) * 100}%` }} className="o" />
                    <i style={{ width: `${(b / ids.length) * 100}%` }} className="x" />
                  </div>
                </div>
              )
            })}
          </aside>
        </div>
      )}
    </div>
  )
}

function ListView({ problems, col, id }: { problems: StudyProblem[]; col: (s: string) => string; id: (p: StudyProblem) => string }) {
  const st = useStudy()
  const [shown, setShown] = useState<Set<string>>(new Set())
  const [all, setAll] = useState(false)
  const toggle = (k: string) => setShown((s) => (s.has(k) ? new Set([...s].filter((x) => x !== k)) : new Set([...s, k])))
  return (
    <div>
      <div className="sk-row">
        <button className="lw-btn small ghost" onClick={() => setAll(!all)}>
          {all ? '모든 풀이 접기' : '모든 풀이 펼치기'}
        </button>
        <span className="sk-note">{problems.length}문제</span>
      </div>
      {problems.map((p) => {
        const open = all || shown.has(p.id)
        return (
          <article key={p.id} className={`sk-card ${col(p.ch)}`}>
            <header>
              <span className="pid">{p.id}</span>
              <span className="sk-note">
                {p.ch} · {p.t}
              </span>
              <span className="grow" />
              {st.rec[id(p)] === 1 && <span className="sk-pill ok">✓</span>}
              {st.rec[id(p)] === 0 && <span className="sk-pill no">✗</span>}
            </header>
            <div className="body">
              <div className="sk-q">
                <Txt t={p.q} />
              </div>
              {open && <Solution p={p} />}
              <div className="sk-actions">
                <button className="lw-btn small ghost" onClick={() => toggle(p.id)}>
                  {open ? '풀이 접기' : '풀이 보기'}
                </button>
              </div>
            </div>
          </article>
        )
      })}
      {!problems.length && <p className="sk-empty">조건에 맞는 문제가 없어요.</p>}
    </div>
  )
}

/* ---------- 플래시카드 ---------- */

type Card = {
  id: string
  sec: string
  front: string
  frontKo: string
  back: ReactNode
}

export function Flashcards({ terms, formulas, scope }: { terms: StudyTerm[]; formulas: StudyFormula[]; scope: string }) {
  const st = useStudy()
  const [deck, setDeck] = useState<'terms' | 'formulas'>(terms.length || !formulas.length ? 'terms' : 'formulas')
  const [side, setSide] = useState<'en' | 'ko'>('en')
  const [unknown, setUnknown] = useState(false)
  const [order, setOrder] = useState<string[] | null>(null)
  const [i, setI] = useState(0)
  const [flip, setFlip] = useState(false)
  const all: Card[] =
    deck === 'terms'
      ? terms.map((t) => ({
          id: `${scope}:t:${t.en}`,
          sec: t.sec,
          front: t.en,
          frontKo: t.ko || t.en,
          back: (
            <>
              <p className="sk-fh">
                {t.en} · {t.ko}
              </p>
              {t.dk && (
                <Blk cls="b-pink" label="KO">
                  <Txt t={t.dk} />
                </Blk>
              )}
              {t.de && (
                <Blk cls="b-mint" label="EN">
                  <Txt t={t.de} />
                </Blk>
              )}
              {t.ex && (
                <Blk cls="b-butter" label="Example">
                  <Txt t={t.ex} />
                </Blk>
              )}
            </>
          ),
        }))
      : formulas.map((f) => ({
          id: `${scope}:f:${f.name}`,
          sec: f.cat,
          front: f.name,
          frontKo: f.ko || f.name,
          back: (
            <>
              <p className="sk-fh">{f.ko || f.name}</p>
              <div className="sk-fbig small">{f.f}</div>
              {f.exs[0] && (
                <p className="sk-note">
                  <Txt t={f.exs[0].q} />
                  <br />→ <Txt t={f.exs[0].a} />
                </p>
              )}
            </>
          ),
        }))
  let cards = unknown ? all.filter((c) => !st.known.includes(c.id)) : all
  if (order) cards = [...cards].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
  const at = cards.length ? Math.min(i, cards.length - 1) : 0
  const cur = cards[at]
  const kn = all.filter((c) => st.known.includes(c.id)).length
  const ag = all.filter((c) => st.again.includes(c.id)).length
  const move = (n: number) => {
    if (!cards.length) return
    setI((n + cards.length) % cards.length)
    setFlip(false)
  }
  const mark = (know: boolean) => {
    if (!cur) return
    markCard(cur.id, know)
    setFlip(false)
    if (!(know && unknown)) move(at + 1)
  }
  const keys = (e: KeyboardEvent) => {
    const m: Record<string, () => void> = {
      ' ': () => setFlip((f) => !f),
      ArrowRight: () => move(at + 1),
      ArrowLeft: () => move(at - 1),
      k: () => mark(true),
      j: () => mark(false),
    }
    const f = m[e.key.length === 1 ? e.key.toLowerCase() : e.key]
    if (!f) return
    e.preventDefault()
    f()
  }
  if (!terms.length && !formulas.length) return <p className="sk-empty">카드로 만들 용어 · 공식이 아직 없어요.</p>
  return (
    <div className="sk-fc" onKeyDown={keys}>
      <div className="sk-row center">
        <span className="sk-seg">
          <button aria-pressed={deck === 'terms'} disabled={!terms.length} onClick={() => (setDeck('terms'), setI(0), setFlip(false), setOrder(null))}>
            용어 {terms.length}
          </button>
          <button aria-pressed={deck === 'formulas'} disabled={!formulas.length} onClick={() => (setDeck('formulas'), setI(0), setFlip(false), setOrder(null))}>
            공식 {formulas.length}
          </button>
        </span>
        <span className="sk-seg">
          <button aria-pressed={side === 'en'} onClick={() => (setSide('en'), setFlip(false))}>
            앞면 영어
          </button>
          <button aria-pressed={side === 'ko'} onClick={() => (setSide('ko'), setFlip(false))}>
            앞면 한국어
          </button>
        </span>
        <label className="sk-check">
          <input type="checkbox" checked={unknown} onChange={(e) => (setUnknown(e.target.checked), setI(0))} /> 모르는 카드만
        </label>
      </div>
      <div className="sk-fcstat">
        <span>{cards.length ? `${at + 1} / ${cards.length}` : '0 / 0'}</span>
        <span className="o">알아요 {kn}</span>
        <span className="x">다시 {ag}</span>
      </div>
      {cur ? (
        <>
          <div className="sk-stage">
            <button className={`sk-flip ${flip ? 'on' : ''}`} onClick={() => setFlip(!flip)} aria-label="카드 뒤집기">
              <span className="face front">
                <span className="big">{side === 'en' ? cur.front : cur.frontKo}</span>
                <span className="sub">{cur.sec}</span>
                {st.known.includes(cur.id) && <span className="sub o">알아요 ✓</span>}
              </span>
              <span className="face back">{cur.back}</span>
            </button>
          </div>
          <div className="sk-actions center">
            <button className="lw-btn ghost" onClick={() => move(at - 1)}>
              ← 이전
            </button>
            <button className="lw-btn ghost" onClick={() => setFlip(!flip)}>
              뒤집기
            </button>
            <button className="lw-btn ghost sk-ok" onClick={() => mark(true)}>
              알아요 (K)
            </button>
            <button className="lw-btn ghost sk-no" onClick={() => mark(false)}>
              다시 볼래요 (J)
            </button>
            <button className="lw-btn ghost" onClick={() => move(at + 1)}>
              다음 →
            </button>
          </div>
          <div className="sk-actions center">
            <button className="lw-btn small ghost" onClick={() => (setOrder(shuffle(all.map((c) => c.id))), setI(0), setFlip(false))}>
              섞기
            </button>
            <button className="lw-btn small ghost" onClick={() => (clearCards(all.map((c) => c.id)), setI(0))}>
              기록 초기화
            </button>
          </div>
        </>
      ) : (
        <p className="sk-empty">모르는 카드가 없어요 — 다 외웠어요!</p>
      )}
      <p className="sk-kbd center">Space 뒤집기 · ← → 이동 · K 알아요 · J 다시</p>
    </div>
  )
}
