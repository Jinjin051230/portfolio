import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Icon } from '../icons'
import { speak } from '../util'
import { useLibrary, useNav, type Item } from '../store'
import './vocab.css'

/*
 * 3F 단어장 — 하나의 단어책 (파일을 가져오면 없는 단어만 더해짐) · 창 유리 위에 바로 (주인이 만든 "Oxford 5000 Vocabulary" 페이지 구성을 따름)
 *   위: 제목 · 개수 · 찾기(영어 · 한국어) · 레벨 칩 · ★ · 탭(단어 / 플래시카드 / 퀴즈 / 비교 / 마인드맵)
 *   단어: 왼쪽 레벨 → 글자 색인, 오른쪽 카드 (뜻 분홍 · 동의어 초록 · 쓰는 상황 파랑 · 예문 노랑)
 *   별표 · 외운 표시는 단어 카드(3F words)에 저장 → 다른 기기와 이어짐 · 외우기(복습 일정)와 같은 기록
 */

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', '']
const LEVEL_NAME: Record<string, string> = { A1: '입문', A2: '초급', B1: '중급', B2: '중상급', C1: '고급', C2: '최고급', '': '레벨 없음' }
const KO_POS = /^((?:[명동형부전접대관감조수한](?:\/[명동형부전접대관감조수한])?))\s+(.+)$/

export interface V {
  it: Item
  en: string
  pos: string
  level: string
  letter: string
  ko: [string, string][]
  syn: string
  usage: string
  ex: string[]
  def: string
  pattern: string
  pron: string
  star: boolean
  known?: 'k' | 'r'
  hay: string
}

const levelOf = (it: Item) => it.tags?.find((t) => LEVELS.includes(t) && t) ?? (it.fields?.from?.match(/\b(A1|A2|B1|B2|C1|C2)\b/)?.[1] ?? '')

function toV(it: Item): V {
  const f = it.fields ?? {}
  const en = it.title.trim()
  const ko = (f.ko ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l): [string, string] => {
      const m = l.match(KO_POS)
      return m ? [m[1], m[2]] : ['', l]
    })
  const lv = it.review?.level
  return {
    it,
    en,
    pos: f.pos ?? '',
    level: levelOf(it),
    letter: (en[0] ?? '#').toUpperCase().replace(/[^A-Z]/, '#'),
    ko,
    syn: f.syn ?? '',
    usage: f.usage ?? '',
    ex: (f.examples ?? '').split('\n').map((s) => s.trim()).filter(Boolean),
    def: f.en ?? '',
    pattern: f.pattern ?? '',
    pron: f.pron ?? '',
    star: f.star === '1',
    known: lv === '앎' ? 'k' : lv === '모름' || lv === '헷갈림' ? 'r' : undefined,
    hay: [en, f.ko, f.syn, f.usage, f.en, f.examples, f.pattern].join(' ').toLowerCase(),
  }
}

const reEsc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** 찾은 글자에 노란 표시 */
function hl(text: string, q: string): ReactNode {
  if (!q) return text
  const parts = text.split(new RegExp(`(${reEsc(q)})`, 'ig'))
  return parts.map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p))
}

/** 예문 속 표제어를 굵게 (allocates · allocated 도) */
function boldWord(sentence: string, word: string, q: string): ReactNode {
  const base = word.split(/[ ,]/)[0].toLowerCase()
  const stem = base.length > 4 ? base.slice(0, base.length - (base.endsWith('e') ? 1 : 2)) : base
  const m = stem ? sentence.match(new RegExp(`\\b${reEsc(stem)}[a-z]*`, 'i')) : null
  if (!m || m.index === undefined) return hl(sentence, q)
  return (
    <>
      {hl(sentence.slice(0, m.index), q)}
      <b>{hl(m[0], q)}</b>
      {hl(sentence.slice(m.index + m[0].length), q)}
    </>
  )
}

const Lv = ({ l }: { l: string }) => (l ? <span className={`vb-lv vb-lv-${l}`}>{l}</span> : null)

type Tab = 'terms' | 'flash' | 'quiz' | 'cmp' | 'map'
const TABS: [Tab, string][] = [
  ['terms', '단어'],
  ['flash', '플래시카드'],
  ['quiz', '퀴즈'],
  ['cmp', '비교'],
  ['map', '마인드맵'],
]

const store = {
  get: (k: string, d: string) => localStorage.getItem(`mvo-vb-${k}`) ?? d,
  set: (k: string, v: string) => localStorage.setItem(`mvo-vb-${k}`, v),
}

