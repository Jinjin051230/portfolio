import { useMemo, useState } from 'react'
import { today } from '../../lib/storage'
import { Icon } from '../icons'
import { aiReason, aiSlang, useAI, type SlangCard } from '../ai'
import { weekStart } from '../librarian'
import { blankSlang, emptySlang, parseSlang, slangPatch, TONE } from '../slang'
import { fmtDate, useLibrary, type Item } from '../store'
import { matches, speak, useSelected } from '../util'
import { AreaField, Empty, TextField, type ViewProps } from './shared'
import './slang.css'

/*
 * 3F 슬랭 사전 — 영어 슬랭(Gen Z · 인터넷 말)을 넣으면
 *   뜻 · 한국어로는 뭐라고 하는지 · 언제 쓰는지 · 표준 영어로 바꾼 문장 · (내 문장 고쳐 보기)
 *   저장은 허락받은 뒤. 저장한 날짜(date)로 4F 주간 리캡에 "이번 주 슬랭"이 들어감
 *   단어장처럼: 슬랭만 적고 Enter 면 바로 저장 → 칸은 직접 채우고, 사서가 켜져 있으면 빈 칸만 채워 달라기 (허락 후)
 */

type Filter = 'all' | 'week' | 'star'

export function SlangLab({ floor, section }: ViewProps) {
  const { items, add, update, remove } = useLibrary()
  const list = useMemo(
    () => items.filter((it) => it.floor === floor.id && it.section === section.key).sort((a, b) => (b.date ?? b.createdAt).localeCompare(a.date ?? a.createdAt)),
    [items, floor.id, section.key],
  )
  const [cur, setSel] = useSelected(list)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const week = weekStart(today())
  const inWeek = (it: Item) => (it.date ?? it.createdAt.slice(0, 10)) >= week
  const shown = list.filter((it) => matches(it, q) && (filter === 'all' || (filter === 'week' && inWeek(it)) || (filter === 'star' && it.fields?.star === '1')))
  const thisWeek = list.filter(inWeek).length
  const [newTerm, setNewTerm] = useState('')
  const find = (term: string) => list.find((it) => it.title.trim().toLowerCase() === term.trim().toLowerCase())
  /** 슬랭 하나 저장 (이미 있으면 그 카드를 엶) */
  const save = (card: SlangCard, context: string) => {
    const had = find(card.term)
    if (had) return setSel(had.id)
    const it = add({
      floor: floor.id,
      section: section.key,
      title: card.term,
      body: card.meaning,
      date: today(),
      tags: [card.tone],
      fields: { ko: card.ko, card: JSON.stringify(card), ...(context ? { context } : {}), ...(card.mine.slang ? { tries: JSON.stringify([{ ...card.mine, date: today() }]) } : {}) },
    })
    setSel(it.id)
  }

  return (
    <div className="lw-split sg">
      <aside className="lw-side sg-side">
        <button className={`lw-btn ${cur ? 'ghost' : ''}`} onClick={() => setSel(null)}>
          <Icon name="plus" size={15} /> 새 슬랭 물어보기
        </button>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!newTerm.trim()) return
            save(blankSlang(newTerm.trim()), '')
            setNewTerm('')
          }}
        >
          <input className="lw-search" value={newTerm} onChange={(e) => setNewTerm(e.target.value)} placeholder="+ 새 슬랭 바로 저장 (Enter)" aria-label="새 슬랭" />
        </form>
        <input className="lw-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="저장한 슬랭 찾기 (영어 · 한국어)" />
        <div className="lw-seg small">
          {(
            [
              ['all', `전체 ${list.length}`],
              ['week', `이번 주 ${thisWeek}`],
              ['star', '★'],
            ] as [Filter, string][]
          ).map(([k, label]) => (
            <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>
              {label}
            </button>
          ))}
        </div>
        {!list.length && <Empty>아직 저장한 슬랭이 없어요.</Empty>}
        {!!list.length && !shown.length && <Empty>맞는 슬랭이 없어요.</Empty>}
        {shown.map((it) => (
          <button key={it.id} className={`lw-side-item ${cur?.id === it.id ? 'on' : ''}`} onClick={() => setSel(it.id)}>
            <b>
              {it.fields?.star === '1' && '★ '}
              {it.title}
            </b>
            <small>{it.fields?.ko || it.body.slice(0, 40)}</small>
          </button>
        ))}
        <small className="lw-note sg-weeknote">저장한 슬랭은 그 주의 4F 주간 리캡에 들어가요.</small>
      </aside>
      {cur ? (
        <Saved key={cur.id} it={cur} update={update} remove={() => (remove(cur.id), setSel(null))} />
      ) : (
        <Ask
          onSave={save}
          existing={find}
          open={(id) => setSel(id)}
        />
      )}
    </div>
  )
}

