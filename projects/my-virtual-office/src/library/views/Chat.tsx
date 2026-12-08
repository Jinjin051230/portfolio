import { useEffect, useRef, useState } from 'react'
import { getFile, type FileMeta } from '../../lib/storage'
import { Icon } from '../icons'
import { answerText, propose, search, type Proposal } from '../librarian'
import { aiAsk, aiInterview, aiSort, useAI } from '../ai'
import { signInWithGoogle } from '../../features/identity/cloudAuth'
import { placeLabel } from '../floors'
import { useLibrary, useSectionItems, type Item } from '../store'
import { AttachButton, Empty, FileChips, PlaceChip, PlaceSelect, type ViewProps } from './shared'
import { useSelected } from '../util'
import { canReadWords, fileLines, findWords, looksLikeWordFile, type WordEntry } from '../wordImport'
import { parseWords } from '../wordParse'
import { WordImport } from './WordImport'

/** 대화 창: 1F 빠른 입력함 · 사서에게 묻기 · 6F 면접 연습실 */
export function Chat(p: ViewProps) {
  if (p.section.key === 'inbox') return <Inbox />
  if (p.section.key === 'ask') return <Ask />
  return <Interview {...p} />
}

type Msg =
  | { id: string; who: 'me'; text: string; files?: FileMeta[] }
  | { id: string; who: 'lib'; text: string; chips?: Item[]; proposals?: Proposal[]; done?: Item[]; thinking?: boolean; words?: { list: WordEntry[]; source: string } }

const mid = () => Math.random().toString(36).slice(2, 9)

function useScrollBottom(dep: unknown) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: 'smooth' })
  }, [dep])
  return ref
}

function LibAvatar() {
  return (
    <span className="lw-avatar from-lib">
      <Icon name="librarian" size={22} />
    </span>
  )
}
function MeAvatar() {
  return (
    <span className="lw-avatar me">
      <Icon name="user" size={20} />
    </span>
  )
}

/** 사서 상태 한 줄 — AI 가 꺼져 있으면 까닭과 함께 기본 모드라고 알림 */
export function AINote({ on: onText }: { on: string }) {
  const ai = useAI()
  if (ai.on) return <p className="lw-note">{ai.reason || onText}</p>
  return (
    <p className="lw-note">
      사서 기본 모드 — 낱말 규칙으로 분류하고 찾아요. {ai.reason}
      {/로그인/.test(ai.reason) && (
        <button className="lw-link inline" onClick={signInWithGoogle}>
          로그인
        </button>
      )}
    </p>
  )
}

/* ---------- 1F 빠른 입력함 ---------- */