export function VocabBook({ words, title, tools, notice, onOpen }: { words: Item[]; title: string; tools: ReactNode; notice?: ReactNode; onOpen: (id: string) => void }) {
  const { update, review } = useLibrary()
  const { go } = useNav()
  const all = useMemo(
    () =>
      words.map(toV).sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.en.localeCompare(b.en, 'en', { sensitivity: 'base' })),
    [words],
  )
  const [q, setQ] = useState('')
  const [lv, setLv] = useState('all')
  const [starOnly, setStarOnly] = useState(false)
  const [tab, setTabRaw] = useState<Tab>(() => store.get('tab', 'terms') as Tab)
  const [side, setSide] = useState<string | null>(null)
  const setTab = (t: Tab) => (setTabRaw(t), store.set('tab', t))
  const ql = q.trim().toLowerCase()
  const inScope = (v: V) => (lv === 'all' || v.level === lv) && (!starOnly || v.star)
  const list = all.filter((v) => inScope(v) && (!ql || v.hay.includes(ql)))
  const levels = LEVELS.filter((l) => all.some((v) => v.level === l))

  const star = (v: V) => update(v.it.id, { fields: { ...v.it.fields, star: v.star ? '' : '1' } })
  const sideV = side ? all.find((v) => v.it.id === side) : null
  const ctx: Ctx = { q: ql, onOpen, star, openSide: setSide, write: (id) => go('3F', 'patterns', id) }

  return (
    <div className="vb">
      <header className="vb-top">
        <div className="vb-row1">
          <div className="vb-brand">
            <h2>{title}</h2>
            <span className="vb-count">
              {list.length.toLocaleString()} of {all.length.toLocaleString()} words
            </span>
          </div>
          <div className="vb-tools">{tools}</div>
        </div>
        <div className="vb-row2">
          <div className="vb-search">
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="영어나 한국어로 찾기 (예: absorb, 흡수)" aria-label="단어 찾기" />
          </div>
          <div className="vb-chips" role="group" aria-label="레벨">
            <button className="vb-chip" aria-pressed={lv === 'all'} onClick={() => setLv('all')}>
              All
            </button>
            {levels.map((l) => (
              <button key={l} className="vb-chip" aria-pressed={lv === l} onClick={() => setLv(l)}>
                {l || '기타'}
              </button>
            ))}
            <button className="vb-chip star" aria-pressed={starOnly} onClick={() => setStarOnly((s) => !s)}>
              ★ 별표
            </button>
          </div>
        </div>
        <nav className="vb-tabs" role="tablist">
          {TABS.map(([k, label]) => (
            <button key={k} role="tab" className="vb-tab" aria-selected={tab === k} onClick={() => setTab(k)}>
              {label}
            </button>
          ))}
        </nav>
        {notice}
      </header>
      <main className="vb-main">
        {tab === 'terms' && (
          <>
            <Legend />
            <Terms key={`${lv}|${starOnly}|${ql}`} list={list} ctx={ctx} empty={starOnly && !all.some((v) => v.star) ? '별표한 단어가 아직 없어요. 카드의 ★ 를 눌러 모아 보세요.' : all.length ? '맞는 단어가 없어요. 더 짧게 찾거나 레벨을 All 로 바꿔 보세요.' : ''} />
          </>
        )}
        {tab === 'flash' && <Flash key={`${lv}|${starOnly}|${ql}`} list={list} ctx={ctx} review={review} />}
        {tab === 'quiz' && <Quiz list={list} />}
        {tab === 'cmp' && <Compare list={list} ctx={ctx} />}
        {tab === 'map' && <MindMap list={all.filter(inScope)} q={ql} sel={side} ctx={ctx} />}
      </main>
      {sideV && (
        <aside className="vb-side" aria-label="단어 자세히">
          <div className="vb-side-h">
            <button className="vb-btn" onClick={() => (setSide(null), onOpen(sideV.it.id))}>
              고치기
            </button>
            <button className="vb-btn" onClick={() => setSide(null)}>
              닫기 ✕
            </button>
          </div>
          <div className="vb-side-b">
            <Card v={sideV} ctx={ctx} />
          </div>
        </aside>
      )}
    </div>
  )
}

type Ctx = { q: string; onOpen: (id: string) => void; star: (v: V) => void; openSide: (id: string | null) => void; write: (id: string) => void }