/** 새 슬랭 묻기 → 미리보기 → 저장 */
function Ask({ onSave, existing, open }: { onSave: (c: SlangCard, context: string) => void; existing: (term: string) => Item | undefined; open: (id: string) => void }) {
  const ai = useAI()
  const [term, setTerm] = useState('')
  const [context, setContext] = useState('')
  const [sentence, setSentence] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [draft, setDraft] = useState<SlangCard | null>(null)
  const had = term.trim() ? existing(term) : undefined

  const ask = async () => {
    if (!term.trim()) return
    setBusy(true)
    setMsg('')
    setDraft(null)
    const out = await aiSlang({ term: term.trim(), context: context.trim(), sentence: sentence.trim() })
    setBusy(false)
    if (out) setDraft(out)
    else setMsg(`사서에게 묻지 못했어요 — ${aiReason()}`)
  }

  return (
    <div className="lw-editor lw-scroll sg-main">
      <div className="sg-ask">
        <label className="lw-field">
          <span>슬랭 · 줄임말</span>
          <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="예: rizz · no cap · it's giving · lowkey · fr" onKeyDown={(e) => e.key === 'Enter' && void ask()} autoFocus />
        </label>
        <label className="lw-field">
          <span>본 곳 · 상황 (선택)</span>
          <input value={context} onChange={(e) => setContext(e.target.value)} placeholder="예: 틱톡 댓글 · 친구 문자 · 드라마 대사" />
        </label>
        <label className="lw-field">
          <span>내 문장 (선택) — 써 보면 맞게 썼는지 · 표준 영어로는 어떻게 되는지 알려 줘요</span>
          <textarea rows={2} value={sentence} onChange={(e) => setSentence(e.target.value)} placeholder="예: That party was bussin, no cap." />
        </label>
        <div className="lw-actions">
          <button className="lw-btn" disabled={busy || !term.trim()} onClick={ask}>
            <Icon name="librarian" size={15} /> {busy ? '사서가 찾아보는 중…' : '사서에게 묻기'}
          </button>
          <button className="lw-btn ghost" disabled={busy || !term.trim()} onClick={() => onSave(blankSlang(term.trim()), context.trim())} title="뜻은 저장한 뒤 직접 채워요">
            <Icon name="check" size={15} /> 바로 저장
          </button>
          {had && (
            <button className="lw-btn ghost small" onClick={() => open(had.id)}>
              이미 저장한 "{had.title}" 보기
            </button>
          )}
          {msg && <small className="lw-note">{msg}</small>}
          {!ai.on && !msg && <small className="lw-note">{aiReason()} — "바로 저장" 하고 뜻은 직접 채울 수 있어요.</small>}
        </div>
      </div>

      {draft ? (
        <div className="lw-proposal recap sg-draft">
          <small className="lw-why">사서 제안 — 마음에 들면 저장하세요. 저장하면 이번 주 리캡에 들어가요.</small>
          <CardView c={draft} />
          <div className="lw-actions">
            <button className="lw-btn" onClick={() => onSave(draft, context.trim())}>
              <Icon name="check" size={15} /> 저장
            </button>
            <button className="lw-btn ghost" onClick={() => setDraft(null)}>
              버리기
            </button>
          </div>
        </div>
      ) : (
        !busy && (
          <div className="sl-intro">
            <Icon name="bubble" size={34} />
            <p>
              영어 슬랭을 넣으면 <b>무슨 뜻인지</b>, <b>한국어로는 뭐라고 하는지</b>, <b>언제 쓰는지</b>,
              <br />
              그리고 같은 말을 <b>표준 영어</b>로 하면 어떻게 되는지 알려 줘요.
            </p>
          </div>
        )
      )}
    </div>
  )
}

