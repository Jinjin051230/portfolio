import { useEffect, useMemo, useRef, useState } from 'react'
import { today } from '../../lib/storage'
import { Icon } from '../icons'
import { aiWord, useAI } from '../ai'
import { speak } from '../util'
import { fmtDate, isDue, useLibrary, type Item, type Level } from '../store'
import { AreaField, Empty, TextField, type ViewProps } from './shared'
import { WordImport } from './WordImport'
import { fileLines, findWords, type WordEntry } from '../wordImport'
import { useSelected } from '../util'
import { VocabBook } from './VocabBook'

/*
 * 카드 덱: 3F 단어장 · 외우기 · 발음 부스 — 모두 단어장(3F words)의 카드를 함께 쓴다
 */

const FIELDS: { key: string; label: string; area?: boolean; ph?: string }[] = [
  { key: 'pron', label: '발음', ph: '/ˈæləkeɪt/' },
  { key: 'ko', label: '한국어 뜻', ph: '할당하다, 배분하다' },
  { key: 'en', label: '영어 뜻', ph: 'to give something officially for a purpose' },
  { key: 'usage', label: '쓰는 상황', area: true, ph: '예산 · 시간 · 자원을 나눌 때 (격식, 업무 · 학술)' },
  { key: 'syn', label: '동의어', ph: 'assign, distribute' },
  { key: 'ant', label: '반의어', ph: 'withhold, retain' },
  { key: 'pattern', label: '문장 구성', ph: 'allocate A to B' },
  { key: 'examples', label: '예문', area: true, ph: 'The OS allocates memory to each process.' },
  { key: 'from', label: '어디서 만났나', ph: '2F 자료구조 3주차' },
]

function useWords() {
  const { items } = useLibrary()
  return useMemo(() => items.filter((it) => it.floor === '3F' && it.section === 'words'), [items])
}

export function Deck(p: ViewProps) {
  if (p.section.key === 'memorize') return <Memorize />
  if (p.section.key === 'pronounce') return <Pronounce />
  return <Words />
}

