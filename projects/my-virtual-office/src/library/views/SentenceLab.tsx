import { useMemo, useState } from 'react'
import { today } from '../../lib/storage'
import { Icon } from '../icons'
import { aiReason, aiSentence, useAI, type SentenceCheck } from '../ai'
import { fmtDate, isDue, useLibrary, useNav, type Item } from '../store'
import { Empty, type ViewProps } from './shared'
import { speak } from '../util'
import './lab.css'

/*
 * 3F 문장 구성 배우기 — 단어장의 단어를 골라 내 문장을 만들고, 사서가 문법 · 뉘앙스를 봐 줌
 * 내가 쓴 문장은 바로 저장(3F patterns, group = 단어). 사서의 고친 문장은 내가 고를 때만 단어 카드 예문에 들어감.
 */

type Filter = 'all' | 'star' | 'due' | 'mine'

const parseCheck = (it: Item): SentenceCheck | null => {
  try {
    return it.fields?.check ? (JSON.parse(it.fields.check) as SentenceCheck) : null
  } catch {
    return null
  }
}

export function SentenceLab({ floor, section }: ViewProps) {
  const { items, add, update, remove } = useLibrary()
  const { focus } = useNav()
  const ai = useAI()
  const words = useMemo(() => items.filter((it) => it.floor === '3F' && it.section === 'words').sort((a, b) => a.title.localeCompare(b.title, 'en', { sensitivity: 'base' })), [items])
  const tries = useMemo(() => items.filter((it) => it.floor === floor.id && it.section === section.key), [items, floor.id, section.key])
  const count = useMemo(() => {
    const m = new Map<string, number>()
    for (const t of tries) if (t.fields?.wordId) m.set(t.fields.wordId, (m.get(t.fields.wordId) ?? 0) + 1)
    return m
  }, [tries])

  const [sel, setSel] = useState<string | null>(() => (focus && words.some((w) => w.id === focus) ? focus : null))
  const [seenFocus, setSeenFocus] = useState(focus)
  if (focus !== seenFocus) {
    setSeenFocus(focus)
    if (focus && words.some((w) => w.id === focus)) setSel(focus)
  }
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [limit, setLimit] = useState(150)
  const ql = q.trim().toLowerCase()
  const shown = words.filter(
    (w) =>
      (!ql || w.title.toLowerCase().includes(ql) || (w.fields?.ko ?? '').includes(q.trim())) &&
      (filter === 'all' || (filter === 'star' && w.fields?.star === '1') || (filter === 'due' && isDue(w)) || (filter === 'mine' && count.has(w.id))),
  )
  const word = words.find((w) => w.id === sel) ?? null

  return (
    <div className="lw-split sl">
      <aside className="lw-side sl-side">
        <input className="lw-search" value={q} onChange={(e) => (setQ(e.target.value), setLimit(150))} placeholder="단어 찾기 (영어 · 한국어)" />
        <div className="lw-seg small">
          {(
            [
              ['all', '전체'],
              ['star', '★'],
              ['due', '오늘 복습'],
              ['mine', '써 본 단어'],
            ] as [Filter, string][]
          ).map(([k, label]) => (
            <button key={k} className={filter === k ? 'on' : ''} onClick={() => (setFilter(k), setLimit(150))}>
              {label}
            </button>
          ))}
        </div>
        {!words.length && <Empty>3F 단어장에 단어를 먼저 넣어 주세요.</Empty>}
        {words.length > 0 && !shown.length && <Empty>맞는 단어가 없어요.</Empty>}
        {shown.slice(0, limit).map((w) => (
          <button key={w.id} className={`lw-side-item ${sel === w.id ? 'on' : ''}`} onClick={() => setSel(w.id)}>
            <b>
              {w.title}
              {count.get(w.id) ? <span className="sl-n">{count.get(w.id)}</span> : null}
            </b>
            <small>{(w.fields?.ko ?? '').split('\n')[0].replace(/^[명동형부전접대관감]\s+/, '').slice(0, 40)}</small>
          </button>
        ))}
        {shown.length > limit && (
          <button className="lw-btn ghost small" onClick={() => setLimit((l) => l + 300)}>
            더 보기 ({(shown.length - limit).toLocaleString()})
          </button>
        )}
      </aside>
      {word ? (
        <Writer key={word.id} word={word} tries={tries.filter((t) => t.fields?.wordId === word.id)} add={add} update={update} remove={remove} />
      ) : (
        <div className="sl-intro">
          <Icon name="puzzle" size={34} />
          <p>
            왼쪽에서 단어를 고르면 그 단어로 문장을 만들어 볼 수 있어요.
            <br />
            사서가 <b>문법</b>이 맞는지, <b>뉘앙스</b>(어감 · 격식 · 자주 쓰는 짝)가 맞는지 봐 줘요.
          </p>
          {!ai.on && <small className="lw-note">{aiReason()} — 그동안은 문장만 저장돼요.</small>}
        </div>
      )}
    </div>
  )
}