function Legend() {
  return (
    <div className="vb-legend" aria-label="색 안내">
      <span className="k">카드 칸</span>
      <span className="sw">
        <i className="ko" />뜻 (KO)
      </span>
      <span className="sw">
        <i className="syn" />
        Synonyms
      </span>
      <span className="sw">
        <i className="use" />
        Usage (오른쪽 위)
      </span>
      <span className="sw">
        <i className="ex" />
        Example
      </span>
      <span className="sw">
        <Lv l="A1" />
        <Lv l="A2" />
        <Lv l="B1" />
        <Lv l="B2" />
        <Lv l="C1" />
        <Lv l="C2" />
        &nbsp;CEFR 레벨
      </span>
    </div>
  )
}

/* ---------- 카드 ---------- */

function Card({ v, ctx, flat }: { v: V; ctx: Ctx; flat?: boolean }) {
  const q = ctx.q
  return (
    <article className={`vb-card ${flat ? 'flat' : ''}`} id={flat ? undefined : `vb-w-${v.it.id}`}>
      <div className="vb-card-h">
        <div className="vb-tt">
          <h3 className="vb-term">
            <button className="vb-hlt" onClick={() => ctx.onOpen(v.it.id)} title="눌러서 고치기">
              {hl(v.en, q)}
            </button>
          </h3>
          {v.pron && <span className="vb-pron">{v.pron}</span>}
          <button className="vb-say" onClick={() => speak(v.en)} aria-label="발음 듣기">
            <Icon name="speaker" size={14} />
          </button>
          <button className="vb-say" onClick={() => ctx.write(v.it.id)} aria-label="이 단어로 문장 만들기" title="이 단어로 문장 만들기 (문장 구성 배우기)">
            <Icon name="pen" size={14} />
          </button>
        </div>
        <div className="vb-meta-r">
          {v.usage && (
            <span className="vb-usechip">
              <span className="ul">Usage</span>
              {hl(v.usage, q)}
            </span>
          )}
          <span className="vb-tag">
            {v.pos} <Lv l={v.level} />
          </span>
          <button className="vb-starb" aria-pressed={v.star} aria-label="별표" onClick={() => ctx.star(v)}>
            ★
          </button>
        </div>
      </div>
      <div className="vb-blocks">
        {!!v.ko.length && (
          <div className="vb-blk b-ko">
            <span className="lab">뜻 (KO)</span>
            <div className="val">
              {v.ko.map(([p, t], i) => (
                <div key={i} className="kl">
                  {p && <span className="pos">{p}</span>}
                  <span>{hl(t, q)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        {v.def && (
          <div className="vb-blk b-def">
            <span className="lab">Meaning</span>
            <div className="val">{hl(v.def, q)}</div>
          </div>
        )}
        {v.syn && v.syn !== '—' && (
          <div className="vb-blk b-syn">
            <span className="lab">Synonyms</span>
            <div className="val">{hl(v.syn, q)}</div>
          </div>
        )}
        {v.pattern && (
          <div className="vb-blk b-pat">
            <span className="lab">Pattern</span>
            <div className="val">{hl(v.pattern, q)}</div>
          </div>
        )}
        {!!v.ex.length && (
          <div className="vb-blk b-ex">
            <span className="lab">Example</span>
            <div className="val">
              {v.ex.map((s, i) => (
                <div key={i}>{boldWord(s, v.en, q)}</div>
              ))}
            </div>
          </div>
        )}
        {!v.ko.length && !v.def && !v.ex.length && <p className="vb-empty-card">아직 뜻이 비어 있어요. 단어를 눌러 채우거나 사서에게 부탁해 보세요.</p>}
      </div>
    </article>
  )
}

/* ---------- 단어 (색인 + 카드) ---------- */

type Group = { id: string; level: string; letter: string; items: V[] }
function grouped(list: V[]): Group[] {
  const out: Group[] = []
  for (const v of list) {
    const g = out[out.length - 1]
    if (g && g.level === v.level && g.letter === v.letter) g.items.push(v)
    else out.push({ id: `vb-s-${v.level || 'x'}-${v.letter}`, level: v.level, letter: v.letter, items: [v] })
  }
  return out
}

const STEP = 240

function Terms({ list, ctx, empty }: { list: V[]; ctx: Ctx; empty: string }) {
  const groups = useMemo(() => grouped(list), [list])
  const [shown, setShown] = useState(STEP)
  const jump = useRef<string | null>(null)
  const bodyRef = useRef<HTMLDivElement>(null)

  // 2000개도 끊기지 않게 조금씩 그림
  useEffect(() => {
    if (shown >= list.length) return
    const t = setTimeout(() => setShown((s) => s + STEP), 40)
    return () => clearTimeout(t)
  }, [shown, list.length])

  // 아직 안 그린 글자로 건너뛰면, 그린 다음에 그 자리로
  useEffect(() => {
    if (!jump.current) return
    const el = document.getElementById(jump.current)
    if (el) {
      el.scrollIntoView({ block: 'start', behavior: 'smooth' })
      jump.current = null
    }
  })

  if (!list.length) return <p className="vb-empty">{empty}</p>

  let count = 0
  const visible: Group[] = []
  for (const g of groups) {
    if (count >= shown) break
    visible.push(count + g.items.length > shown ? { ...g, items: g.items.slice(0, shown - count) } : g)
    count += g.items.length
  }
  const go = (g: Group) => {
    jump.current = g.id
    let n = 0
    for (const x of groups) {
      n += x.items.length
      if (x.id === g.id) break
    }
    if (n > shown) setShown(n)
    else {
      document.getElementById(g.id)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
      jump.current = null
    }
  }

  return (
    <div className="vb-desk">
      <nav className="vb-index" aria-label="색인">
        {LEVELS.filter((l) => groups.some((g) => g.level === l)).map((l) => (
          <div key={l || 'x'} className="vb-ix-part">
            <h4>{l || '기타'}</h4>
            <div className="vb-ix">
              {groups
                .filter((g) => g.level === l)
                .map((g) => (
                  <button key={g.id} onClick={() => go(g)}>
                    {g.letter}
                    <small>{g.items.length}</small>
                  </button>
                ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="vb-body" ref={bodyRef}>
        {visible.map((g, i) => {
          const head = i === 0 || g.level !== visible[i - 1].level
          const total = list.filter((v) => v.level === g.level).length
          return (
            <div key={g.id}>
              {head && (
                <div className="vb-part-h">
                  <h2>{g.level ? `Level ${g.level}` : '레벨 없음'}</h2>
                  <p>
                    {LEVEL_NAME[g.level]} 단어 · {total.toLocaleString()} words
                  </p>
                </div>
              )}
              <section className="vb-sec" id={g.id}>
                <div className="vb-sec-h">
                  <span className="L">{g.letter}</span>
                  <span className="meta">
                    {g.level || '기타'} · {groups.find((x) => x.id === g.id)?.items.length} words
                  </span>
                </div>
                <div className="vb-cards">
                  {g.items.map((v) => (
                    <Card key={v.it.id} v={v} ctx={ctx} />
                  ))}
                </div>
              </section>
            </div>
          )
        })}
        {shown < list.length && <p className="vb-empty">나머지 {(list.length - shown).toLocaleString()}개 펼치는 중…</p>}
      </div>
    </div>
  )
}

/* ---------- 플래시카드 ---------- */

function shuffle<T>(a: T[]) {
  const b = a.slice()
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[b[i], b[j]] = [b[j], b[i]]
  }
  return b
}

function Flash({ list, ctx, review }: { list: V[]; ctx: Ctx; review: (id: string, lv: '모름' | '헷갈림' | '앎') => void }) {
  const [front, setFrontRaw] = useState<'en' | 'ko'>(() => store.get('front', 'en') as 'en' | 'ko')
  const [mixed, setMixed] = useState(false)
  const [unknown, setUnknown] = useState(false)
  const [order, setOrder] = useState<string[]>(() => list.map((v) => v.it.id))
  const [i, setI] = useState(0)
  const [flip, setFlip] = useState(false)
  const setFront = (f: 'en' | 'ko') => (setFrontRaw(f), store.set('front', f), setFlip(false))
  const byId = useMemo(() => new Map(list.map((v) => [v.it.id, v])), [list])
  const ids = order.filter((id) => byId.has(id) && (!unknown || byId.get(id)!.known !== 'k'))
  const n = ids.length
  const at = n ? Math.min(i, n - 1) : 0
  const v = n ? byId.get(ids[at])! : null
  const k = list.filter((x) => x.known === 'k').length
  const r = list.filter((x) => x.known === 'r').length
  const pct = (x: number) => (list.length ? `${((x / list.length) * 100).toFixed(2)}%` : '0%')

  const move = (d: number) => {
    if (!n) return
    setI((at + d + n) % n)
    setFlip(false)
  }
  const mark = (m: 'k' | 'r') => {
    if (!v) return
    review(v.it.id, m === 'k' ? '앎' : '모름')
    setFlip(false)
    // "모르는 것만"이면 외운 카드는 빠지므로 자리 그대로, 아니면 다음 장
    if (!(unknown && m === 'k')) setI((at + 1) % Math.max(n, 1))
  }

  const keys = useRef({ move, mark, flip: () => setFlip((f) => !f) })
  useEffect(() => {
    keys.current = { move, mark, flip: () => setFlip((f) => !f) }
  })
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches?.('input,textarea,select')) return
      if (e.key === ' ') {
        e.preventDefault()
        keys.current.flip()
      }
      else if (e.key === 'ArrowRight') keys.current.move(1)
      else if (e.key === 'ArrowLeft') keys.current.move(-1)
      else if (e.key === 'k' || e.key === 'K') keys.current.mark('k')
      else if (e.key === 'j' || e.key === 'J') keys.current.mark('r')
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])

  const badge = v?.known ? <span className={`vb-fc-status ${v.known === 'k' ? 'st-k' : 'st-r'}`}>{v.known === 'k' ? '외움' : '다시 보기'}</span> : null

  return (
    <div className="vb-fc">
      <div className="vb-fc-bar">
        <div className="vb-seg" role="group" aria-label="앞면">
          <button aria-pressed={front === 'en'} onClick={() => setFront('en')}>
            앞면: English
          </button>
          <button aria-pressed={front === 'ko'} onClick={() => setFront('ko')}>
            앞면: 한국어
          </button>
        </div>
        <div className="vb-chips">
          <button
            className="vb-chip"
            aria-pressed={mixed}
            onClick={() => {
              setOrder(mixed ? list.map((x) => x.it.id) : shuffle(list.map((x) => x.it.id)))
              setMixed(!mixed)
              setI(0)
              setFlip(false)
            }}
          >
            섞기
          </button>
          <button className="vb-chip" aria-pressed={unknown} onClick={() => (setUnknown(!unknown), setI(0), setFlip(false))}>
            모르는 것만
          </button>
        </div>
      </div>
      <div className="vb-fc-bar">
        <span className="vb-prog">
          {n ? `${at + 1} / ${n}` : '0 / 0'} · 외움 {k} · 다시 보기 {r} · 전체 {list.length.toLocaleString()}
        </span>
      </div>
      <div className="vb-pbar" aria-hidden>
        <i style={{ width: pct(k), background: 'var(--syn-fg)' }} />
        <i style={{ width: pct(r), background: 'var(--peach-fg)' }} />
      </div>
      {!v ? (
        <div className="vb-flip front">
          <p className="hint">{unknown ? '이 묶음은 모두 "외움"이에요. "모르는 것만"을 끄면 다시 볼 수 있어요.' : '맞는 카드가 없어요.'}</p>
        </div>
      ) : !flip ? (
        <button className="vb-flip front" onClick={() => setFlip(true)}>
          {front === 'en' ? (
            <>
              <span className="vb-tag">
                {v.pos} <Lv l={v.level} />
              </span>
              <p className="big">
                <span className="vb-hlt">{v.en}</span>
              </p>
            </>
          ) : (
            <>
              <span className="vb-tag">{v.pos}</span>
              <div className="kobig">
                {v.ko.length ? v.ko.map(([p, t], j) => (
                  <div key={j}>
                    {p && <span className="pos">{p}</span>} {t}
                  </div>
                )) : <div>{v.def || '(뜻 없음)'}</div>}
              </div>
            </>
          )}
          {badge}
          <span className="hint">눌러서 뒤집기 · Space</span>
        </button>
      ) : (
        <div className="vb-flip back" onClick={(e) => (e.target as HTMLElement).closest('button') || setFlip(false)}>
          <Card v={v} ctx={ctx} flat />
        </div>
      )}
      <div className="vb-fc-nav">
        <div className="grp">
          <button className="vb-btn" onClick={() => move(-1)}>
            ← 이전
          </button>
          <button className="vb-btn" onClick={() => move(1)}>
            다음 →
          </button>
        </div>
        <div className="grp">
          <button className="vb-btn again" onClick={() => mark('r')}>
            다시 보기 (J)
          </button>
          <button className="vb-btn know" onClick={() => mark('k')}>
            외웠어요 (K)
          </button>
        </div>
      </div>
      <p className="vb-keys">
        <kbd>Space</kbd> 뒤집기 · <kbd>←</kbd> <kbd>→</kbd> 넘기기 · <kbd>K</kbd> 외움 · <kbd>J</kbd> 다시 보기 — 표시는 "외우기" 복습 일정에도 그대로 반영돼요.
      </p>
    </div>
  )
}

/* ---------- 퀴즈 ---------- */

function SecPicker({ groups, cur, onPick }: { groups: Group[]; cur: string; onPick: (id: string) => void }) {
  return (
    <div className="vb-lchips" role="group" aria-label="구역">
      {groups.map((g, i) => {
        const head = i === 0 || g.level !== groups[i - 1].level
        return (
          <span key={g.id} className="vb-lchip-wrap">
            {head && <span className="pl">{g.level || '기타'}</span>}
            <button aria-pressed={g.id === cur} onClick={() => onPick(g.id)} title={`${g.level || '기타'} · ${g.letter} · ${g.items.length}개`}>
              {g.letter}
            </button>
          </span>
        )
      })}
    </div>
  )
}

function question(v: V) {
  const base = v.en.split(/[ ,]/)[0].toLowerCase()
  const stem = base.length > 4 ? base.slice(0, base.length - (base.endsWith('e') ? 1 : 2)) : base
  for (const s of v.ex) {
    const m = stem ? s.match(new RegExp(`\\b${reEsc(stem)}[a-z]*`, 'i')) : null
    if (m && m.index !== undefined)
      return {
        type: '빈칸 채우기',
        q: (
          <>
            {s.slice(0, m.index)}
            <span className="blank" />
            {s.slice(m.index + m[0].length)}
          </>
        ),
        hint: v.ko.map((k) => k[1]).join(' / ').slice(0, 60),
        a: m[0].toLowerCase() !== v.en.toLowerCase() ? `${m[0]} (← ${v.en})` : m[0],
      }
  }
  return {
    type: '이 뜻의 단어는?',
    q: v.ko.length ? (
      v.ko.map(([p, t], i) => (
        <div key={i}>
          {p && <span className="pos">{p}</span>} {t}
        </div>
      ))
    ) : (
      v.def || '(뜻 없음)'
    ),
    hint: v.pos,
    a: v.en,
  }
}

function Quiz({ list }: { list: V[] }) {
  const groups = useMemo(() => grouped(list), [list])
  const [cur, setCur] = useState('')
  const [open, setOpen] = useState<Set<string>>(new Set())
  if (!groups.length) return <p className="vb-empty">맞는 단어가 없어요.</p>
  const sec = groups.find((g) => g.id === cur) ?? groups[0]
  const toggle = (id: string) => setOpen((o) => (o.has(id) ? (o.delete(id), new Set(o)) : new Set(o.add(id))))
  return (
    <div className="vb-quiz">
      <div className="vb-quiz-top">
        <SecPicker groups={groups} cur={sec.id} onPick={(id) => (setCur(id), setOpen(new Set()))} />
        <div className="vb-chips">
          <button className="vb-chip" onClick={() => setOpen(new Set(sec.items.map((v) => v.it.id)))}>
            답 모두 보기
          </button>
          <button className="vb-chip" onClick={() => setOpen(new Set())}>
            모두 가리기
          </button>
        </div>
      </div>
      <p className="vb-note">
        {sec.level || '기타'} · {sec.letter} — {sec.items.length}문제. 예문에 단어가 있으면 빈칸 채우기, 없으면 한국어 뜻을 보고 단어 맞히기.
      </p>
      <div className="vb-qs">
        {sec.items.map((v, i) => {
          const Q = question(v)
          const shown = open.has(v.it.id)
          return (
            <div key={v.it.id} className="vb-q">
              <div className="qh">
                <span className="qn">{String(i + 1).padStart(2, '0')}</span>
                <div className="qt">
                  <div className="qhint">
                    {Q.type}
                    {Q.hint ? ` · ${Q.hint}` : ''}
                  </div>
                  <div>{Q.q}</div>
                </div>
              </div>
              <button className="abtn" aria-expanded={shown} onClick={() => toggle(v.it.id)}>
                {shown ? '답 가리기' : '답 보기'}
              </button>
              {shown && (
                <div className="ans">
                  <b>{Q.a}</b>
                  {v.ex[0] && <div className="qhint">{v.ex[0]}</div>}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ---------- 비교 ---------- */

function Compare({ list, ctx }: { list: V[]; ctx: Ctx }) {
  const P = LEVELS.filter((l) => list.some((v) => v.level === l))
  if (!list.length) return <p className="vb-empty">맞는 단어가 없어요.</p>
  const posCat = (v: V) => {
    const ps = [...new Set(v.pos.split(/[ ,/]+/).filter((x) => /\./.test(x)))]
    return ps.length > 1 ? 'Multiple' : ps[0] || 'Other'
  }
  const cats = ['n.', 'v.', 'adj.', 'adv.', 'Multiple', 'Other']
  const posLabel: Record<string, string> = { 'n.': '명사 (n.)', 'v.': '동사 (v.)', 'adj.': '형용사 (adj.)', 'adv.': '부사 (adv.)', Multiple: '품사 둘 이상', Other: 'prep. · pron. · det. · conj. 등' }
  const count = (f: (v: V) => boolean, p: string) => list.filter((v) => v.level === p && f(v)).length
  const row = (key: string, label: ReactNode, f: (v: V) => boolean) => (
    <tr key={key}>
      <td>{label}</td>
      {P.map((p) => (
        <td key={p} className="n">
          {count(f, p)}
        </td>
      ))}
      <td className="n">
        <b>{list.filter(f).length}</b>
      </td>
    </tr>
  )
  const head = (first: string) => (
    <thead>
      <tr>
        <th>{first}</th>
        {P.map((p) => (
          <th key={p}>{p ? <Lv l={p} /> : '기타'}</th>
        ))}
        <th>합계</th>
      </tr>
    </thead>
  )
  const letters = [...new Set(list.map((v) => v.letter))].sort()
  const hard = list.filter((v) => v.known === 'r').slice(0, 60)
  return (
    <div className="vb-cmp">
      <div>
        <h3>품사별 레벨</h3>
        <p>지금 고른 범위의 단어가 품사와 레벨로 어떻게 나뉘는지.</p>
        <div className="vb-tw">
          <table>
            {head('품사')}
            <tbody>
              {cats.map((c) => row(c, posLabel[c], (v) => (cats.includes(posCat(v)) ? posCat(v) : 'Other') === c))}
              {row('total', <b>합계</b>, () => true)}
            </tbody>
          </table>
        </div>
      </div>
      <div>
        <h3>외우기 진도</h3>
        <p>플래시카드 · 외우기에서 표시한 결과. 다른 기기에서 표시한 것도 함께 보여요.</p>
        <div className="vb-tw">
          <table>
            {head('상태')}
            <tbody>
              {row('외움', '외움', (v) => v.known === 'k')}
              {row('다시 보기', '다시 보기', (v) => v.known === 'r')}
              {row('아직 안 봄', '아직 안 봄', (v) => !v.known)}
              {row('★ 별표', '★ 별표', (v) => v.star)}
            </tbody>
          </table>
        </div>
      </div>
      {!!hard.length && (
        <div>
          <h3>다시 볼 단어</h3>
          <p>"다시 보기"로 표시한 단어 (최대 60개). 눌러서 카드 보기.</p>
          <div className="vb-tw">
            <table>
              <thead>
                <tr>
                  <th>단어</th>
                  <th>품사 · 레벨</th>
                  <th>뜻 (KO)</th>
                </tr>
              </thead>
              <tbody>
                {hard.map((v) => (
                  <tr key={v.it.id}>
                    <td>
                      <button className="vb-w" onClick={() => ctx.openSide(v.it.id)}>
                        {v.en}
                      </button>
                    </td>
                    <td>
                      {v.pos} <Lv l={v.level} />
                    </td>
                    <td>{v.ko.map((k) => k[1]).join(' / ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <div>
        <h3>글자별 단어 수</h3>
        <p>글자 머리마다 몇 개씩 있는지.</p>
        <div className="vb-tw">
          <table>
            {head('글자')}
            <tbody>
              {letters.map((l) => row(l, <span className="vb-w">{l}</span>, (v) => v.letter === l))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

/* ---------- 마인드맵 ---------- */

const PAST = [
  ['#fde8ef', '#c2477a'],
  ['#e3f5ec', '#2a8a62'],
  ['#e3f0fa', '#2b74a8'],
  ['#fff5c9', '#a07d00'],
  ['#ece8fb', '#5f4bb0'],
  ['#ffe9dc', '#bf5f27'],
  ['#f1e6fb', '#8b48b8'],
  ['#e5f4d6', '#4f8a22'],
  ['#dff4f6', '#1f8290'],
  ['#fbe3e0', '#b8443a'],
]

function MindMap({ list, q, sel, ctx }: { list: V[]; q: string; sel: string | null; ctx: Ctx }) {
  const groups = useMemo(() => grouped(list), [list])
  const [cur, setCur] = useState('')
  if (!groups.length) return <p className="vb-empty">지금 고른 레벨 · 별표에 단어가 없어요.</p>
  const sec = groups.find((g) => g.id === cur) ?? groups[0]
  const gm: { k: string; items: V[] }[] = []
  for (const v of sec.items) {
    const k = v.en.slice(0, 2).toLowerCase()
    const g = gm[gm.length - 1]
    if (g && g.k === k) g.items.push(v)
    else gm.push({ k, items: [v] })
  }
  const rowH = 34, boxH = 26, gGap = 12, top = 20
  const rootX = 16, rootW = 150, gX = 230, gW = 74, tX = 380, tW = 290, width = tX + tW + 20
  let y = top
  const gs = gm.map((g, gi) => {
    const ys = g.items.map((_, j) => y + j * rowH + boxH / 2)
    y += g.items.length * rowH + gGap
    return { ...g, ys, cy: (ys[0] + ys[ys.length - 1]) / 2, col: PAST[gi % PAST.length] }
  })
  const height = y + top
  const rootY = (gs[0].cy + gs[gs.length - 1].cy) / 2
  const curve = (x1: number, y1: number, x2: number, y2: number) => {
    const mx = (x1 + x2) / 2
    return `M${x1} ${y1} C${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`
  }
  const nMatch = q ? sec.items.filter((v) => v.hay.includes(q)).length : null
  return (
    <div className="vb-mm">
      <SecPicker groups={groups} cur={sec.id} onPick={setCur} />
      <p className="vb-note">
        레벨 → 글자 → 앞 두 글자 묶음 → 단어. 단어를 누르면 카드가 열려요.
        {nMatch !== null && (
          <>
            {' '}
            여기서 “{q}”와 맞는 단어 <b>{nMatch}</b>개 / {sec.items.length}개.
          </>
        )}
      </p>
      <div className="vb-mm-box">
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${sec.level} ${sec.letter} 마인드맵`}>
          {gs.map((g) => (
            <g key={`l-${g.k}`}>
              <path d={curve(rootX + rootW, rootY, gX, g.cy)} fill="none" stroke={g.col[1]} strokeWidth={2.2} strokeOpacity={0.75} />
              {g.ys.map((ty, j) => (
                <path key={j} d={curve(gX + gW, g.cy, tX, ty)} fill="none" stroke={g.col[1]} strokeWidth={1.3} strokeOpacity={0.75} />
              ))}
            </g>
          ))}
          <g>
            <rect x={rootX} y={rootY - 34} width={rootW} height={68} rx={12} fill="#1c1a24" />
            <text x={rootX + rootW / 2} y={rootY - 6} textAnchor="middle" fill="#fff" fontWeight={800} fontSize={26} className="vb-head-font">
              {sec.level || '기타'} · {sec.letter}
            </text>
            <text x={rootX + rootW / 2} y={rootY + 20} textAnchor="middle" fill="#d9d5e6" fontSize={12} className="vb-mono-font">
              {sec.items.length} words
            </text>
          </g>
          {gs.map((g) => (
            <g key={`g-${g.k}`}>
              <rect x={gX} y={g.cy - 15} width={gW} height={30} rx={15} fill={g.col[0]} stroke={g.col[1]} strokeWidth={1.5} />
              <text x={gX + gW / 2} y={g.cy + 5} textAnchor="middle" fill="#1c1a24" fontWeight={600} fontSize={13} className="vb-mono-font">
                {g.k}–
              </text>
              {g.items.map((v, j) => {
                const ty = g.ys[j] - boxH / 2
                const dim = q && !v.hay.includes(q)
                const kn = (v.ko[0]?.[1] ?? v.def).split(/[;,]/)[0]
                return (
                  <g
                    key={v.it.id}
                    className={`tn ${dim ? 'dim' : ''} ${sel === v.it.id ? 'sel' : ''}`}
                    tabIndex={0}
                    role="button"
                    aria-label={`${v.en} ${kn}`}
                    onClick={() => ctx.openSide(v.it.id)}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), ctx.openSide(v.it.id))}
                  >
                    <rect x={tX} y={ty} width={tW} height={boxH} rx={7} fill={g.col[0]} stroke={g.col[1]} strokeWidth={1.2} />
                    <text x={tX + 10} y={ty + 17.5} fontSize={13.5} fill="#1c1a24">
                      <tspan fontWeight={700} className="vb-head-font">
                        {v.en}
                      </tspan>
                      <tspan dx={8} fill="#5d586b" fontSize={12.5}>
                        {kn.length > 18 ? `${kn.slice(0, 17)}…` : kn}
                      </tspan>
                    </text>
                  </g>
                )
              })}
            </g>
          ))}
        </svg>
      </div>
    </div>
  )
}