function Inbox() {
  const { addMany } = useLibrary()
  const [msgs, setMsgs] = useState<Msg[]>([
    { id: 'hello', who: 'lib', text: '무엇이든 주세요. 글 · 파일 · 단어 목록 다 괜찮아요. 어디에 둘지 먼저 여쭤보고, 허락하시면 저장할게요.' },
  ])
  const [text, setText] = useState('')
  const [files, setFiles] = useState<FileMeta[]>([])
  const box = useScrollBottom(msgs)

  const { items } = useLibrary()
  const ai = useAI()
  const [busy, setBusy] = useState(false)
  const send = async () => {
    if (busy || (!text.trim() && !files.length)) return
    const me: Msg = { id: mid(), who: 'me', text: text.trim(), files }
    const wait: Msg = { id: mid(), who: 'lib', text: '어디에 둘지 살펴보는 중…', thinking: true }
    setMsgs((m) => [...m, me, wait])
    let [t, f] = [text, files]
    setText('')
    setFiles([])
    setBusy(true)
    const say = (text: string) => setMsgs((m) => m.map((x) => (x.id === wait.id ? { ...x, text } : x)))

    // 단어장 파일 · 긴 단어 목록은 따로 — 내용을 직접 읽어서 단어를 한 번에 저장 (사서 한 번에는 너무 많음)
    const wordMsgs: Msg[] = []
    for (const fm of f.filter(canReadWords)) {
      try {
        say(`"${fm.name}" 읽는 중…`)
        const blob = await getFile(fm.id, fm.owner)
        if (!blob) continue
        const lines = await fileLines(blob, fm, (d, n) => say(`"${fm.name}" 읽는 중… ${d}/${n}쪽`))
        const found = await findWords(lines, { askAI: ai.on && looksLikeWordFile(fm.name), onProgress: say })
        if (found.words.length >= 10) {
          wordMsgs.push({ id: mid(), who: 'lib', text: '', words: { list: found.words, source: fm.name } })
          f = f.filter((x) => x.id !== fm.id)
        }
      } catch (e) {
        console.warn('[단어장 읽기]', fm.name, e)
      }
    }
    if (t.split('\n').filter((l) => l.trim()).length >= 10) {
      const found = parseWords(t.split('\n'))
      if (found.how === 'list' && found.words.length >= 10) {
        wordMsgs.push({ id: mid(), who: 'lib', text: '', words: { list: found.words, source: '보낸 단어 목록' } })
        t = ''
      }
    }
    if (wordMsgs.length && !t.trim() && !f.length) {
      setBusy(false)
      setMsgs((m) => m.flatMap((x) => (x.id === wait.id ? wordMsgs : [x])))
      return
    }
    if (wordMsgs.length) setMsgs((m) => m.flatMap((x) => (x.id === wait.id ? [...wordMsgs, x] : [x])))
    say('어디에 둘지 살펴보는 중…')

    const smart = await aiSort(t, f, items)
    setBusy(false)
    const proposals = smart?.proposals ?? propose(t, f)
    const unsure = proposals.some((pr) => !pr.sure)
    const reply = smart?.reply || (unsure ? '어디에 둘지 확실하지 않아요. 아래 자리가 맞는지 봐 주세요.' : `이렇게 저장하겠습니다. ${proposals.length > 1 ? '일부만 저장하려면 체크를 푸세요. ' : ''}저장할까요?`)
    setMsgs((m) => m.map((x) => (x.id === wait.id ? { id: wait.id, who: 'lib', text: reply, proposals } : x)))
  }

  const decide = (msgId: string, save: boolean, chosen: Proposal[]) => {
    const saved = save ? addMany(chosen.map((c) => c.item)) : []
    setMsgs((m) => [
      ...m.map((x) => (x.id === msgId && x.who === 'lib' ? { ...x, proposals: undefined, done: saved, text: save ? x.text : '취소했어요. 아무것도 저장하지 않았습니다.' } : x)),
      ...(save ? [{ id: mid(), who: 'lib' as const, text: `저장했습니다 (${saved.length}건).`, chips: saved }] : []),
    ])
  }

  return (
    <div className="lw-chat">
      <div className="lw-chat-log" ref={box}>
        {msgs.map((m) =>
          m.who === 'me' ? (
            <div key={m.id} className="lw-row me">
              <div className="lw-bubble me">
                {m.text}
                <FileChips files={m.files} />
              </div>
              <MeAvatar />
            </div>
          ) : (
            <div key={m.id} className="lw-row from-lib">
              <LibAvatar />
              <div className="lw-col">
                {m.text && <div className={`lw-bubble from-lib ${m.thinking ? 'thinking' : ''}`}>{m.text}</div>}
                {m.words && (
                  <WordImport
                    words={m.words.list}
                    source={m.words.source}
                    onDone={(text) => setMsgs((all) => all.map((x) => (x.id === m.id ? { id: m.id, who: 'lib', text } : x)))}
                  />
                )}
                {m.proposals && <ProposalCards proposals={m.proposals} onDecide={(save, chosen) => decide(m.id, save, chosen)} />}
                {m.chips && (
                  <div className="lw-chips">
                    {m.chips.map((it) => (
                      <PlaceChip key={it.id} floor={it.floor} section={it.section} item={it.id} label={`${placeLabel(it.floor, it.section)} · ${it.title}`} />
                    ))}
                  </div>
                )}
              </div>
            </div>
          ),
        )}
      </div>
      <AINote on="AI 사서 — 어디에 둘지 제안하고, 허락하시면 저장해요." />
      <FileChips files={files} onRemove={(id) => setFiles((f) => f.filter((x) => x.id !== id))} />
      <form className="lw-input" onSubmit={(e) => (e.preventDefault(), send())}>
        <AttachButton onFiles={(f) => setFiles((x) => [...x, ...f])} />
        <textarea
          value={text}
          rows={Math.min(5, Math.max(1, text.split('\n').length))}
          placeholder="생각 · 일기 · 뉴스 · 단어 목록 · 강의 자료 … 무엇이든 (Shift+Enter 줄바꿈)"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send()
            }
          }}
        />
        <button className="lw-send" aria-label="보내기" disabled={busy}>
          <Icon name="send" size={20} />
        </button>
      </form>
    </div>
  )
}