function Words() {
  const { add, update, remove } = useLibrary()
  const words = useWords()
  const [cur, setSel] = useSelected(words)
  const [newWord, setNewWord] = useState('')
  const [imp, setImp] = useState<{ words: WordEntry[]; source: string } | string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const ai = useAI()
  const [fill, setFill] = useState<{ id: string; fields: Record<string, string> } | 'wait' | null>(null)
  // "저장했어요" 같은 알림은 잠시 뒤 사라짐 (읽는 중… 은 그대로)
  useEffect(() => {
    if (typeof imp !== 'string' || imp.endsWith('…')) return
    const t = setTimeout(() => setImp(null), 8000)
    return () => clearTimeout(t)
  }, [imp])

  if (cur) {
    const f = (k: string) => cur.fields?.[k] ?? ''
    const empty = FIELDS.filter((d) => d.key !== 'from' && !f(d.key).trim())
    const ask = async () => {
      setFill('wait')
      const out = await aiWord(cur.title, f('ko'))
      // 빈 칸만 제안 (내가 쓴 칸은 건드리지 않음)
      setFill(out ? { id: cur.id, fields: Object.fromEntries(Object.entries(out).filter(([k]) => !f(k).trim())) } : null)
    }
    const proposal = fill && fill !== 'wait' && fill.id === cur.id ? fill.fields : null
    return (
      <div className="lw-scroll lw-editor">
        <button className="lw-link" onClick={() => setSel(null)}>
          <Icon name="back" size={14} /> 단어장
        </button>
        <div className="lw-word-head">
          <input className="lw-word-input" value={cur.title} onChange={(e) => update(cur.id, { title: e.target.value })} />
          <button className="lw-btn ghost" onClick={() => speak(cur.title)} aria-label="발음 듣기">
            <Icon name="speaker" size={16} />
          </button>
        </div>
        <div className="lw-word-grid">
          {FIELDS.map((d) =>
            d.area ? (
              <AreaField key={d.key} label={d.label} rows={3} value={f(d.key)} placeholder={d.ph} onChange={(v) => update(cur.id, { fields: { ...cur.fields, [d.key]: v } })} />
            ) : (
              <TextField key={d.key} label={d.label} value={f(d.key)} placeholder={d.ph} onChange={(v) => update(cur.id, { fields: { ...cur.fields, [d.key]: v } })} />
            ),
          )}
        </div>
        {proposal ? (
          <div className="lw-proposal recap">
            <small className="lw-why">사서 제안 — 빈 칸에 이렇게 채우겠습니다. 채울까요?</small>
            {Object.entries(proposal).map(([k, v]) => (
              <p key={k} className="lw-pre-wrap">
                <b>{FIELDS.find((d) => d.key === k)?.label ?? k}</b> {v}
              </p>
            ))}
            {!Object.keys(proposal).length && <small>채울 빈 칸이 없어요.</small>}
            <div className="lw-actions">
              <button className="lw-btn" disabled={!Object.keys(proposal).length} onClick={() => (update(cur.id, { fields: { ...proposal, ...clean(cur.fields) } }), setFill(null))}>
                채우기
              </button>
              <button className="lw-btn ghost" onClick={() => setFill(null)}>
                버리기
              </button>
            </div>
          </div>
        ) : ai.on && cur.title.trim() && empty.length ? (
          <button className="lw-btn ghost" onClick={ask} disabled={fill === 'wait'}>
            <Icon name="librarian" size={15} /> {fill === 'wait' ? '사서가 찾아보는 중…' : `사서에게 빈 칸 ${empty.length}개 채워 달라기`}
          </button>
        ) : (
          <p className="lw-note">직접 채우면 바로 저장돼요.{!ai.on && ' (AI 사서가 켜지면 빈 칸 채우기를 부탁할 수 있어요)'}</p>
        )}
        <div className="lw-actions">
          <span className="lw-saved">{cur.review ? `다음 복습 ${fmtDate(cur.review.next)}` : ''}</span>
          <button className="lw-link danger" onClick={() => (remove(cur.id), setSel(null))}>
            <Icon name="trash" size={14} /> 지우기
          </button>
        </div>
      </div>
    )
  }

  const readFile = async (file: File) => {
    setImp(`"${file.name}" 읽는 중…`)
    try {
      const lines = await fileLines(file, file, (d, n) => setImp(`"${file.name}" 읽는 중… ${d}/${n}쪽`))
      const found = await findWords(lines, { askAI: ai.on, onProgress: (m) => setImp(m) })
      setImp(found.words.length ? { words: found.words, source: file.name } : `"${file.name}"에서 단어를 찾지 못했어요.`)
    } catch {
      setImp(`"${file.name}"을 읽지 못했어요. PDF · txt · csv 파일을 넣어 주세요.`)
    }
  }
  const tools = (
    <>
      <button className="vb-tool" onClick={() => fileRef.current?.click()} title="PDF · txt · csv 단어장 파일에서 아직 없는 단어만 더해요">
        <Icon name="paperclip" size={14} /> <span className="vb-tool-label">파일에서 새 단어 더하기</span>
      </button>
      <input ref={fileRef} type="file" hidden accept=".pdf,.txt,.csv,.tsv,.md,application/pdf,text/*" onChange={(e) => (e.target.files?.[0] && void readFile(e.target.files[0]), (e.target.value = ''))} />
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!newWord.trim()) return
          // 이미 있는 단어면 새로 만들지 않고 그 카드를 엶
          const had = words.find((w) => w.title.trim().toLowerCase() === newWord.trim().toLowerCase())
          setSel(had ? had.id : add({ floor: '3F', section: 'words', title: newWord.trim(), body: '', fields: {}, review: { next: today(), step: 0 } }).id)
          setNewWord('')
        }}
      >
        <input value={newWord} onChange={(e) => setNewWord(e.target.value)} placeholder="+ 새 단어 (Enter)" aria-label="새 단어" />
      </form>
    </>
  )
  const notice = (
    <>
      {typeof imp === 'string' && <p className="lw-note vb-notice">{imp}</p>}
      {imp && typeof imp !== 'string' && (
        <div className="vb-import">
          <WordImport words={imp.words} source={imp.source} onDone={(m) => setImp(m)} />
        </div>
      )}
    </>
  )
  if (!words.length && !imp)
    return (
      <div className="lw-scroll">
        <div className="lw-toolbar">{tools}</div>
        <Empty>단어를 추가하거나, 단어장 파일(PDF · txt · csv)을 가져오거나, 1F 빠른 입력함에 "allocate: 할당하다" 처럼 여러 줄로 넣으면 카드로 들어와요.</Empty>
      </div>
    )
  return <VocabBook words={words} title="내 단어장" tools={tools} notice={notice} onOpen={setSel} />
}