type Try = SlangCard['mine'] & { date: string }

/** 저장한 슬랭 — 카드 · 내 문장 써 보기 */
function Saved({ it, update, remove }: { it: Item; update: ReturnType<typeof useLibrary>['update']; remove: () => void }) {
  const c = parseSlang(it)
  const tries: Try[] = (() => {
    try {
      return JSON.parse(it.fields?.tries ?? '[]') as Try[]
    } catch {
      return []
    }
  })()
  const [sentence, setSentence] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const star = it.fields?.star === '1'
  const ai = useAI()
  const card = c ?? { ...blankSlang(it.title), meaning: it.body, ko: it.fields?.ko ?? '' }
  const empty = emptySlang(card)
  const [edit, setEdit] = useState(empty.includes('meaning'))
  const [fill, setFill] = useState<Partial<SlangCard> | 'wait' | null>(null)
  const set = (patch: Partial<SlangCard>) => update(it.id, slangPatch(it, { ...card, ...patch }))
  const askFill = async () => {
    setFill('wait')
    setMsg('')
    const out = await aiSlang({ term: card.term, context: it.fields?.context })
    if (!out) return setFill(null), setMsg(`사서에게 묻지 못했어요 — ${aiReason()}`)
    // 빈 칸만 제안 (내가 쓴 칸은 건드리지 않음) · 뜻이 비어 있던 새 카드면 말투도
    const p: Partial<SlangCard> = Object.fromEntries(empty.map((k) => [k, out[k]]))
    if (empty.includes('meaning')) p.tone = out.tone
    setFill(p)
  }

  const tryIt = async () => {
    if (!sentence.trim()) return
    setBusy(true)
    setMsg('')
    const out = await aiSlang({ term: it.title, context: it.fields?.context, sentence: sentence.trim() })
    setBusy(false)
    if (!out?.mine.slang) return setMsg(`확인하지 못했어요 — ${aiReason()}`)
    update(it.id, { fields: { ...it.fields, tries: JSON.stringify([{ ...out.mine, date: today() }, ...tries]) } })
    setSentence('')
  }

  return (
    <div className="lw-editor lw-scroll sg-main">
      <div className="sg-saved-h">
        <small>{fmtDate(it.date ?? it.createdAt)}에 저장</small>
        <button className={`lw-btn ghost small ${star ? 'on' : ''}`} onClick={() => update(it.id, { fields: { ...it.fields, star: star ? '' : '1' } })} aria-pressed={star}>
          {star ? '★ 별표 빼기' : '☆ 별표'}
        </button>
      </div>
      {edit ? <SlangEdit c={card} set={set} context={it.fields?.context ?? ''} setContext={(v) => update(it.id, { fields: { ...it.fields, context: v } })} /> : <CardView c={card} />}
      <div className="lw-actions">
        <button className="lw-btn ghost small" onClick={() => setEdit((e) => !e)}>
          {edit ? '카드로 보기' : '직접 고치기'}
        </button>
        {fill && fill !== 'wait' ? null : ai.on && empty.length ? (
          <button className="lw-btn ghost small" onClick={askFill} disabled={fill === 'wait'}>
            <Icon name="librarian" size={14} /> {fill === 'wait' ? '사서가 찾아보는 중…' : `사서에게 빈 칸 ${empty.length}개 채워 달라기`}
          </button>
        ) : (
          empty.length > 0 && <small className="lw-note">직접 채우면 바로 저장돼요.{!ai.on && ' (AI 사서가 켜지면 빈 칸 채우기를 부탁할 수 있어요)'}</small>
        )}
      </div>
      {fill && fill !== 'wait' && (
        <div className="lw-proposal recap">
          <small className="lw-why">사서 제안 — 빈 칸에 이렇게 채우겠습니다. 채울까요?</small>
          <CardView c={{ ...card, ...fill }} />
          <div className="lw-actions">
            <button className="lw-btn" onClick={() => (set(fill), setFill(null), setEdit(false))}>
              채우기
            </button>
            <button className="lw-btn ghost" onClick={() => setFill(null)}>
              버리기
            </button>
          </div>
        </div>
      )}

      <div className="sg-try">
        <h3>
          <b>{it.title}</b> 로 내 문장 써 보기
        </h3>
        <textarea rows={2} value={sentence} onChange={(e) => setSentence(e.target.value)} placeholder={card.examples[0]?.slang ? `예: ${card.examples[0].slang}` : ''} onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === 'Enter' && void tryIt()} />
        <div className="lw-actions">
          <button className="lw-btn" disabled={busy || !sentence.trim()} onClick={tryIt}>
            <Icon name="librarian" size={15} /> {busy ? '사서가 보는 중…' : '맞게 썼는지 · 표준 영어로 (⌘↵)'}
          </button>
          {msg && <small className="lw-note">{msg}</small>}
        </div>
        {tries.map((t, i) => (
          <Mine key={i} m={t} date={t.date} />
        ))}
      </div>

      <button className="lw-link danger" onClick={remove}>
        <Icon name="trash" size={13} /> 지우기
      </button>
    </div>
  )
}

