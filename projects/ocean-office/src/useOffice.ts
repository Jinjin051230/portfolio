import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AGENTS, AGENT_BY_ID, type AgentId } from './agents'

export interface DeskFile {
  path: string
  size: number
  image: boolean
  media?: boolean
  /** 'folder' 면 사장님이 고른 작업 폴더에 저장된 파일 */
  root?: 'desk' | 'folder'
}

/** 맡긴 일 / 진행 중 / 확인 대기 / 완료 */
export type TaskStatus = 'queued' | 'running' | 'review' | 'done'

export interface Approval {
  id: string
  toolName: string
  label: string
  input: string
  status: 'pending' | 'allowed' | 'denied' | 'expired'
  createdAt: number
}

export interface Question {
  id: string
  items: { question: string; options: string[]; allowOther: boolean }[]
  status: 'pending' | 'answered' | 'expired'
  answers?: string[] | null
  createdAt: number
  /** 질문할 때까지 만든 파일 (시안) */
  files?: DeskFile[]
}

export interface Task {
  id: string
  agentId: AgentId
  text: string
  /** 사장님이 붙인 참고 그림 (책상 안 경로) */
  attachments?: string[]
  /** 크레딧이 드는 도구를 쓰기 전 허락 요청 */
  approvals?: Approval[]
  /** normal: 보통 일 · review: 팀원 결과가 모여 자동으로 생긴 검수 */
  kind?: 'normal' | 'review' | 'legacy' | 'summary' | 'check' | 'look'
  /** 사장님이 고른 작업 폴더 (없으면 직원 책상) */
  folder?: string | null
  /** 이번 일로 만든 구글 시트·드라이브 링크 */
  links?: { title: string; url: string }[]
  /** 범팀장이 사장님께 올린 보고 */
  isReport?: boolean
  reportFor?: string
  /** 지금 어느 단계인지 (예: 가람 확인 중) */
  stage?: string
  reported?: boolean
  /** 이번 일에 쓴 모델 */
  model?: string
  /** 요약·최근 대화를 넣어 새 대화로 시작한 일 */
  withContext?: boolean
  /** Claude 한도가 차서 GPT 로 대신 한 일 */
  fallback?: boolean
  /** 이 일에서 함께 일한 다른 AI (gpt, gemini) */
  helpers?: string[]
  /** 간단한 일이라 검수를 건너뛰었어요 */
  reviewSkipped?: boolean
  why?: string
  /** 🎨 시안 먼저 */
  draftFirst?: boolean
  /** 일하는 중에 사장님이 건넨 말 */
  interjections?: { text: string; at: number }[]
  /** 버튼으로 고르는 질문 */
  questions?: Question[]
  round?: number
  /** 먼저 끝나야 하는 일 (순서) */
  deps?: string[]
  branchOf?: string | null
  rootId?: string
  /** 팀장이 맡긴 일이면 그 팀장 */
  from?: AgentId | null
  parentId?: string | null
  /** 이번 일에 연결된 커넥터 */
  connectors?: string[]
  status: TaskStatus
  createdAt: number
  startedAt: number | null
  finishedAt: number | null
  reply: string
  steps: string[]
  files: DeskFile[]
  error: string | null
  activity: string | null
  stopped?: boolean
}

export type ModelId = 'opus' | 'sonnet' | 'haiku' | 'gpt'
export interface ModelInfo { current: ModelId; default: ModelId; options: ModelId[]; locked: boolean }

export interface FolderItem { name: string; path: string }
export interface FolderState { folders: Partial<Record<AgentId, string>>; recent: FolderItem[]; quick: FolderItem[] }

export interface Toast {
  id: string
  agentId: AgentId
  text: string
  ok: boolean
}

export interface UsageWindow { pct: number; resetsAt: number }
export interface Usage {
  claude: { fiveHour: UsageWindow | null; sevenDay: UsageWindow | null; updatedAt: number } | null
  gpt: { connected: boolean; pct?: number; windowMinutes?: number | null; resetsAt?: number; plan?: string | null; updatedAt?: number } | null
  /** Claude 한도가 차서 GPT 로 대신 일하는 중 (until 까지) */
  claudeLimit?: { until: number; message: string } | null
}

export interface Health {
  installed: boolean
  loggedIn: boolean
  plan: string | null
  gpt?: { installed: boolean; loggedIn: boolean; method: string | null }
  videoConnectors?: string[]
}