function Memorize() {
  const { review } = useLibrary()
  const words = useWords()
  const [mode, setMode] = useState<'en' | 'ko'>('en')
  const [all, setAll] = useState(false)
  const [flip, setFlip] = useState(false)
  const [skipped, setSkipped] = useState<string[]>([])
  const queue = words.filter((w) => (all || isDue(w)) && !skipped.includes(w.id))
  const card = queue[0]
  const answer = (lv: Level) => {
    if (!card) return
    review(card.id, lv)
    setSkipped((s) => [...s, card.id])
    setFlip(false)
  }
  return (
    <div className="lw-memo">
      <div className="lw-toolbar">
        <div className="lw-seg">
          <button className={mode === 'en' ? 'on' : ''} onClick={() => setMode('en')}>
            영 → 한
          </button>
          <button className={mode === 'ko' ? 'on' : ''} onClick={() => setMode('ko')}>
            한 → 영
          </button>
        </div>
        <label className="lw-toggle">
          <input type="checkbox" checked={all} onChange={(e) => (setAll(e.target.checked), setSkipped([]))} /> 복습일 아닌 카드도
        </label>
        <span className="lw-count">{queue.length}장 남음</span>
      </div>
      {card ? (
        <>
          <button className={`lw-flash ${flip ? 'flipped' : ''}`} onClick={() => setFlip((f) => !f)}>
            {!flip ? (
              <span className="lw-flash-front">{mode === 'en' ? card.title : card.fields?.ko || '(뜻 없음)'}</span>
            ) : (
              <span className="lw-flash-back">
                <b>{mode === 'en' ? card.fields?.ko || '(뜻 없음)' : card.title}</b>
                {card.fields?.en && <i>{card.fields.en}</i>}
                {card.fields?.pattern && <small>{card.fields.pattern}</small>}
                {card.fields?.examples && <small>{card.fields.examples}</small>}
              </span>
            )}
            <em>{flip ? '' : '눌러서 뒤집기'}</em>
          </button>
          <div className="lw-actions center">
            <button className="lw-btn level bad" onClick={() => answer('모름')}>모름 · 내일</button>
            <button className="lw-btn level mid" onClick={() => answer('헷갈림')}>헷갈림</button>
            <button className="lw-btn level good" onClick={() => answer('앎')}>앎 · 더 나중에</button>
            <button className="lw-btn ghost" onClick={() => speak(card.title)} aria-label="발음">
              <Icon name="speaker" size={16} />
            </button>
          </div>
        </>
      ) : (
        <Empty>{words.length ? '오늘 외울 카드를 다 봤어요. 🎉' : '3F 단어장에 단어를 먼저 넣어 주세요.'}</Empty>
      )}
    </div>
  )
}

function Pronounce() {
  const words = useWords()
  const [rate, setRate] = useState(0.9)
  const ex = (w: Item) => (w.fields?.examples ?? '').split('\n')[0]
  return (
    <div className="lw-scroll">
      <div className="lw-toolbar">
        <label className="lw-toggle">
          속도
          <input type="range" min={0.5} max={1.2} step={0.1} value={rate} onChange={(e) => setRate(Number(e.target.value))} />
          {rate.toFixed(1)}
        </label>
        <span className="lw-note">듣고 따라 말해 보세요. (브라우저 음성)</span>
      </div>
      {!words.length && <Empty>3F 단어장의 카드가 여기서 발음 연습 목록이 돼요.</Empty>}
      <ul className="lw-pron">
        {words.map((w) => (
          <li key={w.id}>
            <button className="lw-btn ghost" onClick={() => speak(w.title, rate)}>
              <Icon name="speaker" size={16} />
            </button>
            <b>{w.title}</b>
            <span>{w.fields?.pron}</span>
            {ex(w) && (
              <button className="lw-pron-ex" onClick={() => speak(ex(w), rate)}>
                <Icon name="speaker" size={13} /> {ex(w)}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

const clean = (o?: Record<string, string>) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v?.trim()))