function ProposalCards({ proposals, onDecide }: { proposals: Proposal[]; onDecide: (save: boolean, chosen: Proposal[]) => void }) {
  const [list, setList] = useState(proposals.map((p) => ({ ...p, on: true })))
  const set = (id: string, patch: Partial<(typeof list)[number]>) => setList((l) => l.map((x) => (x.id === id ? { ...x, ...patch } : x)))
  return (
    <div className="lw-proposals">
      {list.map((p) => (
        <div key={p.id} className={`lw-proposal ${p.on ? '' : 'off'} ${p.sure ? '' : 'unsure'}`}>
          <label className="lw-check">
            <input type="checkbox" checked={p.on} onChange={(e) => set(p.id, { on: e.target.checked })} />
          </label>
          <div className="lw-col">
            <PlaceSelect value={p.item} onChange={(v) => set(p.id, { item: { ...p.item, ...v } })} />
            <b>{p.item.title}</b>
            {p.item.fields?.ko && <small>뜻: {p.item.fields.ko}</small>}
            <small className="lw-why">{p.why}</small>
            {!!p.alt?.length && (
              <div className="lw-alt">
                다른 후보:
                {p.alt.map((a) => (
                  <button key={`${a.floor}${a.section}`} onClick={() => set(p.id, { item: { ...p.item, ...a } })}>
                    {placeLabel(a.floor, a.section)}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ))}
      <div className="lw-actions">
        <button className="lw-btn" onClick={() => onDecide(true, list.filter((x) => x.on))} disabled={!list.some((x) => x.on)}>
          저장 ({list.filter((x) => x.on).length})
        </button>
        <button className="lw-btn ghost" onClick={() => onDecide(false, [])}>
          취소
        </button>
      </div>
    </div>
  )
}

/* ---------- 1F 사서에게 묻기 ---------- */

function Ask() {
  const { items, settings, setSettings } = useLibrary()
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [q, setQ] = useState('')
  const box = useScrollBottom(msgs)
  const [busy, setBusy] = useState(false)
  const ask = async () => {
    if (busy || !q.trim()) return
    const question = q.trim()
    const found = search(items, question, settings.diaryForLibrarian)
    const wait: Msg = { id: mid(), who: 'lib', text: '도서관을 훑어보는 중…', thinking: true }
    setMsgs((m) => [...m, { id: mid(), who: 'me', text: question }, wait])
    setQ('')
    setBusy(true)
    const smart = await aiAsk(question, items, found.map((f) => f.item), settings.diaryForLibrarian)
    setBusy(false)
    const reply: Msg = smart ? { id: wait.id, who: 'lib', text: smart.answer, chips: smart.cites } : { id: wait.id, who: 'lib', text: `${answerText(found)} (기본 모드로 찾았어요)`, chips: found.map((f) => f.item) }
    setMsgs((m) => m.map((x) => (x.id === wait.id ? reply : x)))
  }
  return (
    <div className="lw-chat">
      <div className="lw-chat-log" ref={box}>
        {!msgs.length && <Empty>예: "지난달 해시 테이블 충돌 처리 정리한 거 어디 있어?" · "요즘 AI에 대해 뭐라고 생각했지?"</Empty>}
        {msgs.map((m) =>
          m.who === 'me' ? (
            <div key={m.id} className="lw-row me">
              <div className="lw-bubble me">{m.text}</div>
              <MeAvatar />
            </div>
          ) : (
            <div key={m.id} className="lw-row from-lib">
              <LibAvatar />
              <div className="lw-col">
                {m.text && <div className={`lw-bubble from-lib ${m.thinking ? 'thinking' : ''}`}>{m.text}</div>}
                {m.words && (
                  <WordImport
                    words={m.words.list}
                    source={m.words.source}
                    onDone={(text) => setMsgs((all) => all.map((x) => (x.id === m.id ? { id: m.id, who: 'lib', text } : x)))}
                  />
                )}
                {!!m.chips?.length && (
                  <div className="lw-chips">
                    {m.chips.map((it) => (
                      <PlaceChip key={it.id} floor={it.floor} section={it.section} item={it.id} label={`${it.floor} ${placeLabel(it.floor, it.section).split('› ')[1] ?? ''} · ${it.title}`} />
                    ))}
                  </div>
                )}
              </div>
            </div>
          ),
        )}
      </div>
      <div className="lw-note-row">
        <AINote on="AI 사서 — 도서관 기록만 근거로 답하고, 출처를 붙여요." />
        <label className="lw-toggle">
          <input type="checkbox" checked={settings.diaryForLibrarian} onChange={(e) => setSettings({ ...settings, diaryForLibrarian: e.target.checked })} /> 일기도 찾기
        </label>
      </div>
      <form className="lw-input search" onSubmit={(e) => (e.preventDefault(), ask())}>
        <Icon name="search" size={20} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="도서관 전체에서 찾아볼 내용을 물어보세요" />
        <button className="lw-send" aria-label="묻기">
          <Icon name="send" size={20} />
        </button>
      </form>
    </div>
  )
}

/* ---------- 6F 면접 연습실 ---------- */

function Interview({ floor, section }: ViewProps) {
  const { add, update, remove } = useLibrary()
  const list = useSectionItems(floor.id, section.key)
  const [cur, setSel] = useSelected(list)
  const [newQ, setNewQ] = useState('')
  const [answer, setAnswer] = useState('')
  const [fb, setFb] = useState<{ id: string; at: string; good: string; improve: string; better: string } | 'wait' | null>(null)
  const box = useScrollBottom(`${cur?.versions?.length}${fb === "wait" ? 1 : fb ? 2 : 0}`)
  const ai = useAI()
  const feedback = async () => {
    if (!cur?.body) return
    setFb('wait')
    const out = await aiInterview(cur.title, cur.body)
    setFb(out ? { id: cur.id, at: cur.versions?.at(-1)?.at ?? '', ...out } : null)
  }

  const addQ = () => {
    if (!newQ.trim()) return
    const it = add({ floor: floor.id, section: section.key, title: newQ.trim(), body: '', versions: [] })
    setSel(it.id)
    setNewQ('')
  }
  const addAnswer = () => {
    if (!cur || !answer.trim()) return
    update(cur.id, { body: answer.trim(), versions: [...(cur.versions ?? []), { at: new Date().toISOString(), body: answer.trim() }] })
    setAnswer('')
  }

  return (
    <div className="lw-split">
      <aside className="lw-side">
        <form className="lw-mini-form" onSubmit={(e) => (e.preventDefault(), addQ())}>
          <input value={newQ} onChange={(e) => setNewQ(e.target.value)} placeholder="+ 예상 질문 추가" />
        </form>
        {list.map((it) => (
          <button key={it.id} className={`lw-side-item ${cur?.id === it.id ? 'on' : ''}`} onClick={() => setSel(it.id)}>
            <b>{it.title}</b>
            <small>답변 {it.versions?.length ?? 0}개</small>
          </button>
        ))}
        {!list.length && <Empty>예: "자기소개 1분" · "우리 회사에 지원한 이유는?"</Empty>}
      </aside>
      <div className="lw-chat">
        {cur ? (
          <>
            <div className="lw-chat-log" ref={box}>
              <div className="lw-row from-lib">
                <LibAvatar />
                <div className="lw-bubble from-lib">{cur.title}</div>
              </div>
              {(cur.versions ?? []).map((v, i) => (
                <div key={v.at} className="lw-row me">
                  <div className="lw-bubble me">
                    <small className="lw-ver">답변 {i + 1} · {new Date(v.at).toLocaleDateString()}</small>
                    {v.body}
                  </div>
                  <MeAvatar />
                </div>
              ))}
              {fb === 'wait' && (
                <div className="lw-row from-lib">
                  <LibAvatar />
                  <div className="lw-bubble from-lib thinking">답변을 읽는 중…</div>
                </div>
              )}
              {fb && fb !== 'wait' && fb.id === cur.id && (
                <div className="lw-row from-lib">
                  <LibAvatar />
                  <div className="lw-bubble from-lib lw-pre-wrap">
                    <b>잘한 점</b>
                    {'\n' + fb.good + '\n\n'}
                    <b>고칠 점</b>
                    {'\n' + fb.improve + '\n\n'}
                    <b>다듬은 답 예시</b>
                    {'\n' + fb.better}
                  </div>
                </div>
              )}
            </div>
            <div className="lw-note-row">
              <p className="lw-note">소리 내어 말해 보고, 고친 답을 새 버전으로 남기세요.</p>
              {ai.on && !!cur.body && (
                <button className="lw-btn small" onClick={feedback} disabled={fb === 'wait'}>
                  사서에게 피드백 받기
                </button>
              )}
            </div>
            <form className="lw-input" onSubmit={(e) => (e.preventDefault(), addAnswer())}>
              <textarea rows={3} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="내 답변 쓰기" />
              <button className="lw-send" aria-label="답변 저장">
                <Icon name="send" size={20} />
              </button>
            </form>
            <button className="lw-link danger" onClick={() => (remove(cur.id), setSel(null))}>
              이 질문 지우기
            </button>
          </>
        ) : (
          <Empty>왼쪽에서 질문을 고르거나 새로 추가하세요.</Empty>
        )}
      </div>
    </div>
  )
}