const newId = () => Math.random().toString(36).slice(2, 10)

const post = (path: string, body: unknown = {}) =>
  fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export function useOffice() {
  const [tasks, setTasks] = useState<Record<string, Task>>({})
  const [resets, setResets] = useState<Partial<Record<AgentId, number>>>({})
  const [models, setModels] = useState<Partial<Record<AgentId, ModelInfo>>>({})
  const [folderState, setFolderState] = useState<FolderState>({ folders: {}, recent: [], quick: [] })
  const [usage, setUsage] = useState<Usage>({ claude: null, gpt: null })
  const [phoneAlerts, setPhoneAlerts] = useState<{ enabled: boolean; topic: string | null }>({ enabled: false, topic: null })
  const [phoneAccessOn, setPhoneAccessOn] = useState(false)
  const [remote, setRemote] = useState(false)
  const [online, setOnline] = useState<boolean | null>(null)
  const [health, setHealth] = useState<Health | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  /** 방금 끝낸 직원: 잠깐 '완료!' 말풍선 */
  const [justDone, setJustDone] = useState<Partial<Record<AgentId, boolean>>>({})
  const tasksRef = useRef(tasks)
  tasksRef.current = tasks

  const pushToast = useCallback((t: Omit<Toast, 'id'>) => {
    const id = newId()
    setToasts((list) => [...list, { ...t, id }].slice(-4))
    setTimeout(() => setToasts((list) => list.filter((x) => x.id !== id)), 7000)
  }, [])
  const dismissToast = useCallback((id: string) => setToasts((list) => list.filter((x) => x.id !== id)), [])

  const loadState = useCallback(async () => {
    try {
      const r = await fetch('/api/state')
      const s = await r.json()
      setTasks(Object.fromEntries((s.tasks as Task[]).map((t) => [t.id, t])))
      setResets(s.resets ?? {})
      setModels(s.models ?? {})
      setUsage({ ...(s.usage ?? { claude: null, gpt: null }), claudeLimit: s.claudeLimit ?? null })
      setPhoneAlerts(s.phoneAlerts)
      setPhoneAccessOn(!!s.phoneAccess?.enabled)
      setRemote(!!s.remote)
      setOnline(true)
    } catch {
      setOnline(false)
    }
  }, [])

  // 일이 끝나면 알림
  const onTaskFinished = useCallback(
    (t: Task) => {
      if (t.stopped) return
      const name = AGENT_BY_ID[t.agentId].name
      const imgs = t.files.filter((f) => f.image).length
      pushToast({
        agentId: t.agentId,
        ok: !t.error,
        text: t.error ? `${name}: 일을 끝내지 못했어요` : imgs ? `${name}: 완료! 그림 ${imgs}장` : `${name}: 일을 끝냈어요!`,
      })
      if (!t.error) {
        setJustDone((d) => ({ ...d, [t.agentId]: true }))
        setTimeout(() => setJustDone((d) => ({ ...d, [t.agentId]: false })), 5000)
      }
    },
    [pushToast],
  )

  useEffect(() => {
    fetch('/api/folders').then((r) => r.json()).then(setFolderState).catch(() => {})
    const loadHealth = () => fetch('/api/health').then((r) => r.json()).then(setHealth).catch(() => {})
    loadState()
    loadHealth()
    importLegacyChats()
    const es = new EventSource('/api/events')
    let first = true
    es.onopen = () => {
      // 다시 연결되면 그동안 놓친 것을 맞춰요.
      if (!first) { loadState(); loadHealth() }
      first = false
      setOnline(true)
    }
    es.onerror = () => setOnline(false)
    es.addEventListener('task', (e) => {
      const t = JSON.parse((e as MessageEvent).data) as Task
      const prev = tasksRef.current[t.id]
      if (prev?.status === 'running' && t.status === 'review') onTaskFinished(t)
      const asked = (t.approvals ?? []).filter((a) => a.status === 'pending' && !prev?.approvals?.some((p) => p.id === a.id))
      if (asked.length) pushToast({ agentId: t.agentId, ok: true, text: `${AGENT_BY_ID[t.agentId].name}: 🙋 허락이 필요해요` })
      const qs = (t.questions ?? []).filter((q) => q.status === 'pending' && !prev?.questions?.some((p) => p.id === q.id))
      if (qs.length) pushToast({ agentId: t.agentId, ok: true, text: `${AGENT_BY_ID[t.agentId].name}: ❓ 고를 게 있어요` })
      setTasks((all) => ({ ...all, [t.id]: t }))
    })
    es.addEventListener('delta', (e) => {
      const { id, text } = JSON.parse((e as MessageEvent).data)
      setTasks((all) => (all[id] ? { ...all, [id]: { ...all[id], reply: all[id].reply + text } } : all))
    })
    es.addEventListener('activity', (e) => {
      const { id, activity } = JSON.parse((e as MessageEvent).data)
      setTasks((all) => (all[id] ? { ...all, [id]: { ...all[id], activity } } : all))
    })
    es.addEventListener('usage', (e) => {
      const { claude } = JSON.parse((e as MessageEvent).data)
      setUsage((u) => ({ ...u, claude }))
    })
    es.addEventListener('claudeLimit', (e) => {
      const claudeLimit = JSON.parse((e as MessageEvent).data)
      setUsage((u) => ({ ...u, claudeLimit }))
    })
    es.addEventListener('resets', (e) => setResets(JSON.parse((e as MessageEvent).data)))
    es.addEventListener('reload', () => loadState())
    es.addEventListener('models', (e) => setModels(JSON.parse((e as MessageEvent).data)))
    es.addEventListener('folders', (e) => setFolderState(JSON.parse((e as MessageEvent).data)))
    es.addEventListener('phoneAlerts', (e) => setPhoneAlerts(JSON.parse((e as MessageEvent).data)))
    // GPT 사용량과 Claude·GPT 연결 상태도 1분마다 다시 확인해요.
    const t = setInterval(() => {
      fetch('/api/usage').then((r) => r.json()).then(setUsage).catch(() => {})
      loadHealth()
    }, 60000)
    return () => {
      es.close()
      clearInterval(t)
    }
  }, [loadState, onTaskFinished])

  const list = useMemo(() => Object.values(tasks).sort((a, b) => a.createdAt - b.createdAt), [tasks])

  /** 직원별 지금 하는 일 */
  const activity = useMemo(() => {
    const out: Partial<Record<AgentId, string>> = {}
    for (const t of list) if (t.status === 'running') out[t.agentId] = t.activity ?? '일하는 중'
    return out
  }, [list])

  /** 직원별 확인 대기 수 / 줄 선 일 수 */
  const counts = useMemo(() => {
    const out = Object.fromEntries(AGENTS.map((a) => [a.id, { review: 0, queued: 0 }])) as Record<AgentId, { review: number; queued: number }>
    for (const t of list) {
      if (t.status === 'review') out[t.agentId].review++
      if (t.status === 'queued') out[t.agentId].queued++
    }
    return out
  }, [list])

  /** 지금 대화 (새 대화 이후) */
  const chatOf = useCallback(
    (agentId: AgentId) => list.filter((t) => t.agentId === agentId && t.createdAt > (resets[agentId] ?? 0)),
    [list, resets],
  )
  /** 이전 대화 (새 대화 전 · 지우지 않아요) */
  const earlierOf = useCallback(
    (agentId: AgentId) => list.filter((t) => t.agentId === agentId && t.createdAt <= (resets[agentId] ?? 0)),
    [list, resets],
  )

  const send = useCallback(async (agentId: AgentId, text: string, attachments: string[] = [], draftFirst = false) => {
    const r = await post('/api/tasks', { agentId, text, attachments, draftFirst }).catch(() => null)
    if (!r?.ok) {
      const body = await r?.json().catch(() => ({}))
      pushToast({ agentId, ok: false, text: body?.error ?? '로컬 서버에 연결할 수 없어요.' })
      return
    }
    const t = (await r.json()) as Task
    setTasks((all) => ({ ...all, [t.id]: all[t.id] ?? t }))
  }, [pushToast])

  const cancel = useCallback((taskId: string) => { post(`/api/tasks/${taskId}/cancel`).catch(() => {}) }, [])
  const ack = useCallback((taskId: string) => { post(`/api/tasks/${taskId}/ack`).catch(() => {}) }, [])
  const reset = useCallback((agentId: AgentId) => { post('/api/reset', { agentId }).catch(() => {}) }, [])
  const rollover = useCallback((agentId: AgentId) => { post('/api/rollover', { agentId }).catch(() => {}) }, [])
  const decide = useCallback((approvalId: string, decision: 'allow' | 'deny') => {
    post(`/api/approvals/${approvalId}`, { decision }).catch(() => {})
  }, [])
  /** 직원의 작업 폴더 정하기 (null = 기본 책상) */
  const setFolder = useCallback(async (agentId: AgentId, path: string | null) => {
    const r = await post('/api/folders/set', { agentId, path }).then((x) => x.json()).catch(() => null)
    if (r?.folders) setFolderState(r)
    return r?.error as string | undefined
  }, [])
  /** 맥의 Finder 폴더 선택 창 → 고른 폴더를 그 직원의 작업 폴더로 */
  const pickFolder = useCallback(async (agentId: AgentId) => {
    const r = await post('/api/folders/pick').then((x) => x.json()).catch(() => null)
    if (!r || r.cancelled) return undefined
    if (r.error) return r.error as string
    return setFolder(agentId, r.path)
  }, [setFolder])
  const openFolder = useCallback((path: string) => { post('/api/folders/open', { path }).catch(() => {}) }, [])
  const setModel = useCallback(async (agentId: AgentId, model: ModelId) => {
    const r = await post('/api/models', { agentId, model }).then((x) => x.json()).catch(() => null)
    if (r?.current) setModels((m) => ({ ...m, [agentId]: r }))
  }, [])
  const answer = useCallback((questionId: string, answers: string[]) => {
    post(`/api/questions/${questionId}`, { answers }).catch(() => {})
  }, [])
  /** 일하는 중에 말 걸기 → 전달됐는지 */
  const say = useCallback(async (taskId: string, text: string) => {
    const r = await post(`/api/tasks/${taskId}/say`, { text }).then((x) => x.json()).catch(() => null)
    return !!r?.delivered
  }, [])

  /** 직원별 허락 기다리는 수 */
  const asking = useMemo(() => {
    const out: Partial<Record<AgentId, number>> = {}
    for (const t of list) {
      const n = (t.approvals ?? []).filter((a) => a.status === 'pending').length + (t.questions ?? []).filter((q) => q.status === 'pending').length
      if (n) out[t.agentId] = (out[t.agentId] ?? 0) + n
    }
    return out
  }, [list])

  return {
    tasks: list, activity, counts, chatOf, justDone, toasts, dismissToast,
    usage, health, online, remote, phoneAlerts, setPhoneAlerts, phoneAccessOn, setPhoneAccessOn,
    send, cancel, ack, reset, rollover, decide, asking, answer, say, earlierOf, models, setModel, folderState, setFolder, pickFolder, openFolder,
  }
}