function Say({ text }: { text: string }) {
  return (
    <button className="sl-say" onClick={() => speak(text)} aria-label="듣기">
      <Icon name="speaker" size={13} />
    </button>
  )
}

/** 사서가 만든 슬랭 카드 */
function CardView({ c }: { c: SlangCard }) {
  const tone = TONE[c.tone] ?? TONE.casual
  return (
    <div className="sg-card">
      <div className="sg-head">
        <h2>{c.term}</h2>
        <Say text={c.term} />
        <span className={`sg-tone ${c.tone}`}>{tone}</span>
      </div>
      {(c.ko || c.koNote) && (
        <div className="sg-ko">
          <small>한국어로는</small>
          <b>{c.ko}</b>
          {c.koNote && <p>{c.koNote}</p>}
        </div>
      )}
      {!c.ko && !c.meaning && <p className="lw-note">아직 뜻을 안 적었어요 — "직접 고치기"로 채워요.</p>}
      <div className="sg-rows">
        {c.meaning && (
          <div>
            <small>무슨 뜻</small>
            <p>{c.meaning}</p>
          </div>
        )}
        {c.when && (
          <div>
            <small>언제 쓰나</small>
            <p>{c.when}</p>
          </div>
        )}
        {c.origin && (
          <div>
            <small>어디서 나온 말</small>
            <p>{c.origin}</p>
          </div>
        )}
        {c.caution && (
          <div className="warn">
            <small>조심</small>
            <p>{c.caution}</p>
          </div>
        )}
      </div>
      {c.examples.some((e) => e.slang.trim()) && (
        <div className="sg-ex">
          <div className="sg-ex-h">
            <small>슬랭으로</small>
            <small>표준 영어로</small>
          </div>
          {c.examples.map((e, i) => (
            <div key={i} className="sg-ex-row">
              <p className="slang">
                {e.slang} <Say text={e.slang} />
              </p>
              <p className="std">
                {e.standard} <Say text={e.standard} />
              </p>
              <small className="ko">{e.ko}</small>
            </div>
          ))}
        </div>
      )}
      {c.mine.slang && <Mine m={c.mine} />}
      {!!c.related.length && (
        <p className="sg-related">
          <small>함께 알면 좋은 말</small> {c.related.join(' · ')}
        </p>
      )}
    </div>
  )
}

