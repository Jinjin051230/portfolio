import { useEffect, useRef, useState } from 'react'
import { Markdown } from './Markdown'
import { AGENT_BY_ID, TEAMS, faceOf, type Agent } from './agents'
import { loadArchived, uploadImage, type Approval, type DeskFile, type FolderState, type ModelId, type ModelInfo, type Question, type Task } from './useOffice'
import { fmtAbout, fmtDur, useNow, workTime } from './time'

interface Props {
  agent: Agent
  tasks: Task[]
  /** 모든 직원의 일 (보고에 팀 결과 파일을 붙이려고) */
  allTasks: Task[]
  /** 지금 하는 일 (없으면 대기 중) */
  activity?: string
  queued: number
  /** 이 직원이 보통 걸리는 시간 (ms) */
  typicalMs?: number
  /** 엔진·커넥터 안내 (예: GPT로 그려요) */
  engineNote?: string
  /** 작업 폴더 */
  folderState: FolderState
  remote: boolean
  onSetFolder: (path: string | null) => Promise<string | undefined>
  onPickFolder: () => Promise<string | undefined>
  onOpenFolder: (path: string) => void
  /** 이 직원의 모델 (고를 수 있는 것 포함) */
  modelInfo?: ModelInfo
  onModel: (model: ModelId) => void
  /** 새 대화 전의 대화 (지우지 않고 접어 둬요) */
  earlier: Task[]
  onSend: (text: string, attachments: string[], draftFirst: boolean) => void
  onDecide: (approvalId: string, decision: 'allow' | 'deny') => void
  onAnswer: (questionId: string, answers: string[]) => void
  /** 일하는 중에 말 걸기 → 바로 전달됐으면 true */
  onSay: (taskId: string, text: string) => Promise<boolean>
  onCancel: (taskId: string) => void
  onReset: () => void
  /** 요약하고 새 대화 (맥락 이어받기) */
  onRollover: () => void
  onClose: () => void
}

/** 책상 파일 주소: /desk/<직원>/<파일> (상세페이지 안의 ../fish/그림.png 도 열려요) */
const fileUrl = (agentId: string, path: string, v?: number | null) =>
  `/desk/${agentId}/${path.split('/').map(encodeURIComponent).join('/')}${v ? `?v=${v}` : ''}`

const fileIcon = (path: string) => {
  const ext = path.split('.').pop()?.toLowerCase()
  if (ext === 'md' || ext === 'txt') return '📝'
  if (ext === 'csv' || ext === 'xlsx') return '📊'
  if (ext === 'html') return '🌐'
  if (ext === 'pdf') return '📕'
  return '📄'
}

/** 엑셀 미리보기: 시트 앞부분을 표로 */
function ExcelPreview({ agentId, taskId, path, v, href }: { agentId: string; taskId?: string; path: string; v: number | null; href: string }) {
  const [data, setData] = useState<{ name: string; rows: unknown[][]; more: boolean }[] | null>(null)
  const [tab, setTab] = useState(0)
  useEffect(() => {
    fetch(`/api/xlsx-preview?agentId=${encodeURIComponent(agentId)}&path=${encodeURIComponent(path)}&v=${v ?? ''}${taskId ? `&task=${taskId}` : ''}`)
      .then((r) => r.json())
      .then((d) => setData(d.sheets ?? []))
      .catch(() => setData([]))
  }, [agentId, taskId, path, v])
  const sheet = data?.[tab]
  return (
    <div className="result-xlsx">
      <div className="xlsx-bar">
        <span>📊 {path}</span>
        <a className="btn small" href={href} download>엑셀 받기</a>
      </div>
      {data && data.length > 1 && (
        <div className="xlsx-tabs">
          {data.map((s, i) => <button key={s.name} className={`btn small ${i === tab ? 'picked' : ''}`} onClick={() => setTab(i)}>{s.name}</button>)}
        </div>
      )}
      {!data ? <p className="muted">불러오는 중…</p> : sheet ? (
        <div className="xlsx-table">
          <table>
            <tbody>
              {sheet.rows.map((r, i) => (
                <tr key={i}>{r.map((c, j) => i === 0 ? <th key={j}>{String(c ?? '')}</th> : <td key={j}>{typeof c === 'number' ? c.toLocaleString('ko-KR') : String(c ?? '')}</td>)}</tr>
              ))}
            </tbody>
          </table>
          {sheet.more && <p className="muted">… 앞부분만 보여요. 전체는 엑셀로 받아 보세요.</p>}
        </div>
      ) : <p className="muted">미리보기를 만들지 못했어요.</p>}
    </div>
  )
}