/** 참고 그림을 직원 책상에 올려요 → 책상 안 경로 */
export async function uploadImage(agentId: AgentId, file: File): Promise<string> {
  const r = await fetch(`/api/upload?agentId=${agentId}&name=${encodeURIComponent(file.name || 'image')}`, {
    method: 'POST',
    headers: { 'Content-Type': file.type },
    body: file,
  })
  const d = await r.json()
  if (!r.ok) throw new Error(d.error ?? '올리지 못했어요.')
  return d.path as string
}

/** 보관함(오래된 대화)에서 한 직원 기록 불러오기 */
export async function loadArchived(agentId: AgentId): Promise<Task[]> {
  const r = await fetch(`/api/history?agentId=${agentId}`).then((x) => x.json()).catch(() => ({ tasks: [] }))
  return r.tasks ?? []
}

/** 첫 버전에서 브라우저에만 저장되던 채팅을 서버 기록으로 옮겨요 (한 번만) */
export async function importLegacyChats() {
  let raw: string | null = null
  try { raw = localStorage.getItem('ocean-office:chats') } catch { return }
  if (!raw) return
  try {
    const chats = JSON.parse(raw)
    const has = chats && typeof chats === 'object' && Object.values(chats).some((v) => Array.isArray(v) && v.length > 0)
    if (!has) {
      try { localStorage.removeItem('ocean-office:chats') } catch { /* 괜찮아요 */ }
      return
    }
    const r = await fetch('/api/import-legacy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chats }) })
    if (r.ok) {
      try {
        localStorage.setItem('ocean-office:chats-imported', raw)
        localStorage.removeItem('ocean-office:chats')
      } catch { /* 괜찮아요 */ }
    }
  } catch { /* 다음에 다시 */ }
}