function Mine({ m, date }: { m: SlangCard['mine']; date?: string }) {
  return (
    <div className={`sg-mine ${m.ok ? 'ok' : 'no'}`}>
      <div className="sg-mine-h">
        <span className="sl-mark">{m.ok ? '✓' : '✗'}</span>
        <small>{m.ok ? '자연스럽게 썼어요' : '조금 어색해요'}</small>
        {date && <small className="sg-date">{fmtDate(date)}</small>}
      </div>
      <p className="slang">{m.slang}</p>
      {m.fix && (
        <p className="fix">
          → {m.fix} <Say text={m.fix} />
        </p>
      )}
      <p className="std">
        <small>표준 영어</small> {m.standard} <Say text={m.standard} />
      </p>
      <small className="ko">{m.ko}</small>
    </div>
  )
}

/** 단어장처럼 칸을 직접 채우기 — 고치면 바로 저장 */
function SlangEdit({ c, set, context, setContext }: { c: SlangCard; set: (p: Partial<SlangCard>) => void; context: string; setContext: (v: string) => void }) {
  const ex = c.examples.length ? c.examples : [{ slang: '', standard: '', ko: '' }]
  const setEx = (i: number, k: 'slang' | 'standard' | 'ko', v: string) => set({ examples: ex.map((e, j) => (j === i ? { ...e, [k]: v } : e)) })
  return (
    <div className="sg-edit">
      <div className="lw-word-head">
        <input className="lw-word-input" value={c.term} onChange={(e) => set({ term: e.target.value })} aria-label="슬랭" />
        <Say text={c.term} />
      </div>
      <div className="lw-word-grid">
        <TextField label="한국어로는" value={c.ko} placeholder="예: 진심임, 레알" onChange={(v) => set({ ko: v })} />
        <label className="lw-field">
          <span>말투</span>
          <select value={c.tone} onChange={(e) => set({ tone: e.target.value as SlangCard['tone'] })}>
            {Object.entries(TONE).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <AreaField label="무슨 뜻 (영어 · 한국어)" rows={2} value={c.meaning} placeholder="no lie, for real — 거짓말 아니고 진짜로" onChange={(v) => set({ meaning: v })} />
        <AreaField label="언제 쓰나" rows={2} value={c.when} placeholder="친구끼리 말이 진짜라고 강조할 때 (문자 · SNS)" onChange={(v) => set({ when: v })} />
        <TextField label="한국어 느낌 · 메모" value={c.koNote} onChange={(v) => set({ koNote: v })} />
        <TextField label="어디서 나온 말" value={c.origin} onChange={(v) => set({ origin: v })} />
        <TextField label="조심" value={c.caution} placeholder="면접 · 이메일에서는 쓰지 않기" onChange={(v) => set({ caution: v })} />
        <TextField label="본 곳 · 상황" value={context} placeholder="틱톡 댓글 · 친구 문자" onChange={setContext} />
        <TextField label="함께 알면 좋은 말 (쉼표로)" value={c.related.join(', ')} placeholder="fr, deadass" onChange={(v) => set({ related: v.split(',').map((x) => x.trim()).filter(Boolean) })} />
      </div>
      <div className="sg-exedit">
        <small>예문 — 슬랭으로 · 표준 영어로 · 한국어</small>
        {ex.map((e, i) => (
          <div key={i} className="sg-exrow">
            <input value={e.slang} placeholder="That party was bussin, no cap." onChange={(v) => setEx(i, 'slang', v.target.value)} aria-label="슬랭 문장" />
            <input value={e.standard} placeholder="That party was really great, honestly." onChange={(v) => setEx(i, 'standard', v.target.value)} aria-label="표준 영어" />
            <input value={e.ko} placeholder="그 파티 진짜 최고였어." onChange={(v) => setEx(i, 'ko', v.target.value)} aria-label="한국어" />
          </div>
        ))}
        <button className="lw-btn ghost small" onClick={() => set({ examples: [...ex, { slang: '', standard: '', ko: '' }] })}>
          + 예문
        </button>
      </div>
    </div>
  )
}