/** 이 맥에서 파일 열기 / Finder 에서 위치 보기 */
const openFile = (taskId: string, path: string, reveal: boolean) =>
  fetch('/api/files/open', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ taskId, path, reveal }) })
    .then((r) => r.json()).then((d) => { if (d.error) alert(d.error) }).catch(() => {})

function ResultFiles({ agentId, taskId, files, v, onZoom, canOpen }: { agentId: string; taskId?: string; files: DeskFile[]; v: number | null; onZoom: (src: string, name: string) => void; canOpen?: boolean }) {
  // 작업 폴더에 저장된 파일은 /folder/<일>/파일, 책상 파일은 /desk/<직원>/파일
  const urlOf = (f: DeskFile) => f.root === 'folder' && taskId
    ? `/folder/${taskId}/${f.path.split('/').map(encodeURIComponent).join('/')}${v ? `?v=${v}` : ''}`
    : fileUrl(agentId, f.path, v)
  const images = files.filter((f) => f.image)
  const pages = files.filter((f) => /\.html?$/i.test(f.path))
  const media = files.filter((f) => f.media)
  const sheets = files.filter((f) => /\.xlsx$/i.test(f.path))
  const others = files.filter((f) => !f.image && !f.media && !pages.includes(f) && !sheets.includes(f))
  return (
    <div className="results">
      {images.map((f) => (
        <button key={f.path} className="result-img" onClick={() => onZoom(urlOf(f), f.path)} title="크게 보기">
          <img src={urlOf(f)} alt={f.path} loading="lazy" />
          <span>{f.path}</span>
        </button>
      ))}
      {pages.map((f) => (
        <div key={f.path} className="result-page">
          {/* 직원이 만든 페이지: 서버가 '샌드박스' 헤더를 붙여 보내서 스크립트는 실행되지 않아요 */}
          <iframe src={urlOf(f)} title={f.path} />
          <div className="result-page-bar">
            <span>🌐 {f.path}</span>
            <a className="btn small" href={urlOf(f)} target="_blank" rel="noreferrer">크게 보기</a>
          </div>
        </div>
      ))}
      {sheets.map((f) => <ExcelPreview key={f.path} agentId={agentId} taskId={f.root === 'folder' ? taskId : undefined} path={f.path} v={v} href={urlOf(f)} />)}
      {media.map((f) => (
        <div key={f.path} className="result-media">
          {/\.(mp3|wav|m4a)$/i.test(f.path)
            ? <audio src={urlOf(f)} controls preload="metadata" />
            : <video src={urlOf(f)} controls preload="metadata" playsInline />}
          <span>{/\.(mp3|wav|m4a)$/i.test(f.path) ? '🎵' : '🎬'} {f.path}</span>
        </div>
      ))}
      {others.length > 0 && !(canOpen && taskId) && (
        <div className="result-files">
          {others.map((f) => (
            <a key={f.path} href={urlOf(f)} target="_blank" rel="noreferrer">
              {fileIcon(f.path)} {f.path}
            </a>
          ))}
        </div>
      )}
      {canOpen && taskId && (
        <div className="file-open-list">
          {files.map((f) => (
            <div key={f.path} className="file-open-row">
              <a href={urlOf(f)} target="_blank" rel="noreferrer" title={f.path}>{fileIcon(f.path)} {f.path.split('/').pop()}</a>
              <button className="btn small" onClick={() => openFile(taskId, f.path, false)}>📂 열기</button>
              <button className="btn small" onClick={() => openFile(taskId, f.path, true)}>폴더에서 보기</button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/** 범팀장 보고: 이 부탁에서 팀이 만든 결과 파일을 모두 모아 보여 줘요 */
function ReportFiles({ report, allTasks, canOpen, onZoom }: { report: Task; allTasks: Task[]; canOpen: boolean; onZoom: (src: string, name: string) => void }) {
  const root = report.reportFor
  if (!root) return null
  const made = allTasks
    .filter((x) => (x.rootId ?? x.id) === root && x.id !== report.id && x.kind !== 'check' && x.kind !== 'look' && x.files.length > 0)
    .sort((a, b) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0))
  if (!made.length) return null
  const count = made.reduce((n, x) => n + x.files.length, 0)
  return (
    <div className="report-files">
      <div className="report-files-title">📎 팀이 만든 결과 파일 {count}개</div>
      {made.map((x) => (
        <div key={x.id} className="report-files-group">
          <div className="report-files-who">{AGENT_BY_ID[x.agentId].name}의 결과</div>
          <ResultFiles agentId={x.agentId} taskId={x.id} files={x.files} v={x.finishedAt} onZoom={onZoom} canOpen={canOpen} />
        </div>
      ))}
    </div>
  )
}

function ApprovalCard({ a, onDecide }: { a: Approval; onDecide: Props['onDecide'] }) {
  const done = { allowed: '✅ 허락했어요', denied: '🚫 거절했어요', expired: '⌛ 답이 없어 취소됐어요', pending: '' }[a.status]
  return (
    <div className={`approval ${a.status}`}>
      <div className="approval-title">🙋 크레딧이 드는 작업이에요. 허락할까요?</div>
      <div className="approval-tool"><b>{a.label}</b></div>
      <code className="approval-input">{a.input}</code>
      {a.status === 'pending' ? (
        <div className="row">
          <button className="btn small allow" onClick={() => onDecide(a.id, 'allow')}>허락</button>
          <button className="btn small" onClick={() => onDecide(a.id, 'deny')}>거절</button>
        </div>
      ) : (
        <div className="approval-done">{done}</div>
      )}
    </div>
  )
}

function QuestionCard({ q, agentId, onAnswer, onZoom }: { q: Question; agentId: string; onAnswer: Props['onAnswer']; onZoom: (src: string, name: string) => void }) {
  const [picked, setPicked] = useState<(string | null)[]>(() => q.items.map(() => null))
  const [other, setOther] = useState<string[]>(() => q.items.map(() => ''))
  const single = q.items.length === 1
  const pick = (i: number, v: string) => {
    const next = picked.map((p, j) => (j === i ? v : p))
    setPicked(next)
    if (single) onAnswer(q.id, [v]) // 질문이 하나면 누르자마자 보내요
  }
  if (q.status !== 'pending') {
    return (
      <div className={`question ${q.status}`}>
        {q.items.map((it, i) => (
          <div key={i} className="q-done">❓ {it.question} → <b>{q.answers?.[i] ?? '답 없음 (알아서 정함)'}</b></div>
        ))}
      </div>
    )
  }
  return (
    <div className="question pending">
      {q.files && q.files.length > 0 && (
        <div className="q-files">
          <ResultFiles agentId={agentId} files={q.files} v={q.createdAt} onZoom={onZoom} />
        </div>
      )}
      {q.items.map((it, i) => (
        <div key={i} className="q-item">
          <div className="q-title">❓ {it.question}</div>
          <div className="q-options">
            {it.options.map((o) => (
              <button key={o} className={`btn small ${picked[i] === o ? 'picked' : ''}`} onClick={() => pick(i, o)}>{o}</button>
            ))}
          </div>
          {it.allowOther && (
            <div className="q-other">
              <input
                value={other[i]}
                placeholder="직접 입력"
                onChange={(e) => setOther(other.map((x, j) => (j === i ? e.target.value : x)))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing && other[i].trim()) pick(i, other[i].trim())
                }}
              />
              <button className="btn small" disabled={!other[i].trim()} onClick={() => pick(i, other[i].trim())}>이걸로</button>
            </div>
          )}
        </div>
      ))}
      {!single && (
        <div className="row">
          <button className="btn small allow" disabled={picked.some((p) => !p)} onClick={() => onAnswer(q.id, picked as string[])}>
            답 보내기 ({picked.filter(Boolean).length}/{q.items.length})
          </button>
        </div>
      )}
    </div>
  )
}

const MODEL_LABEL: Record<ModelId, string> = { opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku', gpt: 'GPT' }
const MODEL_TIP: Record<ModelId, string> = {
  opus: '가장 꼼꼼해요. 느리고 사용량을 많이 써요.',
  sonnet: '빠르고 꼼꼼해요. 대부분의 일에 알맞아요.',
  haiku: '가장 빠르고 가벼워요. 전달·짧은 일에 알맞아요.',
  gpt: 'ChatGPT 계정(Codex)으로 일해요. 버튼 질문·말 걸기는 안 돼요.',
}

/** 📁 작업 폴더 버튼: 최근 폴더 · 바탕화면/문서/다운로드 · Finder 로 고르기 */
function FolderButton({ current, state, remote, onSet, onPick, onOpen }: {
  current?: string; state: FolderState; remote: boolean
  onSet: (p: string | null) => Promise<string | undefined>; onPick: () => Promise<string | undefined>; onOpen: (p: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const name = current ? current.split('/').filter(Boolean).pop() : null
  const choose = async (fn: () => Promise<string | undefined>) => {
    setBusy(true)
    setErr('')
    const e = await fn()
    setBusy(false)
    if (e) setErr(e)
    else setOpen(false)
  }
  const items = [...state.recent, ...state.quick.filter((q) => !state.recent.some((r) => r.path === q.path))]
  return (
    <span className="folder-wrap">
      <button className={`toggle ${current ? 'on' : ''}`} onClick={() => setOpen((v) => !v)} title={current ?? '직원 책상 (기본)'}>
        📁 {name ?? '작업 폴더: 기본'}
      </button>
      {open && (
        <div className="folder-menu win small" role="menu">
          <div className="fm-title">이 직원이 일할 폴더</div>
          <button className={`fm-item ${!current ? 'on' : ''}`} onClick={() => choose(() => onSet(null))}>🗂 기본 (직원 책상)</button>
          {items.map((f) => (
            <button key={f.path} className={`fm-item ${current === f.path ? 'on' : ''}`} title={f.path} onClick={() => choose(() => onSet(f.path))}>
              📁 {f.name}
            </button>
          ))}
          {!remote && (
            <button className="fm-item pick" disabled={busy} onClick={() => choose(onPick)}>
              {busy ? '맥에 뜬 폴더 선택 창에서 골라 주세요…' : '🔍 다른 폴더 고르기… (Finder)'}
            </button>
          )}
          {current && !remote && <button className="fm-item" onClick={() => onOpen(current)}>↗ Finder에서 열기</button>}
          {err && <div className="fm-err">{err}</div>}
        </div>
      )}
    </span>
  )
}

export function ChatPanel({ agent, tasks, allTasks, earlier, activity, queued, typicalMs, engineNote, folderState, remote, onSetFolder, onPickFolder, onOpenFolder, modelInfo, onModel, onSend, onDecide, onAnswer, onSay, onCancel, onReset, onRollover, onClose }: Props) {
  const working = !!activity
  const [draft, setDraft] = useState('')
  const [desk, setDesk] = useState<DeskFile[]>([])
  const [zoom, setZoom] = useState<{ src: string; name: string } | null>(null)
  const [attach, setAttach] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  const [attachError, setAttachError] = useState('')
  const [draftFirst, setDraftFirst] = useState(false)
  const [sayNote, setSayNote] = useState('')
  const [showEarlier, setShowEarlier] = useState(false)
  const [archived, setArchived] = useState<Task[] | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const addFiles = async (files: FileList | File[]) => {
    const imgs = [...files].filter((f) => f.type.startsWith('image/'))
    if (!imgs.length) return
    setUploading(true)
    setAttachError('')
    try {
      const paths = await Promise.all(imgs.slice(0, 6).map((f) => uploadImage(agent.id, f)))
      setAttach((a) => [...a, ...paths].slice(0, 6))
    } catch (err) {
      setAttachError(String((err as Error).message))
    }
    setUploading(false)
  }
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const running = tasks.find((t) => t.status === 'running')
  const now = useNow(!!running || tasks.some((t) => t.status === 'queued'))
  const hhmm = (ms: number) => new Date(ms).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })
  const lastReply = tasks.at(-1)?.reply.length ?? 0

  useEffect(() => {
    inputRef.current?.focus()
  }, [agent.id])

  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [tasks.length, lastReply])

  // 책상(작업 폴더) 파일 목록: 열 때, 그리고 일이 끝날 때마다 새로 읽기
  useEffect(() => {
    if (working) return
    fetch(`/api/desk?agentId=${agent.id}`)
      .then((r) => r.json())
      .then((d) => setDesk(d.files ?? []))
      .catch(() => setDesk([]))
  }, [agent.id, working])

  useEffect(() => {
    if (!zoom) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setZoom(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [zoom])

  const submit = () => {
    const text = draft.trim()
    if (!text || uploading) return
    onSend(text, attach, draftFirst)
    setDraft('')
    setAttach([])
    setDraftFirst(false)
    setSayNote('')
  }
  // 일하는 중에 말 걸기: 지금 하는 일에 바로 전해요
  const sayNow = async () => {
    const text = draft.trim()
    if (!text || !running) return
    setDraft('')
    const delivered = await onSay(running.id, text)
    setSayNote(delivered ? '' : '이 직원은 일하는 중에 말을 받을 수 없어서 다음 일로 맡겼어요.')
  }

  const renderTurn = (t: Task, old: boolean) => t.kind === 'summary' ? (
    <div key={t.id} className={`turn summary-turn ${old ? 'old' : ''}`}>
      <div className="summary-note">
        <b>📝 대화가 길어져서 지금까지 내용을 요약하고 새 대화로 넘어갔어요</b>
        {t.why && <span className="muted"> ({t.why})</span>}
        <details>
          <summary>요약 보기</summary>
          <pre>{t.text}</pre>
        </details>
        <span className="muted">새 대화에는 이 요약과 최근 대화 3개를 넣어서 맥락을 이어 가요.</span>
      </div>
    </div>
  ) : (
          <div key={t.id} className={`turn ${old ? 'old' : ''}`}>
            {t.kind === 'legacy' && <div className="legacy-note">예전 버전 채팅에서 옮겨 온 기록</div>}
            {t.kind === 'review' || t.kind === 'check' || t.kind === 'look' ? (
              <div className="review-note">
                <b>{t.kind === 'look' ? '🎨 범팀장 검수 전에 제작물 미감 확인 (자동)' : t.kind === 'check' ? '📨 사장님께 보고하기 전 확인 요청 (자동)' : `📥 팀원 결과가 모두 도착했어요 — 검수 ${t.round ?? 1}번째 (자동)`}</b>
                <details>
                  <summary>받은 결과 보기</summary>
                  <pre>{t.text}</pre>
                </details>
              </div>
            ) : (
            <div className={`msg me ${t.from ? 'from-lead' : ''}`} style={t.from ? ({ '--lead': AGENT_BY_ID[t.from].color } as React.CSSProperties) : undefined}>
              {t.from && (
                <div className="msg-who lead-who">
                  <img className="face small" src={faceOf(t.from)} alt="" />
                  <span>{AGENT_BY_ID[t.from].name}이 맡긴 일</span>
                </div>
              )}
              {t.attachments && t.attachments.length > 0 && (
                <div className="attach-row">
                  {t.attachments.map((p) => (
                    <button key={p} className="attach-thumb" onClick={() => setZoom({ src: fileUrl(agent.id, p), name: p })}>
                      <img src={fileUrl(agent.id, p)} alt="참고 그림" />
                    </button>
                  ))}
                </div>
              )}
              {t.draftFirst && <span className="tag-chip">🎨 시안 먼저</span>}
              {t.folder && <span className="tag-chip" title={t.folder}>📁 {t.folder.split('/').filter(Boolean).pop()}</span>}
              <div className="bubble">{t.text}</div>
              {(t.interjections ?? []).map((m, i) => (
                <div key={i} className="bubble interject" title="일하는 중에 건넨 말">💬 {m.text}</div>
              ))}
            </div>
            )}
            <div className="msg agent">
              <div className="msg-who">
                <img className="face small" src={faceOf(agent.id)} alt="" />
                <span>{agent.name}</span>
                {t.isReport && <span className="report-chip">📣 사장님께 보고</span>}
              </div>
              {t.status === 'queued' && (
                <div className="queued-note">
                  ⏳ 앞의 일을 끝내면 바로 시작할게요.
                  <button className="btn small" onClick={() => onCancel(t.id)}>맡기기 취소</button>
                </div>
              )}
              {t.steps.length > 0 && (
                <ul className="steps">
                  {t.steps.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              )}
              {(t.approvals ?? []).map((a) => <ApprovalCard key={a.id} a={a} onDecide={onDecide} />)}
              {(t.questions ?? []).map((q) => (
                <QuestionCard key={q.id} q={q} agentId={agent.id} onAnswer={onAnswer} onZoom={(src, name) => setZoom({ src, name })} />
              ))}
              {t.reply && <div className="bubble"><Markdown text={t.reply} /></div>}
              {t.status === 'running' && !t.reply && <div className="bubble typing"><i /><i /><i /></div>}
              {(t.links ?? []).length > 0 && (
                <div className="result-links">
                  {t.links!.map((l) => (
                    <a key={l.url} className="btn small sheet-link" href={l.url} target="_blank" rel="noreferrer">
                      {l.url.includes('spreadsheets') ? '📗 구글 시트 열기' : '📁 드라이브 파일 열기'}: {l.title}
                    </a>
                  ))}
                </div>
              )}
              {t.files.length > 0 && <ResultFiles agentId={agent.id} taskId={t.id} files={t.files} v={t.finishedAt} onZoom={(src, name) => setZoom({ src, name })} canOpen={!remote} />}
              {t.isReport && t.status !== 'running' && <ReportFiles report={t} allTasks={allTasks} canOpen={!remote} onZoom={(src, name) => setZoom({ src, name })} />}
              {t.error && t.status !== 'queued' && <div className="msg-error">{t.error}</div>}
              {t.status === 'queued' && <div className="msg-time">⏳ 맡긴 지 {fmtDur(now - t.createdAt)}</div>}
              {t.status === 'running' && <div className="msg-time">⏱ {fmtDur(workTime(t, now) ?? 0)}째 일하는 중{typicalMs != null && t.kind !== 'review' ? ` · 보통 ${fmtAbout(typicalMs)}` : ''}</div>}
              {(t.status === 'review' || t.status === 'done') && t.startedAt && t.finishedAt && (
                <div className="msg-time">⏱ {fmtDur(t.finishedAt - t.startedAt)} 걸림 · {hhmm(t.finishedAt)} 끝남{t.model ? ` · ${MODEL_LABEL[t.model as ModelId] ?? t.model}` : ''}{t.fallback ? ' · Claude 한도라 GPT로 대신' : ''}{t.helpers?.length ? ` · 🤝 ${t.helpers.map((h) => (h === 'gpt' ? 'GPT' : 'Gemini')).join('·')} 협업` : ''}{t.withContext ? ' · 요약 이어받음' : ''}{t.reviewSkipped ? ' · 간단한 일이라 검수 건너뜀' : ''}{t.startedAt - t.createdAt > 5000 ? ` (순서 기다린 시간 ${fmtDur(t.startedAt - t.createdAt)})` : ''}</div>
              )}
            </div>
          </div>
  )

  return (
    <aside className="chat win" style={{ '--agent': agent.color } as React.CSSProperties} aria-label={`${agent.name}와 대화`}>
      <header className="chat-head">
        <img className="face" src={faceOf(agent.id)} alt="" />
        <div className="chat-title">
          <span className="team-chip">{TEAMS[agent.team]}</span>
          <strong>{agent.name} · {agent.role}</strong>
          {engineNote && <span className="engine-note">{engineNote}</span>}
          {modelInfo && (
            <span className="model-pick" role="radiogroup" aria-label="모델">
              {(['opus', 'sonnet', 'haiku', 'gpt'] as ModelId[]).map((m) => {
                const ok = modelInfo.options.includes(m)
                return (
                  <button
                    key={m}
                    role="radio"
                    aria-checked={modelInfo.current === m}
                    className={`mp ${modelInfo.current === m ? 'on' : ''}`}
                    disabled={!ok || modelInfo.locked}
                    title={ok ? `${MODEL_TIP[m]}${modelInfo.default === m ? ' (기본값)' : ''}` : m === 'gpt' ? '이 직원은 팀장 도구·영상 커넥터 때문에 Claude 로만 일해요' : '이미지 담당은 항상 GPT 예요'}
                    onClick={() => ok && onModel(m)}
                  >
                    {MODEL_LABEL[m]}{modelInfo.default === m ? '·기본' : ''}
                  </button>
                )
              })}
            </span>
          )}
          <span className="chat-state">
            {working ? `● ${activity}…${running ? ` (${fmtDur(workTime(running, now) ?? 0)}째)` : ''}` : '대기 중'}
            {queued > 0 && ` · 줄 선 일 ${queued}개`}
            {typicalMs != null && ` · 보통 ${fmtAbout(typicalMs)}`}
          </span>
        </div>
        <button className="btn small icon chat-close" onClick={onClose} aria-label="닫기">✕</button>
        <div className="chat-actions">
        {running && <button className="btn small" onClick={() => onCancel(running.id)}>멈추기</button>}
        <button className="btn small" onClick={onRollover} disabled={working || tasks.length === 0} title="지금까지 대화를 짧게 요약하고 새 대화로 넘어가요. 요약과 최근 대화 3개를 이어받아 맥락은 잊지 않아요. (대화가 길어지면 저절로도 해요)">📝 요약하고 새로</button>
        <button className="btn small" onClick={onReset} disabled={working} title="요약 없이 완전히 새로 시작 (이전 대화는 위에 접어 둬요)">새 대화</button>
        </div>
      </header>

      <div className="chat-list" ref={listRef}>
        {tasks.length === 0 && (
          <div className="chat-empty">
            <p>{agent.intro}</p>
            <div className="examples">
              {agent.examples.map((ex) => (
                <button key={ex} onClick={() => onSend(ex, [], false)}>{ex}</button>
              ))}
            </div>
          </div>
        )}
        {(earlier.length > 0 || archived === null) && (
          <div className="earlier">
            {earlier.length > 0 && (
              <button className="btn small" onClick={() => setShowEarlier((v) => !v)}>
                {showEarlier ? '이전 대화 접기' : `🗂 이전 대화 ${earlier.length}개 보기`}
              </button>
            )}
            <button
              className="btn small"
              onClick={async () => setArchived(await loadArchived(agent.id))}
              title="오래돼서 보관함으로 옮긴 대화"
            >
              보관함 불러오기
            </button>
          </div>
        )}
        {archived && archived.length === 0 && <p className="muted center">보관함에 옮겨진 옛 대화는 없어요.</p>}
        {archived?.map((t) => renderTurn(t, true))}
        {showEarlier && earlier.map((t) => renderTurn(t, true))}
        {(showEarlier || (archived?.length ?? 0) > 0) && tasks.length > 0 && <div className="divider">── 지금 대화 ──</div>}
        {tasks.map((t) => renderTurn(t, false))}
      </div>

      {desk.length > 0 && (
        <details className="desk">
          <summary>🗂 {agent.name}의 책상 · 파일 {desk.length}개</summary>
          <ul>
            {desk.map((f) => (
              <li key={f.path}>
                <a href={fileUrl(agent.id, f.path)} target="_blank" rel="noreferrer">
                  {f.image ? '🖼' : fileIcon(f.path)} {f.path}
                </a>
              </li>
            ))}
          </ul>
          <p className="desk-path">위치: ocean-office/workspace/{agent.id}/</p>
        </details>
      )}

      {(attach.length > 0 || uploading || attachError) && (
        <div className="attach-tray">
          {attach.map((p) => (
            <span key={p} className="attach-thumb">
              <img src={fileUrl(agent.id, p)} alt="참고 그림" />
              <button className="attach-x" onClick={() => setAttach((a) => a.filter((x) => x !== p))} aria-label="빼기">✕</button>
            </span>
          ))}
          {uploading && <span className="muted">올리는 중…</span>}
          {attachError && <span className="attach-err">{attachError}</span>}
        </div>
      )}
      <div
        className="composer"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          addFiles(e.dataTransfer.files)
        }}
      >
        <button className="btn attach-btn" onClick={() => fileRef.current?.click()} title="참고 그림 붙이기 (끌어 놓기·붙여넣기도 돼요)" aria-label="참고 그림 붙이기">📎</button>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files)
            e.target.value = ''
          }}
        />
        <textarea
          onPaste={(e) => {
            const files = [...e.clipboardData.files]
            if (files.length) {
              e.preventDefault()
              addFiles(files)
            }
          }}
          ref={inputRef}
          value={draft}
          rows={2}
          placeholder={running ? `${agent.name}에게 지금 말 걸기… (Enter: 말 걸기 · 다음 일은 오른쪽 버튼)` : `${agent.name}에게 일 시키기… (Enter 보내기, Shift+Enter 줄바꿈)`}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              if (running && !attach.length && !draftFirst) sayNow()
              else submit()
            }
          }}
        />
        <div className="send-col">
          {running ? (
            <>
              <button className="btn send" onClick={sayNow} disabled={!draft.trim()} title="지금 하는 일에 바로 전해요">💬 말 걸기</button>
              <button className="btn small" onClick={submit} disabled={!draft.trim() || uploading} title="지금 일이 끝나면 새 일로 시작해요">다음 일로</button>
            </>
          ) : (
            <button className="btn send" onClick={submit} disabled={!draft.trim() || uploading}>보내기</button>
          )}
        </div>
      </div>
      <div className="composer-opts">
        <FolderButton
          current={folderState.folders[agent.id]}
          state={folderState}
          remote={remote}
          onSet={onSetFolder}
          onPick={onPickFolder}
          onOpen={onOpenFolder}
        />
        <label className={`toggle ${draftFirst ? 'on' : ''}`} title="본작업 전에 가벼운 시안을 먼저 보여 주고, 고른 걸로 진행해요">
          <input type="checkbox" checked={draftFirst} onChange={(e) => setDraftFirst(e.target.checked)} />
          🎨 시안 먼저
        </label>
        {sayNote && <span className="say-note">{sayNote}</span>}
      </div>

      {zoom && (
        <div className="lightbox" onClick={() => setZoom(null)} role="dialog" aria-label={zoom.name}>
          <figure className="win" onClick={(e) => e.stopPropagation()}>
            <img src={zoom.src} alt={zoom.name} />
            <figcaption>
              <span>{zoom.name}</span>
              <a className="btn small" href={zoom.src} target="_blank" rel="noreferrer">새 창에서 열기</a>
              <button className="btn small" onClick={() => setZoom(null)}>닫기</button>
            </figcaption>
          </figure>
        </div>
      )}
    </aside>
  )
}