function Writer({
  word,
  tries,
  add,
  update,
  remove,
}: {
  word: Item
  tries: Item[]
  add: ReturnType<typeof useLibrary>['add']
  update: ReturnType<typeof useLibrary>['update']
  remove: ReturnType<typeof useLibrary>['remove']
}) {
  const f = word.fields ?? {}
  const [text, setText] = useState('')
  const [context, setContext] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const sorted = [...tries].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const latest = sorted[0]
  const shownId = openId ?? latest?.id ?? null

  // 사서에게 확인 (저장은 따로) — 확인한 문장을 저장하면 확인 결과도 함께
  const [checked, setChecked] = useState<{ sentence: string; check: SentenceCheck } | null>(null)
  const [checkingId, setCheckingId] = useState<string | null>(null)
  const ask = (sentence: string) => aiSentence({ word: word.title, sentence, meaning: f.ko?.split('\n').slice(0, 3).join(' / '), pattern: f.pattern, context: context.trim() })

  const confirm = async () => {
    const sentence = text.trim()
    if (!sentence) return
    setBusy(true)
    setMsg('')
    setChecked(null)
    const out = await ask(sentence)
    setBusy(false)
    if (out) setChecked({ sentence, check: out })
    else setMsg(`확인하지 못했어요 — ${aiReason()}`)
  }

  const save = (raw = text) => {
    const sentence = raw.trim()
    if (!sentence) return
    const out = checked?.sentence === sentence ? checked.check : null
    const it = add({
      floor: '3F',
      section: 'patterns',
      title: sentence,
      body: context.trim(),
      group: word.title,
      date: today(),
      fields: { wordId: word.id, word: word.title, ...(out ? { check: JSON.stringify(out), score: String(out.score), corrected: out.corrected } : {}) },
    })
    setOpenId(it.id)
    setText('')
    setChecked(null)
    setMsg(out ? '확인 결과와 함께 저장했어요.' : '문장을 저장했어요. 아래에서 언제든 사서에게 확인할 수 있어요.')
  }

  /** 이미 저장한 문장을 나중에 확인 */
  const confirmSaved = async (t: Item) => {
    setCheckingId(t.id)
    setMsg('')
    const out = await ask(t.title)
    setCheckingId(null)
    if (out) update(t.id, { fields: { ...t.fields, check: JSON.stringify(out), score: String(out.score), corrected: out.corrected } })
    else setMsg(`확인하지 못했어요 — ${aiReason()}`)
  }

  const toExamples = (s: string) => {
    const ex = (f.examples ?? '').split('\n').filter(Boolean)
    if (ex.includes(s)) return
    update(word.id, { fields: { ...f, examples: [...ex, s].join('\n') } })
    setMsg('단어 카드 예문에 넣었어요.')
  }

  return (
    <div className="lw-editor lw-scroll sl-main">
      <div className="sl-word">
        <div className="sl-word-h">
          <h2>{word.title}</h2>
          {f.pos && <span className="sl-pos">{f.pos}</span>}
          {word.tags?.[0] && <span className="sl-pos">{word.tags[0]}</span>}
          <button className="lw-btn ghost small" onClick={() => speak(word.title)} aria-label="발음 듣기">
            <Icon name="speaker" size={15} />
          </button>
        </div>
        {f.ko && <p className="sl-ko">{f.ko.split('\n').slice(0, 3).map((l) => l.replace(/^[명동형부전접대관감]\s+/, '')).join('  ·  ')}</p>}
        <div className="sl-facts">
          {f.pattern && (
            <span>
              <b>문장 구성</b> {f.pattern}
            </span>
          )}
          {f.usage && (
            <span>
              <b>쓰는 상황</b> {f.usage}
            </span>
          )}
          {f.examples && (
            <span>
              <b>예문</b> {f.examples.split('\n')[0]}
            </span>
          )}
        </div>
      </div>

      <label className="lw-field">
        <span>쓰려는 상황 (선택)</span>
        <input value={context} onChange={(e) => setContext(e.target.value)} placeholder="예: 교수님께 보내는 이메일 · 친구와 대화 · 에세이" />
      </label>
      <label className="lw-field grow">
        <span>
          <b>{word.title}</b> 로 문장 만들기
        </span>
        <textarea
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`예: ${f.pattern || `I want to ${word.title} …`}`}
          onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === 'Enter' && void confirm()}
        />
      </label>
      <div className="lw-actions">
        <button className="lw-btn" disabled={busy || !text.trim()} onClick={confirm} title="저장하지 않고 문법 · 뉘앙스만 확인 (⌘↵)">
          <Icon name="librarian" size={15} /> {busy ? '사서가 보는 중…' : '사서에게 확인 (⌘↵)'}
        </button>
        <button className="lw-btn ghost" disabled={busy || !text.trim()} onClick={() => save()}>
          <Icon name="check" size={15} /> {checked?.sentence === text.trim() ? '확인 결과와 저장' : '문장 저장'}
        </button>
        {msg && <small className="lw-note">{msg}</small>}
      </div>
      {checked && checked.sentence === text.trim() && (
        <div className="sl-checked">
          <div className="sl-checked-h">
            <span className={`sl-score ${checked.check.score >= 85 ? 'good' : checked.check.score >= 60 ? 'mid' : 'bad'}`}>{checked.check.score}</span>
            <b>{checked.check.grammarOk && checked.check.nuanceOk ? '맞는 문장이에요' : '고칠 곳이 있어요'}</b>
            <small>아직 저장 안 했어요</small>
          </div>
          <Feedback c={checked.check} onUse={(s) => (setText(s), setChecked(null))} onSave={toExamples} />
        </div>
      )}

      {!!sorted.length && (
        <div className="sl-history">
          <h3>내가 쓴 문장 ({sorted.length})</h3>
          {sorted.map((t) => {
            const c = parseCheck(t)
            const open = shownId === t.id
            return (
              <div key={t.id} className={`sl-try ${open ? 'open' : ''}`}>
                <button className="sl-try-h" onClick={() => setOpenId(open ? '' : t.id)}>
                  {c ? <span className={`sl-score ${c.score >= 85 ? 'good' : c.score >= 60 ? 'mid' : 'bad'}`}>{c.score}</span> : <span className="sl-score none">—</span>}
                  <span className="sl-try-s">{t.title}</span>
                  <small>{fmtDate(t.date ?? t.createdAt)}</small>
                </button>
                {open && c && <Feedback c={c} onUse={(s) => setText(s)} onSave={toExamples} />}
                {open && !c && <p className="lw-note">아직 사서가 확인하지 않은 문장이에요.</p>}
                {open && (
                  <div className="lw-actions">
                    {!c && (
                      <button className="lw-btn small" disabled={checkingId === t.id} onClick={() => confirmSaved(t)}>
                        <Icon name="librarian" size={14} /> {checkingId === t.id ? '사서가 보는 중…' : '사서에게 확인'}
                      </button>
                    )}
                    {!c && (
                      <button className="lw-btn ghost small" onClick={() => setText(t.title)}>
                        위 칸에 넣기
                      </button>
                    )}
                    <button className="lw-link danger" onClick={() => remove(t.id)}>
                      <Icon name="trash" size={13} /> 지우기
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function Feedback({ c, onUse, onSave }: { c: SentenceCheck; onUse: (s: string) => void; onSave: (s: string) => void }) {
  return (
    <div className="sl-fb">
      {!c.usedWord && <p className="sl-warn">이 문장에는 고른 단어가 들어 있지 않아요.</p>}
      <div className={`sl-row ${c.grammarOk ? 'ok' : 'no'}`}>
        <span className="sl-mark">{c.grammarOk ? '✓' : '✗'}</span>
        <div>
          <b>문법</b>
          <p>{c.grammar}</p>
        </div>
      </div>
      <div className={`sl-row ${c.nuanceOk ? 'ok' : 'no'}`}>
        <span className="sl-mark">{c.nuanceOk ? '✓' : '✗'}</span>
        <div>
          <b>뉘앙스 · 자연스러움</b>
          <p>{c.nuance}</p>
        </div>
      </div>
      {c.corrected && (
        <div className="sl-fix">
          <small>고친 문장</small>
          <p>{c.corrected}</p>
          <div className="lw-actions">
            <button className="lw-btn ghost small" onClick={() => onUse(c.corrected)}>
              이걸로 다시 쓰기
            </button>
            <button className="lw-btn ghost small" onClick={() => onSave(c.corrected)}>
              단어 카드 예문에 넣기
            </button>
            <button className="lw-btn ghost small" onClick={() => speak(c.corrected)} aria-label="듣기">
              <Icon name="speaker" size={14} />
            </button>
          </div>
        </div>
      )}
      {!!c.better.length && (
        <div className="sl-better">
          <small>이렇게도 써요</small>
          {c.better.map((b, i) => (
            <div key={i}>
              <p>
                {b.sentence}{' '}
                <button className="sl-say" onClick={() => speak(b.sentence)} aria-label="듣기">
                  <Icon name="speaker" size={13} />
                </button>
              </p>
              <small>{b.why}</small>
            </div>
          ))}
        </div>
      )}
      {c.tip && <p className="sl-tip">💡 {c.tip}</p>}
    </div>
  )
}
