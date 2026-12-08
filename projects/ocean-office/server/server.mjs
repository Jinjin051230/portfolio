// Ocean Company 로컬 서버.
// - 맡긴 일(작업)을 직원별로 줄 세워, 이 PC에 로그인된 `claude` 명령어(API 키 없음)로 처리해요.
// - 진행 상황은 /api/events 로 모든 화면(PC·휴대폰)에 실시간으로 알려 줘요.
// - 일이 끝나면 맥 알림, 켜 두었다면 휴대폰 알림(ntfy)도 보내요.
// - `npm run build` 로 만든 화면(dist)도 함께 보여 줘요.
//   기본은 이 PC 안(127.0.0.1:8787)에서만 열리고, '휴대폰 접속'을 켜면 같은 와이파이에서 열쇠가 있어야 열려요.
import { spawn, execFile } from 'node:child_process'
import { createReadStream, existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { mkdir, readFile, writeFile, readdir, stat, rename, open, copyFile, cp, rm } from 'node:fs/promises'
import { networkInterfaces, homedir } from 'node:os'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import QRCode from 'qrcode'
import ExcelJS from 'exceljs'
import { AGENTS, COMMON_PROMPT, MODELS, REVIEW_MODEL, ROLES_VERSION, codexGeneralPrompt, codexPrompt } from './agents.mjs'
import { createAnimalConfig, isReadOnlyTool } from './animal-config.mjs'
import { bin, childPath } from './bins.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DATA_DIR = join(ROOT, 'data')
const STATE_FILE = join(DATA_DIR, 'state.json')
const TASKS_FILE = join(DATA_DIR, 'tasks.json')
const WORKSPACE = join(ROOT, 'workspace')
const DIST = join(ROOT, 'dist')
// OCEAN_PORT 만 봐요 (다른 도구가 넣어 주는 PORT 는 무시)
const PORT = Number(process.env.OCEAN_PORT ?? 8787)
const LAN_PORT = PORT + 1
const HOST = '127.0.0.1'
const MAX_TASKS = 1500 // 메모리에 두는 수. 넘으면 오래된 완료 일은 보관함(history/archive.jsonl)으로 옮겨요

const LOCAL_ORIGINS = new Set([PORT, 5180].flatMap((p) => [`http://127.0.0.1:${p}`, `http://localhost:${p}`]))
const LOCAL_HOSTS = new Set([PORT, 5180].flatMap((p) => [`127.0.0.1:${p}`, `localhost:${p}`]))

// 직원이 허락 없이 쓸 수 있는 도구. 터미널 명령(Bash)은 막아 둬요.
const ALLOWED_TOOLS = ['Read', 'Write', 'Edit', 'Glob', 'Grep', 'WebSearch', 'WebFetch', 'TodoWrite']
const BLOCKED_TOOLS = ['Bash']
// 직원 전용 도구 서버(ocean-mcp)가 이 서버에 허락을 물을 때 쓰는 비밀 열쇠 (켤 때마다 새로)
const INTERNAL_KEY = randomBytes(24).toString('hex')
const animalConfig = createAnimalConfig(join(ROOT, 'data'))

/** 팀장이 팀원을 고를 때 보는 한 줄 소개 */
const ROLE_LABEL = {
  orca: '총괄 팀장', manta: '제작 팀장 - 상세페이지·이미지·영상·모션·음악 제작 묶음', jelly: '상세페이지 기획·제작', fish: 'GPT 이미지 생성',
  seal: '영상·모션그래픽·배경음악', octopus: '리서치·카드뉴스 기획·제작', turtle: '비서·글쓰기·번역', otter: '데이터 분석·재무',
}

// ───────── 모델 · 긴 대화 이어 가기 ─────────
/** 대화(맥락)가 이만큼 커지면 요약하고 새 대화로 넘어가요 (토큰) */
const CONTEXT_LIMIT = Number(process.env.OCEAN_CONTEXT_LIMIT ?? 120_000)

/** 직원이 지금 쓰는 모델: 사장님이 고른 것 → 없으면 기본값 */
function modelOf(agentId) {
  const a = AGENTS[agentId]
  if (a.modelLocked) return a.model
  const m = state.models?.[agentId] ?? a.model ?? 'sonnet'
  return m === 'gpt' && a.noGpt ? a.model : m
}
function modelInfo() {
  return Object.fromEntries(Object.entries(AGENTS).map(([id, a]) => [id, {
    current: modelOf(id),
    default: a.model,
    options: a.modelLocked ? [a.model] : MODELS.filter((m) => !(m === 'gpt' && a.noGpt)),
    locked: !!a.modelLocked,
  }]))
}

/** 새 대화로 넘어갔을 때 넣어 줄 맥락: 요약 + 최근 대화 몇 개 */
function contextFor(agentId) {
  const sum = state.summaries?.[agentId]
  const recent = tasks
    .filter((t) => t.agentId === agentId && (t.kind ?? 'normal') === 'normal' && (t.status === 'review' || t.status === 'done'))
    .slice(-3)
  const lines = []
  if (sum?.text) lines.push('[지난 대화 요약 — 대화가 길어져 새로 이어 가는 중이에요]', sum.text)
  if (recent.length) {
    lines.push('[최근 대화]')
    for (const t of recent) {
      lines.push(`사장님${t.from ? `(${AGENTS[t.from]?.name} 통해)` : ''}: ${t.text.replace(/\s+/g, ' ').slice(0, 400)}`)
      if (t.reply) lines.push(`너: ${t.reply.replace(/\s+/g, ' ').slice(-700)}`)
    }
  }
  return lines.length ? lines.join('\n') : ''
}

/** 지금까지 대화를 짧게 요약해요 (Haiku). 실패하면 최근 대화를 그대로 이어 붙여요. */
function summarize(agentId) {
  const prev = state.summaries?.[agentId]
  const since = prev?.at ?? 0
  const list = tasks.filter((t) => t.agentId === agentId && t.createdAt > since && t.kind !== 'summary').slice(-40)
  const transcript = list.map((t) => `사장님: ${t.text.replace(/\s+/g, ' ').slice(0, 300)}\n${AGENTS[agentId].name}: ${(t.reply || '').replace(/\s+/g, ' ').slice(-600)}${t.files?.length ? `\n(만든 파일: ${t.files.map((f) => f.path).join(', ')})` : ''}`).join('\n\n')
  const prompt = [
    `아래는 Ocean Company 직원 "${AGENTS[agentId].name}"와 사장님의 대화예요. 대화를 새로 시작해도 이어서 일할 수 있게 한국어로 15줄 이내로 요약해 줘.`,
    '꼭 넣을 것: 사장님 취향·정한 것, 진행 중이거나 남은 일, 만든 파일 이름, 조심할 점. 요약만 써.',
    prev?.text ? `\n[이전 요약]\n${prev.text}` : '',
    `\n[대화]\n${transcript}`,
  ].join('\n')
  const fallback = () => list.slice(-6).map((t) => `- ${t.text.replace(/\s+/g, ' ').slice(0, 120)} → ${(t.reply || '').replace(/\s+/g, ' ').slice(-160)}`).join('\n')
  return new Promise((done) => {
    const env = { ...process.env, PATH: childPath() }
    delete env.ANTHROPIC_API_KEY
    execFile(bin('claude'), ['-p', prompt, '--model', 'haiku', '--output-format', 'json', '--settings', animalConfig.files.basic,
      '--strict-mcp-config', '--disallowedTools', 'Bash,Write,Edit,Read,Glob,Grep,WebSearch,WebFetch,Task'],
    { cwd: deskOf(agentId), env, timeout: 120000, maxBuffer: 8 << 20 }, (err, stdout) => {
      try {
        const r = JSON.parse(stdout)
        if (!r.is_error && r.result) return done(String(r.result).trim())
      } catch { /* 아래로 */ }
      done(fallback())
    })
  })
}

/** 대화가 길어졌으면 요약하고 새 대화로 넘어가요. 그동안 그 직원의 다음 일은 잠깐 기다려요. */
const rolling = new Set()
async function rollover(agentId, why) {
  if (rolling.has(agentId)) return
  rolling.add(agentId)
  try {
    const text = await summarize(agentId)
    const now = Date.now()
    state.summaries = { ...(state.summaries ?? {}), [agentId]: { text, at: now } }
    delete state.sessions[agentId]
    if (state.codexSessions) delete state.codexSessions[agentId]
    state.needsContext = { ...(state.needsContext ?? {}), [agentId]: true }
    await saveState()
    // 채팅에 '요약하고 넘어갔어요' 표시 (일로 실행되지는 않아요)
    const note = {
      id: newId(), agentId, text, kind: 'summary', status: 'done', createdAt: now, startedAt: null, finishedAt: now,
      reply: '', steps: [], files: [], error: null, activity: null, approvals: [], questions: [], interjections: [],
      attachments: [], from: null, parentId: null, deps: [], why,
    }
    tasks.push(note)
    pushTask(note)
    saveTasksSoon(true)
    journal(note).catch(() => {})
  } finally {
    rolling.delete(agentId)
    startNext(agentId)
  }
}

/** 시안 먼저 (사장님이 '🎨 시안 먼저'를 켜고 보낸 일) */
const DRAFT_RULE = (leader) => leader
  ? '[시안 먼저] 이번엔 바로 맡기지 말고, 먼저 "누구에게 무엇을 어떤 순서로" 맡길지 계획만 짧게 보여 줘. 그다음 ask_boss 로 "이대로 진행할까요?"(이대로 진행 / 고쳐서 진행)을 물어보고, 답에 따라 맡겨. 팀원에게 맡길 때도 시안 먼저로 맡겨져.'
  : '[시안 먼저] 이번엔 본작업 전에 가벼운 시안 2~3개를 먼저 만들어 보여 줘 (작은 파일이나 짧은 글, 이름: 시안A·시안B…). 그다음 ask_boss 로 "어느 시안으로 갈까요?"(시안 이름들 + 다시 만들어 줘)를 물어보고, 고른 걸로 본작업을 끝까지 해.'

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg'])
const MEDIA_EXT = new Set(['.mp4', '.webm', '.mov', '.mp3', '.wav', '.m4a'])
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.csv': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
}

// ───────── 저장되는 상태 ─────────
/** @type {{ sessions: Record<string,string>, resets: Record<string,number>, phoneAlerts: {enabled:boolean, topic:string|null}, phoneAccess: {enabled:boolean, token:string|null}, usage: any }} */
let state = { sessions: {}, codexSessions: {}, resets: {}, phoneAlerts: { enabled: false, topic: null }, phoneAccess: { enabled: false, token: null }, usage: null }
/** 맡긴 일 목록 (오래된 것부터) */
let tasks = []
/** agentId → 지금 돌고 있는 claude 프로세스 */
const running = new Map()

async function loadJson(file, fallback) {
  try { return JSON.parse(await readFile(file, 'utf8')) } catch { return fallback }
}
async function saveJson(file, data) {
  await mkdir(DATA_DIR, { recursive: true })
  const tmp = `${file}.tmp`
  await writeFile(tmp, JSON.stringify(data, null, 1))
  await rename(tmp, file)
}
let saveTimer = null
function saveTasksSoon(now = false) {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => saveJson(TASKS_FILE, tasks).catch(() => {}), now ? 0 : 1500)
}
const saveState = () => saveJson(STATE_FILE, state).catch(() => {})

// ───────── 실시간 알림 (SSE) ─────────
const clients = new Set()
function broadcast(event, data) {
  // 끊긴 화면에 쓰다가 서버가 멈추지 않게 조심해요
  const line0 = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
  for (const res of [...clients]) {
    try { if (res.writableEnded || res.destroyed) clients.delete(res); else res.write(line0) } catch { clients.delete(res) }
  }
  return

  const line = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
  for (const res of clients) res.write(line)
}
setInterval(() => {
  for (const res of [...clients]) {
    try { if (res.writableEnded || res.destroyed) clients.delete(res); else res.write(': ping\n\n') } catch { clients.delete(res) }
  }
}, 25000)

const publicTask = (t) => t
const pushTask = (t) => broadcast('task', publicTask(t))

// ───────── 도우미 ─────────
const deskOf = (agentId) => join(WORKSPACE, agentId)
const newId = () => randomBytes(6).toString('hex')

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(body))
}

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const c of req) {
    size += c.length
    if (size > 200_000) throw new Error('부탁이 너무 길어요.')
    chunks.push(c)
  }
  const text = Buffer.concat(chunks).toString('utf8')
  return text ? JSON.parse(text) : {}
}

function authStatus() {
  return new Promise((done) => {
    execFile(bin('claude'), ['auth', 'status'], { timeout: 20000 }, (err, stdout) => {
      if (err && !stdout) return done({ installed: false, loggedIn: false })
      try {
        const s = JSON.parse(stdout)
        done({ installed: true, loggedIn: !!s.loggedIn, plan: s.subscriptionType ?? null })
      } catch {
        done({ installed: true, loggedIn: false })
      }
    })
  })
}

/** GPT(Codex) 로그인 상태 */
function codexStatus() {
  return new Promise((done) => {
    execFile(bin('codex'), ['login', 'status'], { timeout: 20000 }, (err, stdout, stderr) => {
      if (err && err.code === 'ENOENT') return done({ installed: false, loggedIn: false })
      const out = `${stdout}${stderr}`
      done({ installed: true, loggedIn: /logged in/i.test(out) && !/not logged in/i.test(out), method: /chatgpt/i.test(out) ? 'chatgpt' : null })
    })
  })
}

/** 맥 알림 (화면이 뒤에 있어도 보여요) */
function macNotify(title, message) {
  if (process.platform !== 'darwin') return
  const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').slice(0, 180)
  execFile('osascript', ['-e', `display notification "${esc(message)}" with title "${esc(title)}" sound name "Glass"`], () => {})
}

/** 휴대폰 알림 (ntfy.sh). 누가 끝냈는지만 보내고, 맡긴 일 내용은 보내지 않아요. */
async function phoneNotify(title, message) {
  const { enabled, topic } = state.phoneAlerts
  if (!enabled || !topic) return { ok: false, error: '휴대폰 알림이 꺼져 있어요.' }
  try {
    const r = await fetch('https://ntfy.sh/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic, title, message, tags: ['ocean'] }),
      signal: AbortSignal.timeout(8000),
    })
    return r.ok ? { ok: true } : { ok: false, error: `ntfy 응답 ${r.status}` }
  } catch (err) {
    return { ok: false, error: String(err?.message ?? err) }
  }
}

/** 도구 사용을 사람이 읽을 한 줄로 */
function describeTool(name, input = {}) {
  const short = (s) => {
    const t = String(s).replace(/^.*\/workspace\/[^/]+\//, '')
    return t.length > 40 ? t.slice(0, 40) + '…' : t
  }
  switch (name) {
    case 'WebSearch': return `웹 검색: ${short(input.query ?? '')}`
    case 'WebFetch': return '웹페이지 읽는 중'
    case 'Read': return `파일 읽기: ${short(input.file_path ?? '')}`
    case 'Write': return `파일 만들기: ${short(input.file_path ?? '')}`
    case 'Edit': return `파일 고치기: ${short(input.file_path ?? '')}`
    case 'Glob': return '파일 찾는 중'
    case 'Grep': return '내용 찾는 중'
    case 'TodoWrite': return '할 일 정리 중'
    case 'ToolSearch': return '쓸 도구 찾는 중'
    case 'mcp__ocean__delegate': return `업무 맡김 → ${AGENTS[input.member]?.name ?? input.member}: ${short(input.task ?? '')}`
    case 'mcp__ocean__team_status': return '팀 진행 상황 확인'
    case 'mcp__ocean__save_excel': return `엑셀 저장: ${short(input.file_name ?? '')}`
    case 'mcp__ocean__ask_boss': return '사장님께 버튼으로 묻는 중'
    case 'mcp__ocean__ask_gpt': return input.make_image ? `🤝 GPT에게 그림 부탁: ${short(input.request ?? '')}` : `🤝 GPT에게 부탁: ${short(input.request ?? '')}`
    case 'mcp__ocean__ask_gemini': return `🤝 Gemini에게 묻기: ${short(input.request ?? '')}`
    default: {
      const m = /^mcp__claude_ai_(.+?)__(.+)$/.exec(name)
      if (m) return `${m[1].replace(/_/g, ' ')} · ${m[2].replace(/[_-]/g, ' ')}`
      return `${name} 쓰는 중`
    }
  }
}

/** 책상 안 파일 목록 (하위 폴더 2단계까지) → { 상대경로: {mtime,size} } */
async function snapshot(desk) {
  const out = {}
  let count = 0
  async function walk(dir, depth) {
    let names = []
    try { names = await readdir(dir) } catch { return }
    for (const name of names) {
      if (++count > 3000) return // 아주 큰 폴더는 앞부분만
      if (name.startsWith('.') || name === 'node_modules') continue
      const full = join(dir, name)
      const s = await stat(full).catch(() => null)
      if (!s) continue
      if (s.isDirectory()) { if (depth < 2) await walk(full, depth + 1) }
      else out[relative(desk, full)] = { mtime: s.mtimeMs, size: s.size }
    }
  }
  await walk(desk, 0)
  return out
}
/** 결과 파일의 실제 위치 (책상 또는 사장님이 고른 작업 폴더) */
const fileAbs = (task, f) => join(f.root === 'folder' && task.folder ? task.folder : deskOf(task.agentId), f.path)

const fileInfo = (path, size) => ({ path, size, image: IMAGE_EXT.has(extname(path).toLowerCase()), media: MEDIA_EXT.has(extname(path).toLowerCase()) || undefined })

// ───────── 사용량 ─────────
function recordClaudeUsage(info) {
  const w = info?.unifiedWindows ?? {}
  const pick = (x) => (x ? { pct: Math.round((x.utilization ?? 0) * 100), resetsAt: (x.resetsAt ?? 0) * 1000 } : null)
  state.usage = {
    fiveHour: pick(w.five_hour),
    sevenDay: pick(w.seven_day) ?? (info?.rateLimitType === 'seven_day' ? pick(info) : null),
    updatedAt: Date.now(),
  }
  saveState()
  broadcast('usage', { claude: state.usage })
}

/** GPT(Codex) 사용량: 이 맥의 Codex 기록 중 가장 최근 것에서 읽어요. */
let gptCache = { at: 0, value: null }
async function gptUsage() {
  if (Date.now() - gptCache.at < 30000) return gptCache.value
  let value = { connected: false }
  try {
    const base = join(homedir(), '.codex', 'sessions')
    // sessions/YYYY/MM/DD/*.jsonl → 가장 최근 날짜 폴더부터
    const latestDir = async (dir) => (await readdir(dir)).filter((n) => /^\d+$/.test(n)).sort().pop()
    const y = await latestDir(base)
    const m = y && (await latestDir(join(base, y)))
    const d = m && (await latestDir(join(base, y, m)))
    if (d) {
      const dir = join(base, y, m, d)
      const files = (await readdir(dir)).filter((n) => n.endsWith('.jsonl'))
      let newest = null
      for (const f of files) {
        const s = await stat(join(dir, f))
        if (!newest || s.mtimeMs > newest.mtime) newest = { path: join(dir, f), mtime: s.mtimeMs }
      }
      if (newest) {
        const fh = await open(newest.path)
        const { size } = await fh.stat()
        const len = Math.min(size, 400_000)
        const buf = Buffer.alloc(len)
        await fh.read(buf, 0, len, size - len)
        await fh.close()
        const lines = buf.toString('utf8').split('\n').reverse()
        for (const line of lines) {
          if (!line.includes('"rate_limits"')) continue
          try {
            const find = (o) => (o && typeof o === 'object' ? o.rate_limits ?? Object.values(o).map(find).find(Boolean) : null)
            const rl = find(JSON.parse(line))
            if (rl?.primary) {
              value = {
                connected: true,
                pct: Math.round(rl.primary.used_percent ?? 0),
                windowMinutes: rl.primary.window_minutes ?? null,
                resetsAt: (rl.primary.resets_at ?? 0) * 1000,
                plan: rl.plan_type ?? null,
                updatedAt: newest.mtime,
              }
              break
            }
          } catch { /* 다음 줄 */ }
        }
      }
    }
  } catch { /* Codex 기록이 없으면 미연결 */ }
  gptCache = { at: Date.now(), value }
  return value
}

// ───────── 일 처리 ─────────
const isDone = (t) => t.status === 'review' || t.status === 'done'
/** 앞 순서(after) 일이 다 끝났는지 */
const depsMet = (t) => (t.deps ?? []).every((id) => {
  const d = tasks.find((x) => x.id === id)
  return !d || isDone(d)
})

function startNext(agentId) {
  if (running.has(agentId) || rolling.has(agentId)) return
  const next = tasks.find((t) => t.agentId === agentId && t.status === 'queued' && depsMet(t))
  if (next) runTask(next)
}
const startAll = () => { for (const id of Object.keys(AGENTS)) startNext(id) }

// ───────── Claude 한도가 차면 GPT 로 대신 ─────────
const LIMIT_RE = /hit your .*limit|usage limit|limit reached|rate limit|limit · resets|out of (extra )?usage/i
/** 지금 Claude 한도가 차 있나요? (초기화 시각이 지나면 다시 Claude 로) */
let lastUsageCheck = 0
const claudeLimited = () => {
  const now = Date.now()
  const limited = claudeLimitedRaw(now)
  if (limited && now - lastUsageCheck > 10 * 60 * 1000) { lastUsageCheck = now; refreshClaudeUsage() }
  return limited
}
const claudeLimitedRaw = (now) => {
  if (state.claudeLimit && state.claudeLimit.until > now) return true
  // 사용량이 이미 100% 이상이면 실패를 기다리지 않고 바로 GPT 로
  const full = [state.usage?.fiveHour, state.usage?.sevenDay].find((w) => w && w.pct >= 100 && w.resetsAt > now)
  if (full) { state.claudeLimit = { until: full.resetsAt, message: '사용량 100%', at: now }; return true }
  return false
}
/** GPT 로 대신할 수 있는 직원 (영상 커넥터를 쓰는 몽실만 Claude 전용) */
const canFallback = (agent) => agent.connectors !== 'video'
function markClaudeLimit(message) {
  const now = Date.now()
  const resets = [state.usage?.fiveHour, state.usage?.sevenDay]
    .filter((w) => w && w.resetsAt > now && (w.pct ?? 0) >= 95)
    .map((w) => w.resetsAt)
  const until = resets.length ? Math.max(...resets) : now + 30 * 60 * 1000
  state.claudeLimit = { until, message: String(message).slice(0, 200), at: now }
  saveState()
  broadcast('claudeLimit', state.claudeLimit)
}
/** Claude 에 아주 짧게 물어서 지금 사용량을 새로 받아요 (요금제가 바뀌었거나 초기화됐을 때 바로 알아채려고). */
let usageCheck = null
function refreshClaudeUsage() {
  if (usageCheck) return usageCheck
  usageCheck = new Promise((resolveP) => {
    const env = { ...process.env, PATH: childPath() }
    delete env.ANTHROPIC_API_KEY
    const child = spawn(bin('claude'), ['-p', '--model', 'haiku', '--output-format', 'stream-json', '--verbose', '--max-turns', '1', '--tools', '', '--strict-mcp-config', '--setting-sources', '', 'ok'], { cwd: WORKSPACE, env, stdio: ['ignore', 'pipe', 'ignore'] })
    let buf = ''
    let info = null
    child.stdout.on('data', (c) => {
      buf += c.toString('utf8')
      for (const line of buf.split('\n')) {
        if (!line.includes('"rate_limit_event"')) continue
        try { info = JSON.parse(line).rate_limit_info } catch {}
      }
      buf = buf.slice(buf.lastIndexOf('\n') + 1)
    })
    const done = () => {
      if (info) {
        recordClaudeUsage(info)
        if (info.status === 'allowed' && state.claudeLimit) { state.claudeLimit = null; saveState(); broadcast('claudeLimit', null) }
      }
      usageCheck = null
      resolveP(info)
      if (info?.status === 'allowed') startAll()
    }
    child.on('close', done)
    child.on('error', done)
    setTimeout(() => child.kill('SIGTERM'), 60000)
  })
  return usageCheck
}

// ───────── 협업: Claude 직원이 GPT·Gemini 에게 부탁하기 ─────────
/** taskId → 돌고 있는 도우미 프로세스들 (일이 멈추면 같이 꺼요) */
const helperKids = new Map()
function killHelpers(taskId) {
  for (const c of helperKids.get(taskId) ?? []) c.kill('SIGTERM')
  helperKids.delete(taskId)
}
/** 직원이 넘긴 파일 경로를 확인해요 (작업 공간·작업 폴더 안만) */
function helperPath(task, p) {
  if (typeof p !== 'string' || !p) return null
  const roots = [deskOf(task.agentId), WORKSPACE, task.folder].filter(Boolean)
  for (const r of roots) {
    const full = resolve(r, p)
    if ((full === r || full.startsWith(r + sep)) && existsSync(full)) return full
  }
  return null
}
function runHelper(task, cmd, args, cwd, onLine) {
  return new Promise((resolveP) => {
    const child = spawn(bin(cmd), args, { cwd, env: { ...process.env, PATH: childPath() }, stdio: ['ignore', 'pipe', 'pipe'] })
    const set = helperKids.get(task.id) ?? new Set()
    set.add(child); helperKids.set(task.id, set)
    let buf = '', err = ''
    child.stdout.on('data', (c) => {
      buf += c.toString('utf8')
      let nl
      while ((nl = buf.indexOf('\n')) >= 0) { onLine(buf.slice(0, nl)); buf = buf.slice(nl + 1) }
    })
    child.stderr.on('data', (c) => { err += c.toString('utf8') })
    const timer = setTimeout(() => child.kill('SIGTERM'), 25 * 60 * 1000)
    const done = (code) => { clearTimeout(timer); if (buf) onLine(buf); set.delete(child); resolveP({ code, err }) }
    child.on('close', done)
    child.on('error', (e) => { err += e.message; done(-1) })
  })
}
async function askHelper(req, res) {
  const body = await readBody(req)
  const task = tasks.find((t) => t.id === body.taskId && t.status === 'running')
  if (!task) return sendJson(res, 404, { error: '진행 중인 일이 아니에요.' })
  const engine = body.engine === 'gemini' ? 'gemini' : 'gpt'
  const request = String(body.request ?? '').trim()
  if (!request) return sendJson(res, 400, { error: '부탁 내용이 비었어요.' })
  const files = (Array.isArray(body.files) ? body.files : []).map((p) => helperPath(task, p)).filter(Boolean).slice(0, 6)
  const workDir = task.folder ?? deskOf(task.agentId)
  const before = await snapshot(workDir)
  const startedAt = Date.now()
  const label = engine === 'gpt' ? (body.make_image ? 'GPT에게 그림 부탁 중' : 'GPT에게 묻는 중') : 'Gemini에게 묻는 중'
  task.steps.push(`🤝 ${label}`)
  task.activity = label
  pushTask(task)
  let text = ''
  let error = null
  if (engine === 'gpt') {
    const args = ['exec', '--json', '--skip-git-repo-check', '-s', 'workspace-write']
    for (const f of files) if (IMAGE_EXT.has(extname(f).toLowerCase())) args.push(`--image=${f}`)
    const other = files.filter((f) => !IMAGE_EXT.has(extname(f).toLowerCase()))
    const prompt = body.make_image
      ? codexPrompt(AGENTS.fish, request, files.filter((f) => IMAGE_EXT.has(extname(f).toLowerCase())).map((f) => basename(f)), !!body.draft)
      : [`Ocean Company 직원 ${AGENTS[task.agentId].name}의 부탁이야. 한국어로 답해. 파일을 만들면 지금 폴더에 저장하고 파일 이름을 알려 줘.`,
         other.length ? `참고 파일: ${other.join(', ')}` : '', '', '<부탁>', request, '</부탁>'].filter((l) => l !== '').join('\n')
    args.push('--', prompt)
    let threadId = null
    const r = await runHelper(task, 'codex', args, workDir, (line) => {
      let m; try { m = JSON.parse(line) } catch { return }
      if (m.type === 'thread.started') threadId = m.thread_id
      else if (m.type === 'item.completed' && m.item?.type === 'agent_message' && m.item.text) text += (text ? '\n\n' : '') + m.item.text
      else if (m.type === 'turn.failed' || m.type === 'error') error = m.error?.message ?? m.message ?? 'GPT 오류'
    })
    if (r.code !== 0 && !error) error = /login|auth/i.test(r.err) ? 'GPT 로그인이 필요해요 (codex login).' : r.err.trim().split('\n').slice(-2).join(' ') || `GPT가 코드 ${r.code}로 끝났어요.`
    // 그림이 폴더에 안 옮겨졌으면 Codex 그림 보관함에서 가져와요
    if (threadId) {
      const now = await snapshot(workDir)
      const made = Object.entries(now).some(([p, st]) => IMAGE_EXT.has(extname(p).toLowerCase()) && (!before[p] || before[p].mtime !== st.mtime))
      if (!made) {
        const gen = join(homedir(), '.codex', 'generated_images', threadId)
        for (const name of await readdir(gen).catch(() => [])) {
          const st = await stat(join(gen, name)).catch(() => null)
          if (st && st.mtimeMs >= startedAt) await copyFile(join(gen, name), join(workDir, `gpt-${new Date(st.mtimeMs).toISOString().slice(0, 19).replace(/[T:]/g, '-')}${extname(name)}`))
        }
      }
    }
  } else {
    // Gemini: 읽기만 (파일은 @경로 로 보여 줘요)
    const prompt = [`Ocean Company 직원 ${AGENTS[task.agentId].name}의 부탁이야. 한국어로 답해.`,
      files.length ? `참고 파일: ${files.map((f) => '@' + f).join(' ')}` : '', '', request].filter((l) => l !== '').join('\n')
    let out = ''
    const r = await runHelper(task, 'gemini', ['-p', prompt, '-o', 'json', '--approval-mode', 'plan', '--skip-trust',
      ...[...new Set([WORKSPACE, task.folder].filter(Boolean))].flatMap((d) => ['--include-directories', d])], workDir, (line) => { out += line + '\n' })
    try { const j = JSON.parse(out.slice(out.indexOf('{'))); text = j.response ?? ''; if (j.error) error = j.error.message ?? String(j.error) } catch { text = out.trim() }
    if (r.code !== 0 && !error) error = /auth|login|credential/i.test(r.err + out) ? 'Gemini 로그인이 필요해요. 터미널에서 gemini 를 한 번 실행해 Google 계정으로 로그인해 주세요.' : (r.err.trim().split('\n').slice(-2).join(' ') || `Gemini가 코드 ${r.code}로 끝났어요.`)
  }
  const after = await snapshot(workDir)
  const made = Object.entries(after).filter(([p, st]) => !before[p] || before[p].mtime !== st.mtime).map(([p]) => p)
  task.steps.push(error ? `🤝 ${engine === 'gpt' ? 'GPT' : 'Gemini'} 실패` : `🤝 ${engine === 'gpt' ? 'GPT' : 'Gemini'} 답 받음${made.length ? ` (파일 ${made.length}개)` : ''}`)
  task.helpers = [...new Set([...(task.helpers ?? []), engine])]
  pushTask(task)
  return sendJson(res, 200, { engine, answer: text, files: made, folder: workDir, error })
}

/** GPT(Codex)에게도 직원 도구(사장님께 묻기·맡기기·진행 상황·엑셀)를 연결해요. */
function codexMcpArgs(task, agent) {
  const leader = Array.isArray(agent.leads) && agent.leads.length > 0
  const env = {
    OCEAN_URL: `http://${HOST}:${PORT}`,
    OCEAN_KEY: INTERNAL_KEY,
    OCEAN_TASK: task.id,
    OCEAN_EXCEL: agent.excel ? '1' : '',
    OCEAN_SECRETARY: agent.secretary ? '1' : '',
    OCEAN_LEADS: leader ? agent.leads.map((id) => `${id}:${AGENTS[id].name}(${ROLE_LABEL[id] ?? ''})`).join(',') : '',
  }
  const toml = (v) => JSON.stringify(String(v))
  return [
    '-c', 'approval_policy="never"',
    '-c', `mcp_servers.ocean.command=${toml(process.execPath)}`,
    '-c', `mcp_servers.ocean.args=[${toml(join(ROOT, 'server', 'ocean-mcp.mjs'))}]`,
    '-c', 'mcp_servers.ocean.default_tools_approval_mode="approve"',
    '-c', `mcp_servers.ocean.env={${Object.entries(env).map(([k, v]) => `${k}=${toml(v)}`).join(',')}}`,
  ]
}

/** 일 하나를 시작해요. 직원에 따라 Claude 또는 GPT(Codex)로 일해요. */
async function runTask(task) {
  const agent = AGENTS[task.agentId]
  const desk = deskOf(task.agentId)
  await mkdir(desk, { recursive: true })
  const before = await snapshot(desk)
  // 사장님이 고른 작업 폴더가 있으면 거기서 일해요
  if (task.folder && !(await stat(task.folder).catch(() => null))?.isDirectory()) task.folder = null
  const beforeFolder = task.folder ? await snapshot(task.folder) : null

  task.status = 'running'
  task.startedAt = Date.now()
  task.activity = '부탁 읽는 중'
  task.approvals ??= []
  pushTask(task)
  saveTasksSoon(true)

  const job = { task, child: null, finished: false, before, ctx: 0 }
  // 이번 일에 쓸 모델 (검수는 항상 Sonnet, 이미지 담당은 항상 GPT)
  const model = task.kind === 'review' || task.kind === 'check' || task.kind === 'look' ? REVIEW_MODEL : modelOf(task.agentId)
  task.model = model
  let engine = agent.engine === 'codex' || model === 'gpt' ? 'codex' : 'claude'
  // Claude 한도가 차 있으면, 할 수 있는 직원은 GPT 로 대신 일해요.
  if (engine === 'claude' && (task.forceGpt || claudeLimited()) && canFallback(agent)) {
    engine = 'codex'
    task.fallback = true
    task.model = 'gpt'
  }
  delete task.forceGpt
  // 엔진(Claude ↔ GPT)이 바뀌면 새 대화로 시작하고, 요약·최근 대화를 넣어 줘요.
  if (state.lastEngine?.[task.agentId] && state.lastEngine[task.agentId] !== engine) {
    delete state.sessions[task.agentId]
    if (state.codexSessions) delete state.codexSessions[task.agentId]
    state.needsContext = { ...(state.needsContext ?? {}), [task.agentId]: true }
  }
  state.lastEngine = { ...(state.lastEngine ?? {}), [task.agentId]: engine }
  const context = state.needsContext?.[task.agentId] ? contextFor(task.agentId) : ''
  if (state.needsContext?.[task.agentId]) { state.needsContext[task.agentId] = false; task.withContext = !!context }
  saveState()
  running.set(task.agentId, job)

  const setActivity = (label) => {
    if (task.activity === label) return
    task.activity = label
    broadcast('activity', { id: task.id, agentId: task.agentId, activity: label })
  }
  let needGap = false
  const addText = (text) => {
    if (needGap && task.reply && !task.reply.endsWith('\n')) text = '\n\n' + text
    needGap = false
    task.reply += text
    broadcast('delta', { id: task.id, text })
    saveTasksSoon()
  }
  const addStep = (label) => {
    task.steps.push(label)
    task.activity = label
    pushTask(task)
  }

  const finish = async (error, extraFiles = async () => {}) => {
    if (job.finished) return
    job.finished = true
    running.delete(task.agentId)
    killHelpers(task.id)
    // 아직 답을 못 받은 허락 요청은 닫아요.
    for (const a of task.approvals) if (a.status === 'pending') decideApproval(a.id, 'expired')
    await extraFiles().catch(() => {})
    const after = await snapshot(desk)
    task.files = Object.entries(after)
      .filter(([p, s]) => !p.startsWith('refs/') && (!before[p] || before[p].mtime !== s.mtime))
      .map(([p, s]) => fileInfo(p, s.size))
    if (task.folder && beforeFolder) {
      const afterF = await snapshot(task.folder)
      task.files.push(...Object.entries(afterF)
        .filter(([p, s]) => !beforeFolder[p] || beforeFolder[p].mtime !== s.mtime)
        .slice(0, 50)
        .map(([p, s]) => ({ ...fileInfo(p, s.size), root: 'folder' })))
    }

    if (task.stopped) error = '사장님이 멈췄어요.'
    task.error = error
    task.status = 'review'
    task.activity = null
    task.finishedAt = Date.now()
    pushTask(task)
    saveTasksSoon(true)
    journal(task).catch(() => {})
    // 아직 답 안 한 질문 버튼은 닫아요
    for (const q of task.questions ?? []) if (q.status === 'pending') answerQuestion(q.id, null, true)

    // 대화가 너무 길어졌으면 요약하고 새 대화로 (다음 일은 요약이 끝난 뒤 시작)
    if (job.ctx > CONTEXT_LIMIT && !agent.modelLocked) rollover(task.agentId, `대화가 ${Math.round(job.ctx / 1000)}k 토큰으로 길어졌어요`)
    else if (job.ctx > CONTEXT_LIMIT) rollover(task.agentId, 'GPT 대화가 길어졌어요')

    startAll()
    if (task.stopped) {
      // 사장님이 멈춘 일은 보고 없이 완료로
      task.status = 'done'
      pushTask(task)
      saveTasksSoon(true)
      return
    }
    checkReviews(task)
    maybeReport(task)
  }

  const refs = (task.attachments ?? []).filter((p) => safeDeskPath(task.agentId, p))

  // ── GPT(Codex): 이미지 담당(꼬마) 또는 사장님이 GPT 를 고른 직원 ──
  if (engine === 'codex') {
    const imageStaff = agent.engine === 'codex'
    const leaderish = (Array.isArray(agent.leads) && agent.leads.length > 0) || task.kind === 'review' || task.kind === 'check' || task.kind === 'look'
    // 팀장·검수는 파일을 만들지 않으니 읽기만 (맡기기·묻기 도구는 쓸 수 있어요)
    const args = ['exec', '--json', '--skip-git-repo-check', '-s', leaderish ? 'read-only' : 'workspace-write', ...codexMcpArgs(task, agent)]
    const session = state.codexSessions?.[task.agentId]
    if (session) args.push('resume', session)
    // 참고 그림은 --image=경로, 부탁 문장은 '--' 뒤에 (그림 경로로 잘못 읽히지 않게)
    for (const r of refs) args.push(`--image=${join(desk, r)}`)
    // 사장님 원문 프롬프트가 있으면 그것을 그대로 GPT 에 넘겨요 (팀장 설명은 덧붙이지 않아요)
    if (imageStaff) {
      args.push('--', codexPrompt(agent, task.exactPrompt ?? task.imagePrompt ?? task.text, refs, task.draftFirst))
    } else {
      let ask = task.text
      if (task.draftFirst) ask += `\n\n${DRAFT_RULE(false).replace('ask_boss 로', '답 마지막에')}`
      if (task.exactPrompt) ask += `\n\n[사장님이 직접 쓴 프롬프트 — 한 글자도 바꾸지 말고 그대로 써]\n<<<\n${task.exactPrompt}\n>>>`
      if (task.folder) ask += `\n\n[작업 폴더] 결과 파일은 지금 폴더(${task.folder})에 저장해. 기존 파일은 사장님 것이니 지우거나 덮어쓰지 마.`
      args.push('--', codexGeneralPrompt(agent, ask, context, { fallback: task.fallback, leader: leaderish }))
    }
    const workDir = task.folder ?? desk
    const child = spawn(bin('codex'), args, { cwd: workDir, env: { ...process.env, PATH: childPath() }, stdio: ['ignore', 'pipe', 'pipe'] })
    job.child = child
    setActivity(task.fallback ? 'Claude 한도라 GPT로 일하는 중' : 'GPT가 생각하는 중')
    let buffer = ''
    let stderr = ''
    let threadId = session ?? null
    let failed = null
    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString('utf8')
      let nl
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl).trim()
        buffer = buffer.slice(nl + 1)
        if (!line.startsWith('{')) continue
        let m
        try { m = JSON.parse(line) } catch { continue }
        if (m.type === 'thread.started' && m.thread_id) {
          threadId = m.thread_id
          state.codexSessions = { ...(state.codexSessions ?? {}), [task.agentId]: threadId }
          saveState()
        } else if (m.type === 'turn.started') {
          needGap = true
        } else if (m.type === 'item.started' || m.type === 'item.completed') {
          const it = m.item ?? {}
          if (it.type === 'agent_message' && m.type === 'item.completed' && it.text) { addText(it.text); needGap = true }
          else if (it.type === 'mcp_tool_call' && m.type === 'item.started') addStep(describeTool(`mcp__${it.server}__${it.tool}`, it.arguments))
          else if (it.type === 'command_execution' && m.type === 'item.started') addStep(imageStaff ? '그림 파일 정리 중' : 'GPT가 명령 실행 중')
          else if (it.type === 'reasoning') setActivity('GPT가 생각하는 중')
          else if (/image/i.test(it.type ?? '') && m.type === 'item.started') addStep('GPT로 그림 그리는 중')
          else if (it.type === 'error') failed = it.message ?? 'GPT 오류'
        } else if (m.type === 'turn.completed') {
          job.ctx = Math.max(job.ctx, Number(m.usage?.input_tokens ?? 0))
        } else if (m.type === 'turn.failed') {
          failed = m.error?.message ?? 'GPT가 일을 끝내지 못했어요.'
        } else if (m.type === 'error') {
          failed = m.message ?? 'GPT 오류'
        }
      }
    })
    child.stderr.on('data', (c) => { stderr += c.toString('utf8') })
    // Codex 가 그림을 폴더로 옮기지 못했으면, Codex 그림 보관함에서 가져와요.
    const pullImages = async () => {
      if (!threadId) return
      const base = task.folder ? beforeFolder : before
      const now = await snapshot(workDir)
      const madeImage = Object.entries(now).some(([p, s]) => !p.startsWith('refs/') && IMAGE_EXT.has(extname(p).toLowerCase()) && (!base[p] || base[p].mtime !== s.mtime))
      if (madeImage) return
      const gen = join(homedir(), '.codex', 'generated_images', threadId)
      for (const name of await readdir(gen).catch(() => [])) {
        const s = await stat(join(gen, name)).catch(() => null)
        if (s && s.mtimeMs >= task.startedAt) await copyFile(join(gen, name), join(workDir, `gpt-${new Date(s.mtimeMs).toISOString().slice(0, 19).replace(/[T:]/g, '-')}${extname(name)}`))
      }
    }
    child.on('close', (code) => {
      let error = null
      if (failed) error = failed
      else if (code !== 0 && code !== null) {
        const tail = stderr.trim().split('\n').slice(-3).join('\n')
        error = /login|auth/i.test(tail) ? 'GPT(ChatGPT) 로그인이 필요해요. 터미널에서 codex login 을 실행해 주세요.' : tail || `GPT가 코드 ${code}로 끝났어요.`
      }
      finish(error, pullImages)
    })
    child.on('error', (err) => finish(err.code === 'ENOENT' ? 'codex 명령어를 찾을 수 없어요. (npm install -g @openai/codex)' : err.message))
    return
  }

  // ── Claude ──
  task.skills = await syncSkills(task.agentId).catch(() => [])
  const video = agent.connectors === 'video'
  const dataConn = agent.connectors === 'data'
  const withConnectors = video || dataConn
  const leader = Array.isArray(agent.leads) && agent.leads.length > 0
  // 팀장은 직접 만들지 않아요: 파일 쓰기·고치기 대신 '업무 맡기기'와 '팀 진행 상황'만.
  const secretary = !!agent.secretary
  // 검수는 결과 파일만 읽고 판단해요 (다시 만들기·렌더·웹 열기 없이)
  const reviewing = task.kind === 'review' || task.kind === 'check' || task.kind === 'look'
  const allowed = reviewing
    ? ['Read', 'Glob', 'Grep', 'TodoWrite', 'mcp__ocean__delegate', 'mcp__ocean__team_status', 'mcp__ocean__ask_boss', 'mcp__ocean__ask_gemini']
    : leader
    ? ['Read', 'Glob', 'Grep', 'WebSearch', 'WebFetch', 'TodoWrite', 'mcp__ocean__delegate', 'mcp__ocean__team_status', 'mcp__ocean__ask_boss', 'mcp__ocean__ask_gemini']
    : [...ALLOWED_TOOLS, 'mcp__ocean__ask_boss', 'mcp__ocean__ask_gpt', 'mcp__ocean__ask_gemini', ...(secretary ? ['mcp__ocean__office_status'] : []), ...(agent.excel ? ['mcp__ocean__save_excel'] : [])]
  // 남의 책상에는 쓸 수 없어요 (읽기만). 팀장은 아예 쓰지 않아요.
  const otherDesks = Object.keys(AGENTS).filter((id) => id !== task.agentId).map((id) => `Edit(/${deskOf(id)}/**)`)
  const blocked = reviewing ? [...BLOCKED_TOOLS, 'Write', 'Edit', 'NotebookEdit', 'WebFetch', 'WebSearch']
    : leader ? [...BLOCKED_TOOLS, 'Write', 'Edit', 'NotebookEdit'] : [...BLOCKED_TOOLS, ...otherDesks]
  const mcpConfig = {
    mcpServers: {
      ocean: {
        type: 'stdio',
        command: process.execPath,
        args: [join(ROOT, 'server', 'ocean-mcp.mjs')],
        env: {
          OCEAN_URL: `http://${HOST}:${PORT}`,
          OCEAN_KEY: INTERNAL_KEY,
          OCEAN_TASK: task.id,
          // 커넥터를 쓰는 직원은 claude.ai 커넥터가 연결될 때까지 잠깐 기다려요.
          OCEAN_DELAY_MS: withConnectors ? '4000' : '0',
          OCEAN_EXCEL: agent.excel ? '1' : '',
          OCEAN_SECRETARY: secretary ? '1' : '',
          // 협업 도구: 팀장·검수는 Gemini 의견만, 나머지는 GPT·Gemini 모두
          OCEAN_HELPERS: reviewing || leader ? 'gemini' : 'gpt,gemini',
          OCEAN_LEADS: leader ? agent.leads.map((id) => `${id}:${AGENTS[id].name}(${ROLE_LABEL[id] ?? ''})`).join(',') : '',
        },
      },
    },
  }
  let prompt = context ? `${context}\n\n[이번 부탁]\n${task.text}` : task.text
  if (task.folder) prompt += `\n\n[작업 폴더] 사장님이 고른 작업 폴더: ${task.folder}\n이번 일의 결과 파일은 이 폴더에 저장해 (너의 책상이 아니라). 폴더 안의 기존 파일은 사장님 것이니 함부로 지우거나 덮어쓰지 마.`
  if (task.draftFirst) prompt += `\n\n${DRAFT_RULE(leader)}`
  if (task.exactPrompt) prompt += `\n\n[사장님이 직접 쓴 프롬프트 — 한 글자도 바꾸지 말고 그대로 써]\n<<<\n${task.exactPrompt}\n>>>`
  if (refs.length) prompt += `\n\n(사장님이 참고 그림 ${refs.length}장을 첨부했어요: ${refs.join(', ')} — Read 도구로 볼 수 있어요.)`
  const args = [
    // 부탁은 stdin 으로 보내요 → 일하는 중에도 사장님 말을 더 보낼 수 있어요.
    '-p',
    '--input-format', 'stream-json',
    '--output-format', 'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--model', model,
    '--append-system-prompt', `${agent.prompt}\n${COMMON_PROMPT}`,
    // 직원 전용 설정: 플러그인은 끄고, 커넥터는 필요한 것만 (사장님 평소 설정은 그대로)
    '--settings', video ? animalConfig.files.video : dataConn ? animalConfig.files.data : animalConfig.files.basic,
    '--mcp-config', JSON.stringify(mcpConfig),
    '--allowedTools', allowed.join(','),
    '--disallowedTools', blocked.join(','),
    // 허락이 필요한 도구는 Ocean Company 화면의 [허락] 버튼으로 물어봐요.
    '--permission-prompt-tool', 'mcp__ocean__approve',
    // 모든 직원이 다른 직원 책상(결과 파일)을 읽을 수 있어요. (쓰기는 자기 책상에만)
    '--add-dir', WORKSPACE,
    // 작업 폴더 (검수·확인할 때는 그 부탁에 쓰인 폴더들을 모두 읽을 수 있게)
    ...[...new Set([task.folder, ...(reviewing ? [rootOf(task), ...allBelow(rootOf(task))].map((x) => x.folder) : [])].filter(Boolean))]
      .flatMap((d) => ['--add-dir', d]),
  ]
  if (state.sessions[task.agentId]) args.push('--resume', state.sessions[task.agentId])

  // ANTHROPIC_API_KEY 가 있으면 claude 가 그걸 먼저 쓰므로, 계정 로그인만 쓰도록 지워요.
  const env = { ...process.env }
  delete env.ANTHROPIC_API_KEY
  env.PATH = childPath()
  const child = spawn(bin('claude'), args, { cwd: desk, env, stdio: ['pipe', 'pipe', 'pipe'] })
  job.child = child
  if (video) setActivity('영상 커넥터 연결 중')
  if (dataConn) setActivity('구글 시트 연결 중')

  // 사장님 말 보내기 (처음 부탁 + 일하는 중에 끼어든 말)
  let stdinOpen = true
  let closeTimer = null
  const userLine = (text) => JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'text', text }] } }) + '\n'
  child.stdin.on('error', () => { stdinOpen = false })
  child.stdin.write(userLine(prompt))
  job.say = (text) => {
    if (!stdinOpen) return false
    clearTimeout(closeTimer)
    child.stdin.write(userLine(`[사장님이 일하는 도중에 말했어요]\n${text}`))
    return true
  }
  // 답(result)이 나온 뒤 잠깐 더 말이 없으면 입력을 닫아 일을 끝내요.
  const endSoon = () => {
    clearTimeout(closeTimer)
    closeTimer = setTimeout(() => { stdinOpen = false; child.stdin.end() }, 1500)
  }

  let buffer = ''
  let stderr = ''
  let result = null

  child.stdout.on('data', (chunk) => {
    buffer += chunk.toString('utf8')
    let nl
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).trim()
      buffer = buffer.slice(nl + 1)
      if (!line.startsWith('{')) continue // 경고 같은 일반 글은 건너뛰기
      let msg
      try { msg = JSON.parse(line) } catch { continue }

      if (msg.type !== 'result' && msg.type !== 'system' && closeTimer) clearTimeout(closeTimer) // 다시 일하기 시작했어요
      if (msg.type === 'system' && msg.subtype === 'init' && msg.session_id) {
        state.sessions[task.agentId] = msg.session_id
        task.connectors = (msg.mcp_servers ?? []).filter((s) => s.name !== 'ocean').map((s) => `${s.name.replace(/^claude\.ai /, '')}:${s.status}`)
        animalConfig.learn((msg.mcp_servers ?? []).map((s) => s.name)).catch(() => {})
        saveState()
      } else if (msg.type === 'rate_limit_event') {
        recordClaudeUsage(msg.rate_limit_info)
      } else if (msg.type === 'stream_event') {
        const ev = msg.event
        if (ev?.type === 'content_block_delta' && ev.delta?.type === 'text_delta') {
          setActivity('답 쓰는 중')
          addText(ev.delta.text)
        } else if (ev?.type === 'content_block_start' && ev.content_block?.type === 'thinking') {
          setActivity('생각하는 중')
        } else if (ev?.type === 'message_start') {
          needGap = true
          // 지금 대화(맥락) 크기 = 이번 호출에 들어간 토큰
          if (ev.message?.model) task.modelReal = ev.message.model
          const u = ev.message?.usage ?? {}
          job.ctx = Math.max(job.ctx, (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0))
        }
      } else if (msg.type === 'assistant') {
        for (const block of msg.message?.content ?? []) {
          if (block.type === 'tool_use') {
            addStep(describeTool(block.name, block.input))
            job.toolNames = { ...(job.toolNames ?? {}), [block.id]: { name: block.name, input: block.input } }
          }
        }
      } else if (msg.type === 'user') {
        // 달수가 새로 만든 구글 시트를 기억해요 → 그 시트에 쓰는 건 묻지 않고 허락
        for (const block of msg.message?.content ?? []) {
          if (block.type !== 'tool_result') continue
          const used = job.toolNames?.[block.tool_use_id]
          if (!used || !/Google_Drive__create_file$/.test(used.name)) continue
          const text = (Array.isArray(block.content) ? block.content.map((c) => c.text ?? '').join('') : String(block.content ?? ''))
          const id = /"id"\s*:\s*"([A-Za-z0-9_-]{20,})"/.exec(text)?.[1]
          if (!id) continue
          const title = used.input?.title ?? '시트'
          state.ownSheets = { ...(state.ownSheets ?? {}), [id]: { title, agentId: task.agentId, at: Date.now() } }
          saveState()
          const sheet = /spreadsheet|text\/csv/.test(text + JSON.stringify(used.input))
          task.links = [...(task.links ?? []), { title, url: sheet ? `https://docs.google.com/spreadsheets/d/${id}` : `https://drive.google.com/file/d/${id}` }]
          pushTask(task)
        }
      } else if (msg.type === 'result') {
        result = msg
        if (msg.session_id) {
          state.sessions[task.agentId] = msg.session_id
          saveState()
        }
        endSoon()
      }
    }
  })
  child.stderr.on('data', (c) => { stderr += c.toString('utf8') })
  child.on('close', (code) => {
    clearTimeout(closeTimer)
    stdinOpen = false
    let error = null
    if (result?.is_error) error = String(result.result ?? '일을 끝내지 못했어요.')
    else if (!result) error = stderr.trim().split('\n').slice(-3).join('\n') || `claude 가 코드 ${code}로 끝났어요.`
    if (error && LIMIT_RE.test(error) && !task.stopped) {
      markClaudeLimit(error)
      if (canFallback(agent) && !job.finished) {
        // 같은 일을 GPT 로 다시 시작해요 (결과·검수 흐름은 그대로)
        job.finished = true
        // 자리를 비우지 않아요 (그 사이 다른 일이 먼저 시작되지 않게). runTask 가 새 job 으로 바꿔요.
        running.set(task.agentId, { task, child: null, finished: false, ctx: 0 })
        task.steps.push('Claude 한도가 차서 GPT로 넘겨 계속해요')
        task.reply = ''
        task.forceGpt = true
        pushTask(task)
        runTask(task).catch((e) => console.error('GPT 대신 실행 실패', e))
        return
      }
      error = `Claude 한도가 찼어요 (${new Date(state.claudeLimit.until).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })} 이후 다시 가능). ${agent.name}는 영상 커넥터 때문에 Claude 로만 일할 수 있어요.`
    }
    if (!error && state.claudeLimit) { state.claudeLimit = null; saveState(); broadcast('claudeLimit', null) }
    finish(error)
  })
  child.on('error', (err) => finish(`claude 를 실행하지 못했어요: ${err.message}`))
}

function createTask(agentId, text, attachments = [], meta = {}) {
  const task = {
    id: newId(), agentId, text, attachments, from: meta.from ?? null, parentId: meta.parentId ?? null,
    kind: meta.kind ?? 'normal', branchOf: meta.branchOf ?? null, deps: meta.deps ?? [], round: meta.round ?? 0,
    exactPrompt: meta.exactPrompt ?? null,
    folder: meta.folder !== undefined ? meta.folder : state.folders?.[agentId] ?? null,
    draftFirst: !!meta.draftFirst,
    simple: !!meta.simple,
    interjections: [],
    questions: [],
    imagePrompt: meta.imagePrompt ?? null,
    status: 'queued', createdAt: Date.now(), startedAt: null, finishedAt: null,
    reply: '', steps: [], files: [], error: null, activity: null, approvals: [],
  }
  task.rootId = meta.rootId ?? task.id
  tasks.push(task)
  archiveOld().catch(() => {}) // 오래된 완료 일은 지우지 않고 보관함으로
  pushTask(task)
  saveTasksSoon(true)
  startNext(agentId)
  return task
}

// ───────── 허락 (크레딧이 드는 도구) ─────────
/** approvalId → { task, approval, res } 사장님 답을 기다리는 중 */
const waiting = new Map()

function summarizeInput(input) {
  const s = JSON.stringify(input ?? {})
  return s.length > 400 ? s.slice(0, 400) + '…' : s
}

function decideApproval(id, decision) {
  const w = waiting.get(id)
  if (!w) return false
  waiting.delete(id)
  clearTimeout(w.timer)
  w.approval.status = decision === 'allow' ? 'allowed' : decision === 'expired' ? 'expired' : 'denied'
  w.approval.decidedAt = Date.now()
  if (w.task.status === 'running') w.task.activity = decision === 'allow' ? '허락받고 진행 중' : '다른 방법 찾는 중'
  pushTask(w.task)
  saveTasksSoon(true)
  sendJson(w.res, 200, { decision: decision === 'allow' ? 'allow' : 'deny' })
  return true
}

async function requestApproval(req, res) {
  const { taskId, toolName, input } = await readBody(req)
  const task = tasks.find((t) => t.id === taskId && t.status === 'running')
  if (!task) return sendJson(res, 200, { decision: 'deny', message: '이 일은 이미 끝났어요.' })
  const agent = AGENTS[task.agentId]
  // 커넥터의 읽기 전용 도구(잔액·목록 보기)는 묻지 않고 허락해요.
  if (agent.connectors && /^mcp__claude_ai_/.test(toolName) && (isReadOnlyTool(toolName) || /__(read_file_content|download_file_content|get_values|get_spreadsheet)$/.test(toolName))) {
    return sendJson(res, 200, { decision: 'allow' })
  }
  // 달수: 새 시트·파일 만들기, 그리고 자기가 만든 시트에 쓰기는 묻지 않고 허락해요.
  if (agent.connectors === 'data') {
    if (/Google_Drive__create_file$/.test(toolName)) {
      if (!formatDecided(task)) return sendJson(res, 200, { decision: 'deny', message: FORMAT_ASK })
      return sendJson(res, 200, { decision: 'allow' })
    }
    const sid = input?.spreadsheetId
    if (/Google_Sheets__(update_values|append_values|update_formulas|insert_dimension|update_spreadsheet|batch_clear_values)$/.test(toolName) && sid && state.ownSheets?.[sid]) {
      return sendJson(res, 200, { decision: 'allow' })
    }
  }
  const approval = {
    id: newId(),
    toolName,
    label: toolName.replace(/^mcp__claude_ai_/, '').replace(/__/, ' · ').replace(/_/g, ' '),
    input: summarizeInput(input),
    status: 'pending',
    createdAt: Date.now(),
  }
  task.approvals.push(approval)
  task.activity = '사장님 허락 기다리는 중'
  pushTask(task)
  saveTasksSoon(true)
  macNotify(`🙋 ${agent.name}`, '크레딧이 드는 작업이에요. 허락 버튼을 눌러 주세요.')
  phoneNotify(`Ocean Company · ${agent.name}`, '허락이 필요한 작업이 있어요. PC에서 확인해 주세요.')
  // 30분 안에 답이 없으면 거절로 해요.
  const timer = setTimeout(() => decideApproval(approval.id, 'expired'), 30 * 60 * 1000)
  waiting.set(approval.id, { task, approval, res, timer })
  req.on('close', () => { if (waiting.has(approval.id) && res.writableEnded === false && req.destroyed) decideApproval(approval.id, 'expired') })
}

// ───────── 팀장: 업무 맡기기 ─────────
const STATUS_KO = { queued: '맡긴 일(순서 기다림)', running: '진행 중', review: '확인 대기(끝남)', done: '완료' }

async function delegate(req, res) {
  const { taskId, member, task: text, with_references, after, exact_prompt, image_prompt, simple } = await readBody(req)
  const parent = tasks.find((t) => t.id === taskId && t.status === 'running')
  if (!parent) return sendJson(res, 200, { error: '이 일은 이미 끝났어요.' })
  const lead = AGENTS[parent.agentId]
  if (!lead.leads?.includes(member)) return sendJson(res, 200, { error: `${member} 는 맡길 수 있는 팀원이 아니에요. 가능: ${lead.leads?.join(', ')}` })
  if (typeof text !== 'string' || !text.trim()) return sendJson(res, 200, { error: '맡길 일 내용이 비었어요.' })
  if (tasks.filter((t) => t.parentId === parent.id).length >= 10) return sendJson(res, 200, { error: '한 번에 맡길 수 있는 일은 10개까지예요.' })
  const rootId = parent.rootId ?? parent.id
  if (tasks.filter((t) => t.rootId === rootId).length >= 40) return sendJson(res, 200, { error: '이 부탁 하나로 만든 일이 너무 많아요 (40개). 지금까지 결과로 정리해 주세요.' })
  // 사장님이 직접 쓴 프롬프트: 원문과 글자 하나까지 같은지 확인해요.
  let exactPrompt = null
  if (typeof exact_prompt === 'string' && exact_prompt.trim()) {
    const bossText = tasks.find((t) => t.id === rootId)?.text ?? ''
    const norm = (x) => x.replace(/\s+/g, ' ').trim()
    if (!norm(bossText).includes(norm(exact_prompt))) {
      return sendJson(res, 200, { error: 'exact_prompt 가 사장님 원문과 글자가 달라요. 사장님 글에서 그대로 복사해 다시 맡겨 주세요.' })
    }
    exactPrompt = exact_prompt.trim()
  } else {
    // 위 팀장이 이미 사장님 원문을 받아 왔으면 그대로 이어받아요.
    exactPrompt = parent.exactPrompt ?? null
  }
  const imagePrompt = typeof image_prompt === 'string' && image_prompt.trim() ? image_prompt.trim() : null
  // GPT 이미지 담당에게는 '프롬프트 문장만' 따로 넘겨요 (팀장 설명이 프롬프트에 섞이지 않게).
  if (AGENTS[member]?.engine === 'codex' && !exactPrompt && !imagePrompt) {
    return sendJson(res, 200, { error: '꼬마에게 맡길 때는 exact_prompt(사장님이 쓴 프롬프트 그대로) 또는 image_prompt(네가 쓴 이미지 프롬프트 문장만) 중 하나를 꼭 넣어 주세요.' })
  }
  const deps = (Array.isArray(after) ? after : []).filter((id) => tasks.some((t) => t.id === id && t.rootId === rootId))
  // 사장님이 붙인 참고 그림을 팀원 책상으로 복사
  const refs = []
  if (with_references) {
    for (const p of parent.attachments ?? []) {
      const src = safeDeskPath(parent.agentId, p)
      if (!src) continue
      const rel = `refs/${Date.now()}-${p.split('/').pop()}`
      await mkdir(join(deskOf(member), 'refs'), { recursive: true })
      await copyFile(src, join(deskOf(member), rel)).then(() => refs.push(rel)).catch(() => {})
    }
  }
  const t = createTask(member, `${text.trim().slice(0, 8000)}`, refs, { from: parent.agentId, parentId: parent.id, rootId, deps, exactPrompt, imagePrompt, draftFirst: parent.draftFirst, simple: !!simple, folder: parent.folder ?? undefined })
  return sendJson(res, 200, {
    ok: true, member: AGENTS[member].name, taskId: t.id,
    status: t.status === 'queued' && !depsMet(t) ? `앞 순서(${deps.length}개)가 끝나면 시작` : STATUS_KO[t.status],
    references: refs.length,
  })
}

function teamStatus(req, res, body) {
  const parent = tasks.find((t) => t.id === body.taskId)
  if (!parent) return sendJson(res, 200, { error: '없는 일이에요.' })
  const me = parent.agentId
  const lead = AGENTS[me]
  const since = Date.now() - 3 * 24 * 3600 * 1000
  // 내가 맡긴 일 + 내 팀원 중 팀장이 다시 나눠 맡긴 일
  const mine = tasks.filter((t) => t.createdAt >= since && t.from && (t.from === me || (lead.leads?.includes(t.from) && AGENTS[t.from]?.leads)))
  const list = mine.slice(-30).map((t) => ({
    taskId: t.id,
    member: AGENTS[t.agentId].name,
    kind: t.kind === 'review' ? '검수' : t.kind === 'look' ? '미감 확인' : undefined,
    after: t.deps?.length ? t.deps : undefined,
    assignedBy: AGENTS[t.from]?.name,
    task: t.text.slice(0, 120),
    status: STATUS_KO[t.status],
    doing: t.status === 'running' ? t.activity : undefined,
    waitingForBoss: (t.approvals ?? []).some((a) => a.status === 'pending') || undefined,
    result: t.reply ? t.reply.replace(/\s+/g, ' ').slice(-400) : undefined,
    files: t.files?.length ? t.files.map((f) => `${t.agentId}/${f.path}`) : undefined,
    error: t.error ?? undefined,
  }))
  return sendJson(res, 200, list.length ? { tasks: list } : { tasks: [], note: '최근 3일 동안 맡긴 일이 없어요.' })
}

// ───────── 직원별 스킬 ─────────
/** skills/<직원>/ 의 스킬을 그 직원 책상의 .claude/skills/ 로 복사해요 (그 직원에게만 들어가요) */
async function syncSkills(agentId) {
  const src = join(ROOT, 'skills', agentId)
  const dst = join(deskOf(agentId), '.claude', 'skills')
  await rm(dst, { recursive: true, force: true })
  const names = (await readdir(src).catch(() => [])).filter((n) => !n.startsWith('.') && !/\.md$/i.test(n))
  if (!names.length) return []
  await mkdir(dst, { recursive: true })
  for (const n of names) await cp(join(src, n), join(dst, n), { recursive: true })
  return names
}

// ───────── 검수: 팀원 결과가 다 오면 팀장에게 자동으로 ─────────
const MAX_REVIEWS = 2
const kids = (t) => tasks.filter((x) => x.parentId === t.id || x.branchOf === t.id)
const upOf = (t) => tasks.find((x) => x.id === (t.branchOf ?? t.parentId))
/** 이 일과 그 아래 맡긴 일이 모두 끝났는지 */
function complete(t, depth = 0) {
  return isDone(t) && (depth > 30 || kids(t).every((k) => complete(k, depth + 1)))
}
function allBelow(t, depth = 0) {
  if (depth > 30) return []
  return kids(t).flatMap((k) => [k, ...allBelow(k, depth + 1)])
}
const reviewsOf = (L) => tasks.filter((x) => x.kind === 'review' && x.branchOf === L.id)
const isLeader = (t) => !!AGENTS[t.agentId]?.leads?.length

// ───────── 미감 확인: 제작물은 가람이 먼저 보고 범팀장에게 ─────────
const VISUAL_RE = /\.(png|jpe?g|webp|gif|svg|avif|mp4|mov|webm|gifv|html?|pdf|pptx?|key|psd|ai)$/i
const hasVisual = (t) => (t.files ?? []).some((f) => VISUAL_RE.test(f))
const MAX_LOOKS = 2
const AESTHETIC = [
  '미감 확인 기준 (제작 팀장 눈으로):',
  '- 첫눈에 보기 좋은지, 사장님 브랜드·부탁의 톤과 맞는지',
  '- 레이아웃·여백·정렬, 글자 크기 위계, 읽기 쉬운지',
  '- 색·폰트·그림체가 한 세트 안에서 통일됐는지',
  '- 그림 품질: 깨짐·잘림·늘어짐, 이상한 손·글자, 오타',
  '- 그림 파일은 Read 로 직접 열어 눈으로 봐 (영상은 파일 정보·설명으로 판단)',
  '- 사장님이 직접 쓴 프롬프트·문구는 미감 때문이라도 바꾸라고 하지 마.',
].join('\n')

/** 범팀장이 직접 맡긴 일 중, 가람이 아직 안 본 제작물 */
function lookItems(L, below) {
  const looks = tasks.filter((x) => x.kind === 'look' && x.branchOf === L.id)
  if (looks.length >= MAX_LOOKS) return []
  const lastAt = Math.max(0, ...looks.map((x) => x.createdAt))
  const prodTeam = new Set([PROD, ...(AGENTS[PROD].leads ?? [])])
  return below.filter((d) => (d.kind ?? 'normal') === 'normal' && !prodTeam.has(d.agentId) && hasVisual(d) && (d.finishedAt ?? 0) > lastAt)
}

function createLook(L, items) {
  const lines = items.map((c, i) => [
    `${i + 1}) ${AGENTS[c.agentId].name}(${ROLE_LABEL[c.agentId] ?? ''}) — 맡은 일: ${c.text.replace(/\s+/g, ' ').slice(0, 200)}`,
    `   파일: ${c.files.filter((f) => VISUAL_RE.test(f)).map((f) => fileAbs(c, f)).join(', ')}`,
  ].join('\n'))
  const text = [
    `🎨 미감 확인 요청 — 범팀장이 맡긴 일에서 제작물이 나왔어요. 범팀장이 검수하기 전에 가람이 먼저 봐 줘.`,
    `처음 부탁: ${(rootOf(L).text || '').replace(/\s+/g, ' ').slice(0, 400)}`,
    '',
    ...lines,
    '',
    AESTHETIC,
    '',
    '결과 파일만 Read 로 보고 판단해. 다시 만들거나 렌더하지 말고 창도 열지 마.',
    '이 팀원은 가람 팀이 아니라서 직접 다시 맡길 수 없어요. 고칠 점은 "무엇을 어떻게"로 구체적으로 적어 줘 — 범팀장이 보고 다시 맡겨요.',
    '괜찮으면 첫 줄에 "미감 통과", 고칠 게 있으면 "미감 수정 필요"라고 쓰고 이유를 짧게 정리해. 이 답이 범팀장에게 넘어가요.',
  ].join('\n')
  return createTask(PROD, text, [], { kind: 'look', branchOf: L.id, rootId: L.rootId ?? L.id })
}

/** 끝난 일에서부터 위로 올라가며, 결과가 모두 모인 팀장에게 검수를 맡겨요 (가람 → 범팀장 순서로 올라가요)
 *  끝난 일이 팀장 자신의 일이어도 확인해요 (팀원이 먼저 끝나고 팀장이 나중에 끝나는 경우) */
function checkReviews(task) {
  let up = task
  for (let guard = 0; guard < 20; guard++) {
    if (!up) return
    if (up.kind === 'review' || up.kind === 'look' || !isLeader(up)) { up = upOf(up); continue }
    if (!complete(up)) return // 아직 일하는 팀원이 있어요
    const reviews = reviewsOf(up)
    const below = allBelow(up)
    if (!below.length) { up = upOf(up); continue } // 맡긴 일이 없었어요
    if (!reviews.length && isSimple(up)) { // 간단한 일은 검수 건너뛰기
      if (!up.reviewSkipped) { up.reviewSkipped = true; pushTask(up); saveTasksSoon(true) }
      up = upOf(up)
      continue
    }
    const lastAt = Math.max(0, ...reviews.map((r) => r.createdAt))
    const fresh = below.filter((d) => !(d.kind === 'review' && d.branchOf === up.id) && (d.finishedAt ?? 0) > lastAt)
    if (fresh.length && reviews.length < MAX_REVIEWS) {
      // 범팀장 검수 전에, 가람 팀 밖에서 만든 제작물(카드뉴스 그림 등)은 가람이 먼저 미감을 봐요
      const look = up.agentId === HEAD ? lookItems(up, below) : []
      if (look.length) { createLook(up, look); return }
      createReview(up, reviews.length + 1)
      return
    }
    up = upOf(up) // 검수까지 끝났으면 한 단계 위 팀장에게
  }
}

// ───────── 보고: 결과는 (가람 →) 범팀장이 확인해서 사장님께 보고해요 ─────────
const HEAD = 'orca' // 총괄 팀장: 사장님께 보고해요
const PROD = 'manta' // 제작 팀장: 제작 팀원 결과를 먼저 확인해요
const rootOf = (t) => tasks.find((x) => x.id === (t.rootId ?? t.id)) ?? t
const checksOf = (root) => tasks.filter((x) => x.kind === 'check' && x.branchOf === root.id).sort((a, b) => a.createdAt - b.createdAt)
const SKIP_REPORT = new Set(['summary', 'legacy'])

/** 이 부탁의 결과를 누가 차례로 확인해야 하는지 */
function checkersFor(root) {
  if (root.agentId === HEAD) return []
  if (root.agentId === PROD) return [HEAD]
  if (AGENTS[PROD].leads?.includes(root.agentId)) return [PROD, HEAD]
  // 다른 팀원이 만든 것이라도 그림·영상·페이지 같은 제작물이면 가람이 먼저 미감을 봐요
  if ([root, ...allBelow(root)].some((x) => x.kind !== 'check' && hasVisual(x))) return [PROD, HEAD]
  return [HEAD]
}

/** 부탁 하나(root)와 그 아래 일이 모두 끝나면: 다음 확인자에게 넘기거나, 보고로 올려요 */
function maybeReport(task) {
  const root = rootOf(task)
  if (!root || SKIP_REPORT.has(root.kind) || root.reported || root.from) return
  if (!complete(root)) return
  if ((root.questions ?? []).some((q) => q.status === 'pending')) return
  const checks = checksOf(root)
  const need = checkersFor(root)
  const nextChecker = need[checks.length]
  if (nextChecker) {
    createCheck(root, nextChecker, checks)
    return
  }
  // 모든 확인이 끝났어요 → 마지막 확인(또는 범팀장이 직접 한 일)이 사장님께 가는 보고예요
  const chain = [root, ...allBelow(root)]
  let report = checks.at(-1)
  if (report) {
    const lastFix = reviewsOf(report).at(-1) // 확인하다 다시 맡겨서 검수까지 했으면 그 검수가 보고
    if (lastFix) report = lastFix
  } else {
    // 범팀장이 직접 받은 부탁: 최종 검수가 있으면 그게, 없으면 범팀장의 답이 보고
    report = [...chain].filter((x) => x.agentId === HEAD && x.status === 'review').sort((a, b) => (a.finishedAt ?? 0) - (b.finishedAt ?? 0)).at(-1) ?? root
  }
  for (const x of chain) {
    if (x === report) continue
    if (x.status === 'review') { x.status = 'done'; pushTask(x) }
  }
  report.isReport = true
  report.reportFor = root.id
  root.reported = true
  root.stage = '범팀장 보고 끝남'
  pushTask(report)
  pushTask(root)
  saveTasksSoon(true)
  const preview = (report.reply || report.text).replace(/\s+/g, ' ').slice(0, 120)
  macNotify('📣 범팀장 보고', preview)
  phoneNotify('Ocean Company · 범팀장 보고', '사장님께 보고가 왔어요. 확인해 주세요.')
}

/** 확인 요청 만들기 (가람 또는 범팀장) */
function createCheck(root, checker, prevChecks) {
  const chainFiles = [root, ...allBelow(root)]
    .filter((x) => x.kind !== 'check' && x.kind !== 'look')
    .flatMap((x) => x.files.map((f) => fileAbs(x, f)))
  const prev = prevChecks.at(-1)
  const prevText = prev ? (reviewsOf(prev).at(-1)?.reply || prev.reply) : ''
  const who = `${AGENTS[root.agentId].name}(${ROLE_LABEL[root.agentId] ?? ''})`
  const head = checker === HEAD
  const text = [
    head ? '📨 사장님께 보고할 결과가 왔어요 — 확인하고 사장님께 보고해 줘.' : '📨 팀원이 사장님께 보고할 결과예요 — 먼저 확인하고 허락해 줘.',
    `누가: ${who}`,
    `사장님 부탁: ${root.text.replace(/\s+/g, ' ').slice(0, 400)}`,
    `${AGENTS[root.agentId].name}의 답: ${(root.reply || '(답 없음)').replace(/\s+/g, ' ').slice(-1500)}`,
    root.error ? `⚠️ 문제: ${root.error.slice(0, 200)}` : '',
    chainFiles.length ? `파일: ${[...new Set(chainFiles)].join(', ')}` : '파일: 없음',
    ...[root, ...allBelow(root)].flatMap((x) => (x.questions ?? []).filter((q) => q.status !== 'pending').flatMap((q) =>
      q.items.map((it, i) => `사장님 선택(버튼): ${it.question} → ${q.status === 'answered' ? q.answers?.[i] ?? '답 없음' : '답 없음(알아서 정함)'}`))),
    prev ? `\n[${AGENTS[prev.agentId].name}의 확인 결과]\n${(prevText || '').replace(/\s+/g, ' ').slice(-1200)}` : '',
    '',
    '확인 방법: 결과 파일만 Read 로 읽고 판단해. 다시 만들거나 렌더하지 말고 창도 열지 마.',
    !head ? AESTHETIC : '',
    head && prev?.agentId === PROD ? '가람(제작 팀장)이 먼저 미감을 확인했어요. 가람 의견을 참고해서 최종 확인해 줘.' : '',
    '사장님이 골라야 하는 게 있으면 ask_boss 로 바로 물어봐 (사장님 확인 대기에 걸려요).',
    head
      ? '고칠 게 있으면 delegate 로 다시 맡겨. 괜찮으면 사장님께 드릴 보고를 써: 한 줄 결론 / 완성된 것(파일 위치) / 남은 것·사장님이 정할 것. 이 답이 사장님 보고 칸에 올라가.'
      : AGENTS[PROD].leads?.includes(root.agentId) || root.agentId === PROD
      ? '고칠 게 있으면 delegate 로 팀원에게 다시 맡겨. 괜찮으면 "보고 허락"이라고 쓰고 핵심을 짧게 정리해. 그 답이 범팀장에게 넘어가.'
      : '이 팀원은 가람 팀이 아니라 직접 다시 맡길 수 없어요. 괜찮으면 "미감 통과", 고칠 게 있으면 "미감 수정 필요"와 무엇을 어떻게 고칠지 적어 줘. 그 답이 범팀장에게 넘어가.',
  ].filter(Boolean).join('\n')
  const t = createTask(checker, text, [], { kind: 'check', branchOf: root.id, rootId: root.id })
  root.stage = `${AGENTS[checker].name} 확인 중`
  pushTask(root)
  return t
}

/** 간단한 일: 팀장이 simple 로 맡겼거나, 팀원 한 명이 파일 없이 짧게 문제없이 끝낸 일 */
function isSimple(L) {
  const direct = tasks.filter((k) => k.parentId === L.id)
  if (direct.length && direct.every((k) => k.simple)) return true
  if (direct.length !== 1) return false
  const c = direct[0]
  return !c.error && !isLeader(c) && !(c.files?.length) && (c.reply ?? '').length < 1500 && (c.finishedAt ?? 0) - (c.startedAt ?? 0) < 90_000
}

/** 팀장이 맡긴 일들의 결과 요약 */
function workSummary(L) {
  const direct = [L, ...reviewsOf(L)].flatMap((x) => tasks.filter((k) => k.parentId === x.id))
  const lines = []
  direct.forEach((c, i) => {
    const who = `${AGENTS[c.agentId].name}(${ROLE_LABEL[c.agentId] ?? ''})`
    let answer = c.reply
    let files = c.files.map((f) => fileAbs(c, f))
    if (isLeader(c)) {
      // 하위 팀장(가람)이면 가람의 검수 결과와 팀 전체 파일을 넘겨요 (토스)
      const last = reviewsOf(c).at(-1)
      if (last?.reply) answer = `[${AGENTS[c.agentId].name}의 검수 결과]\n${last.reply}`
      files = allBelow(c).flatMap((d) => d.files.map((f) => fileAbs(d, f)))
    }
    lines.push(
      `${i + 1}) ${who} — 맡긴 일: ${c.text.replace(/\s+/g, ' ').slice(0, 200)}`,
      `   결과: ${(answer || '(답 없음)').replace(/\s+/g, ' ').slice(-1500)}`,
      c.error ? `   ⚠️ 문제: ${c.error.slice(0, 200)}` : '',
      files.length ? `   파일: ${[...new Set(files)].join(', ')}` : '   파일: 없음',
    )
  })
  for (const lk of tasks.filter((x) => x.kind === 'look' && x.branchOf === L.id && x.reply)) {
    lines.push(`🎨 ${AGENTS[lk.agentId].name}(제작 팀장)의 미감 확인: ${lk.reply.replace(/\s+/g, ' ').slice(-1200)}`)
  }
  return lines.filter(Boolean).join('\n')
}

function createReview(L, round) {
  const name = AGENTS[L.agentId].name
  const upLead = upOf(L)
  const original = L.kind === 'review' ? upOf(L)?.text ?? L.text : L.text
  const next = upLead && isLeader(upLead)
    ? `검수를 통과하면 정리 답을 써 줘. 그 답이 ${AGENTS[upLead.agentId].name}에게 자동으로 넘어가요.`
    : '검수를 통과하면 사장님께 드릴 최종 정리를 써 줘: 완성된 것(파일 위치) / 잘된 점 / 사장님이 정해 주셔야 할 것.'
  const text = [
    `📥 검수 요청 (${round}/${MAX_REVIEWS}번째) — 맡긴 일의 결과가 모두 도착했어요.`,
    `처음 부탁: ${original.replace(/\s+/g, ' ').slice(0, 400)}`,
    '',
    workSummary(L),
    '',
    '검수 방법: 위 결과 파일만 Read 로 읽고 판단해. 다시 만들거나 렌더하지 말고, 브라우저나 창도 열지 마. 부탁에 맞는지·품질·톤 통일·빠진 것만 확인해.',
    L.agentId === PROD ? AESTHETIC : '',
    L.agentId === HEAD ? '제작물은 가람(제작 팀장)이 먼저 미감을 확인했어요. 가람이 "수정 필요"라고 한 게 있으면 반영해서 다시 맡길지 정해 줘.' : '',
    round < MAX_REVIEWS
      ? '고칠 점이 있으면 무엇을 어떻게 고칠지 구체적으로 delegate 로 다시 맡겨 (다시 맡긴 결과가 오면 마지막 검수를 한 번 더 해요).'
      : '이번이 마지막 검수예요. 다시 맡기지 말고, 아쉬운 점은 정리에 적어 줘.',
    next,
  ].filter(Boolean).join('\n')
  const t = createTask(L.agentId, text, [], { kind: 'review', branchOf: L.id, rootId: L.rootId ?? L.id, round })
  return t
}

function officeStatus(req, res, body) {
  const days = Math.min(Math.max(Number(body.days) || 2, 1), 14)
  const since = Date.now() - days * 24 * 3600 * 1000
  const list = tasks.filter((t) => t.createdAt >= since).slice(-60).map((t) => ({
    who: `${AGENTS[t.agentId].name}(${ROLE_LABEL[t.agentId] ?? ''})`,
    assignedBy: t.kind === 'review' ? '자동 검수' : t.kind === 'look' ? '자동 미감 확인' : t.from ? AGENTS[t.from]?.name : '사장님',
    when: new Date(t.createdAt).toLocaleString('ko-KR', { hour12: false }),
    status: STATUS_KO[t.status],
    task: t.text.replace(/\s+/g, ' ').slice(0, 140),
    doing: t.status === 'running' ? t.activity : undefined,
    waitingForBoss: (t.approvals ?? []).some((a) => a.status === 'pending') || undefined,
    result: t.reply ? t.reply.replace(/\s+/g, ' ').slice(-300) : undefined,
    files: t.files?.length ? t.files.map((f) => join(deskOf(t.agentId), f.path)) : undefined,
    error: t.error ?? undefined,
  }))
  return sendJson(res, 200, { days, count: list.length, tasks: list })
}

// ───────── 질문 버튼 (ask_boss) ─────────
/** questionId → { task, q, res, timer } 사장님 답을 기다리는 중 */
const asking = new Map()

function answerQuestion(id, answers, expired = false) {
  const w = asking.get(id)
  if (!w) return false
  asking.delete(id)
  clearTimeout(w.timer)
  w.q.status = expired ? 'expired' : 'answered'
  w.q.answers = expired ? null : answers
  w.q.answeredAt = Date.now()
  if (w.task.status === 'running') w.task.activity = expired ? '알아서 정하고 진행 중' : '답 받고 진행 중'
  pushTask(w.task)
  saveTasksSoon(true)
  const text = expired
    ? '사장님이 30분 동안 답하지 않았어요. 사소한 건 알아서 정하고 진행한 뒤, 마지막에 알려 줘.'
    : '사장님 답:\n' + w.q.items.map((it, i) => `${i + 1}) ${it.question} → ${answers[i] ?? '(답 없음)'}`).join('\n')
  sendJson(w.res, 200, { text })
  return true
}

async function askBoss(req, res) {
  const { taskId, questions } = await readBody(req)
  const task = tasks.find((t) => t.id === taskId && t.status === 'running')
  if (!task) return sendJson(res, 200, { text: '이 일은 이미 끝났어요.' })
  const items = (Array.isArray(questions) ? questions : []).slice(0, 5).map((q) => ({
    question: String(q?.question ?? '').slice(0, 200),
    options: (Array.isArray(q?.options) ? q.options : []).map((o) => String(o).slice(0, 80)).filter(Boolean).slice(0, 6),
    allowOther: q?.allow_other !== false,
  })).filter((q) => q.question && q.options.length)
  if (!items.length) return sendJson(res, 200, { text: '질문 형식이 맞지 않아요. questions: [{question, options:[...]}] 로 다시 보내 줘.' })
  const q = { id: newId(), items, status: 'pending', createdAt: Date.now(), files: [] }
  // 지금까지 만든 파일(시안 등)을 질문과 같이 보여 줘요 → 보고 고를 수 있어요.
  const job = running.get(task.agentId)
  if (job?.task === task && job.before) {
    const now = await snapshot(deskOf(task.agentId))
    q.files = Object.entries(now)
      .filter(([p, st]) => !p.startsWith('refs/') && (!job.before[p] || job.before[p].mtime !== st.mtime))
      .map(([p, st]) => fileInfo(p, st.size))
      .slice(0, 8)
  }
  task.questions ??= []
  task.questions.push(q)
  task.activity = '사장님 답 기다리는 중'
  pushTask(task)
  saveTasksSoon(true)
  const agent = AGENTS[task.agentId]
  macNotify(`❓ ${agent.name}`, items[0].question)
  phoneNotify(`Ocean Company · ${agent.name}`, '고를 게 있어요. 확인해 주세요.')
  const timer = setTimeout(() => answerQuestion(q.id, null, true), 30 * 60 * 1000)
  asking.set(q.id, { task, q, res, timer })
}

// ───────── 대화 기록: 지워지지 않게 ─────────
const HISTORY_DIR = join(DATA_DIR, 'history')
const BACKUP_DIR = join(DATA_DIR, 'backups')
const dayKey = (ms = Date.now()) => new Date(ms).toLocaleDateString('sv-SE') // 2026-12-01

/** 끝난 일을 날짜별 기록 파일에 한 줄씩 덧붙여요 (지우지 않는 일기장) */
async function journal(task) {
  await mkdir(HISTORY_DIR, { recursive: true })
  await writeFile(join(HISTORY_DIR, `${dayKey(task.createdAt)}.jsonl`), JSON.stringify(task) + '\n', { flag: 'a' })
}

/** 하루에 한 번 tasks.json · state.json 을 백업해요 (30일치) */
async function backupDaily() {
  const dir = join(BACKUP_DIR, dayKey())
  if (await stat(dir).catch(() => null)) return
  await mkdir(dir, { recursive: true })
  for (const f of [TASKS_FILE, STATE_FILE]) await copyFile(f, join(dir, f.split('/').pop())).catch(() => {})
  const days = (await readdir(BACKUP_DIR).catch(() => [])).sort()
  for (const old of days.slice(0, Math.max(0, days.length - 30))) await rm(join(BACKUP_DIR, old), { recursive: true, force: true })
}

/** 메모리에 너무 많으면 오래된 '완료' 일만 보관함으로 옮겨요 (지우지 않아요) */
async function archiveOld() {
  if (tasks.length <= MAX_TASKS) return
  const extra = tasks.length - MAX_TASKS
  const old = tasks.filter((t) => t.status === 'done').slice(0, extra)
  if (!old.length) return
  await mkdir(HISTORY_DIR, { recursive: true })
  await writeFile(join(HISTORY_DIR, 'archive.jsonl'), old.map((t) => JSON.stringify(t)).join('\n') + '\n', { flag: 'a' })
  const ids = new Set(old.map((t) => t.id))
  tasks = tasks.filter((t) => !ids.has(t.id))
}

/** 보관함에서 한 직원의 옛 대화 읽기 */
async function archivedFor(agentId) {
  const text = await readFile(join(HISTORY_DIR, 'archive.jsonl'), 'utf8').catch(() => '')
  return text.split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l) } catch { return null } })
    .filter((t) => t && t.agentId === agentId)
}

/** 첫 버전(브라우저에 저장하던 채팅)을 서버 기록으로 옮겨요 */
async function importLegacy(req, res) {
  const { chats } = await readBody(req)
  if (!chats || typeof chats !== 'object') return sendJson(res, 400, { error: '형식이 달라요.' })
  await mkdir(DATA_DIR, { recursive: true })
  await writeFile(join(DATA_DIR, `legacy-chats-${Date.now()}.json`), JSON.stringify(chats, null, 1)) // 원본 그대로 보관
  let added = 0
  const base = Date.now() - 365 * 24 * 3600 * 1000
  for (const [agentId, list] of Object.entries(chats)) {
    if (!AGENTS[agentId] || !Array.isArray(list)) continue
    for (let i = 0; i < list.length; i++) {
      const m = list[i]
      if (m?.from !== 'me') continue
      const reply = list[i + 1]?.from === 'agent' ? list[i + 1] : null
      const at = base + added * 1000
      tasks.push({
        id: newId(), agentId, text: String(m.text ?? ''), attachments: [], from: null, parentId: null,
        kind: 'legacy', branchOf: null, deps: [], round: 0, status: 'done', createdAt: at, startedAt: at, finishedAt: at,
        reply: String(reply?.text ?? ''), steps: reply?.steps ?? [], files: (reply?.files ?? []).filter((f) => f?.path),
        error: reply?.error ?? null, activity: null, approvals: [], questions: [], interjections: [], rootId: undefined,
      })
      added++
    }
  }
  tasks.sort((a, b) => a.createdAt - b.createdAt)
  saveTasksSoon(true)
  broadcast('reload', {})
  return sendJson(res, 200, { ok: true, added })
}

// ───────── 데이터 형식 (구글 시트 / 엑셀) ─────────
const FORMAT_WORD = /시트|sheet|엑셀|excel|xlsx|스프레드/i
/** 이 일의 데이터 형식이 정해졌는지: 사장님·팀장 말에 있거나, 사장님이 버튼으로 골랐으면 */
function formatDecided(task) {
  const root = rootOf(task)
  const parent = task.parentId ? tasks.find((x) => x.id === task.parentId) : null
  if ([task.text, root?.text, parent?.text].some((t) => t && FORMAT_WORD.test(t))) return true
  return (task.questions ?? []).some((q) => q.status === 'answered' && (q.answers ?? []).some((a) => FORMAT_WORD.test(String(a))))
}
const FORMAT_ASK = '새 데이터의 형식이 아직 정해지지 않았어요. 만들기 전에 ask_boss 로 "어디에 만들까요?"(구글 시트 / 엑셀)를 사장님께 먼저 물어보고, 고른 형식으로 만들어.'

// ───────── 작업 폴더 고르기 (경로 입력 없이) ─────────
const HOME = homedir()
const QUICK_FOLDERS = [
  { name: '바탕화면', path: join(HOME, 'Desktop') },
  { name: '문서', path: join(HOME, 'Documents') },
  { name: '다운로드', path: join(HOME, 'Downloads') },
]
/** 직원이 일하면 안 되는 곳 */
function folderOk(p) {
  if (typeof p !== 'string' || !p.startsWith('/')) return false
  const r = resolve(p)
  if (r === '/' || r === HOME) return false
  if (/^\/(System|Library|bin|sbin|usr|etc|private|var|Applications|Volumes\/[^/]+$)/.test(r) && !r.startsWith(HOME)) return false
  if (r === join(HOME, 'Library') || r.startsWith(join(HOME, 'Library') + sep) || r.startsWith(HOME + sep + '.')) return false // 라이브러리·숨김 폴더
  if (r.startsWith(ROOT)) return false // 앱 폴더 자체는 안 돼요
  return true
}
const folderName = (p) => p.split('/').filter(Boolean).pop() ?? p
function rememberFolder(p) {
  state.recentFolders = [p, ...(state.recentFolders ?? []).filter((x) => x !== p)].slice(0, 8)
}
/** 고를 수 있는 폴더: 최근 + 바탕화면·문서·다운로드 (휴대폰에서도 이 목록에서만 골라요) */
function knownFolders() {
  return new Set([...(state.recentFolders ?? []), ...QUICK_FOLDERS.map((q) => q.path)])
}
async function folderList() {
  const recent = []
  for (const p of state.recentFolders ?? []) if ((await stat(p).catch(() => null))?.isDirectory()) recent.push({ name: folderName(p), path: p })
  return { folders: state.folders ?? {}, recent, quick: QUICK_FOLDERS }
}
/** 맥의 Finder 폴더 선택 창을 띄워요 (이 PC 에서만) */
function chooseFolderDialog() {
  return new Promise((done) => {
    const script = [
      'tell application "System Events" to activate',
      'set f to choose folder with prompt "Ocean Company 직원이 일할 폴더를 골라 주세요"',
      'return POSIX path of f',
    ]
    execFile('osascript', script.flatMap((l) => ['-e', l]), { timeout: 10 * 60 * 1000 }, (err, stdout) => {
      if (err) return done(null) // 취소
      done(stdout.trim().replace(/\/$/, '') || null)
    })
  })
}

// ───────── 엑셀(.xlsx) ─────────
const safeName = (n, ext) => (String(n || 'data').replace(/\.[^.]*$/, '').replace(/[^\p{L}\p{N}_ -]+/gu, '-').trim().slice(0, 60) || 'data') + ext

async function saveExcel(req, res) {
  const { taskId, file_name, sheets } = await readBody(req)
  const task = tasks.find((t) => t.id === taskId && t.status === 'running')
  if (!task) return sendJson(res, 200, { error: '이 일은 이미 끝났어요.' })
  if (!Array.isArray(sheets) || !sheets.length) return sendJson(res, 200, { error: 'sheets 가 비었어요.' })
  // 새 파일인데 형식이 안 정해졌으면 먼저 사장님께 물어보게 해요 (있는 파일에 이어 쓰기는 괜찮아요)
  const exists = await stat(join(deskOf(task.agentId), safeName(file_name, '.xlsx'))).catch(() => null)
  if (!exists && !formatDecided(task)) return sendJson(res, 200, { error: FORMAT_ASK })
  const wb = new ExcelJS.Workbook()
  wb.creator = `Ocean Company · ${AGENTS[task.agentId].name}`
  for (const sh of sheets.slice(0, 20)) {
    const ws = wb.addWorksheet(String(sh?.name || 'Sheet1').slice(0, 31))
    const rows = Array.isArray(sh?.rows) ? sh.rows.slice(0, 20000) : []
    rows.forEach((r, ri) => {
      const row = ws.getRow(ri + 1)
      ;(Array.isArray(r) ? r : [r]).forEach((v, ci) => {
        const cell = row.getCell(ci + 1)
        if (typeof v === 'string' && v.startsWith('=')) cell.value = { formula: v.slice(1) }
        else cell.value = v ?? null
      })
    })
    if (rows.length) {
      ws.getRow(1).font = { bold: true }
      ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8E7C2' } }
      ws.views = [{ state: 'frozen', ySplit: 1 }]
    }
    ;(Array.isArray(sh?.columns) ? sh.columns : []).forEach((c, i) => {
      const col = ws.getColumn(i + 1)
      if (c?.width) col.width = Number(c.width)
      if (c?.format) col.numFmt = String(c.format)
    })
    // 너비를 안 정했으면 내용에 맞춰서
    ws.columns.forEach((col, i) => {
      if (sh?.columns?.[i]?.width) return
      let w = 8
      col.eachCell?.({ includeEmpty: false }, (cell) => { w = Math.max(w, Math.min(40, String(cell.value?.formula ?? cell.value ?? '').length + 2)) })
      col.width = w
    })
  }
  const name = safeName(file_name, '.xlsx')
  await mkdir(deskOf(task.agentId), { recursive: true })
  await wb.xlsx.writeFile(join(deskOf(task.agentId), name))
  return sendJson(res, 200, { ok: true, file: name, sheets: sheets.length, path: join(deskOf(task.agentId), name) })
}

/** 채팅 미리보기: 엑셀 첫 시트들 앞부분 (수식은 계산된 값이 없으면 수식 그대로) */
async function excelPreview(full) {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(full)
  return wb.worksheets.slice(0, 3).map((ws) => {
    const rows = []
    ws.eachRow({ includeEmpty: false }, (row, n) => {
      if (n > 15) return
      const vals = []
      for (let c = 1; c <= Math.min(ws.columnCount, 8); c++) {
        const v = row.getCell(c).value
        vals.push(v && typeof v === 'object' ? (v.result ?? (v.formula ? `=${v.formula}` : v.text ?? '')) : v ?? '')
      }
      rows.push(vals)
    })
    return { name: ws.name, rows, more: ws.rowCount > 15 }
  })
}

// ───────── 참고 그림 올리기 ─────────
async function handleUpload(req, res, url) {
  const agentId = url.searchParams.get('agentId') ?? ''
  if (!AGENTS[agentId]) return sendJson(res, 404, { error: '없는 직원이에요.' })
  const type = (req.headers['content-type'] ?? '').split(';')[0]
  const ext = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif' }[type]
  if (!ext) return sendJson(res, 415, { error: '그림(png·jpg·webp·gif)만 올릴 수 있어요.' })
  const chunks = []
  let size = 0
  for await (const c of req) {
    size += c.length
    if (size > 15 * 1024 * 1024) return sendJson(res, 413, { error: '그림이 너무 커요 (15MB까지).' })
    chunks.push(c)
  }
  const base = (url.searchParams.get('name') ?? 'image').replace(/\.[^.]*$/, '').replace(/[^\p{L}\p{N}_-]+/gu, '-').slice(0, 40) || 'image'
  const rel = `refs/${Date.now()}-${base}${ext}`
  await mkdir(join(deskOf(agentId), 'refs'), { recursive: true })
  await writeFile(join(deskOf(agentId), rel), Buffer.concat(chunks))
  return sendJson(res, 200, { path: rel })
}

// ───────── 휴대폰 접속 ─────────
function lanAddresses() {
  const out = []
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) out.push(a.address)
  }
  return out
}

let lanServer = null
function startLan() {
  if (lanServer || !state.phoneAccess.enabled) return
  lanServer = createServer((req, res) => handle(req, res, true))
  lanServer.on('error', (err) => {
    // 와이파이가 바뀌는 순간 등: 서버는 그대로 두고 잠시 뒤 다시 열어요
    console.error('휴대폰 접속을 열지 못했어요 (잠시 뒤 다시 시도):', err.message)
    lanServer = null
    setTimeout(startLan, 15000)
  })
  lanServer.listen(LAN_PORT, '0.0.0.0', () => console.log(`📱 휴대폰 접속: 포트 ${LAN_PORT}`))
}
function stopLan() {
  lanServer?.close()
  lanServer?.closeAllConnections?.()
  lanServer = null
}

/** Tailscale 상태: 이 맥의 Tailscale 주소·이름 (앱이 없거나 꺼져 있으면 null) */
function tailscaleInfo() {
  return new Promise((done) => {
    const cli = ['/Applications/Tailscale.app/Contents/MacOS/Tailscale', bin('tailscale')].find((p) => p.includes('/'))
    if (!cli) return done(null)
    execFile(cli, ['status', '--json'], { timeout: 5000, maxBuffer: 4 << 20 }, (err, stdout) => {
      try {
        const st = JSON.parse(stdout)
        if (st.BackendState !== 'Running') return done({ running: false })
        const ip = (st.Self?.TailscaleIPs ?? st.TailscaleIPs ?? []).find((x) => /^\d+\.\d+\.\d+\.\d+$/.test(x))
        const peers = Object.values(st.Peer ?? {}).map((p) => ({ name: p.HostName, os: p.OS, online: !!p.Online }))
        done({ running: true, ip, dns: String(st.Self?.DNSName ?? '').replace(/\.$/, '') || null, peers })
      } catch { done(err ? null : { running: false }) }
    })
  })
}

/** 휴대폰 접속용 6자리 숫자 (10분마다 바뀌고, 한 번 쓰면 새로 만들어요) */
function pairCode(renew = false) {
  const c = state.phoneAccess.code
  if (!renew && c && c.expiresAt > Date.now()) return c
  const value = String(randomBytes(4).readUInt32BE(0) % 1_000_000).padStart(6, '0')
  state.phoneAccess.code = { value, expiresAt: Date.now() + 10 * 60 * 1000 }
  saveState()
  return state.phoneAccess.code
}

async function phoneAccessInfo() {
  const { enabled, token } = state.phoneAccess
  if (!enabled || !token) return { enabled: false, tailscale: await tailscaleInfo() }
  const ts = await tailscaleInfo()
  const addrs = []
  // ① Tailscale: 휴대폰이 어느 와이파이·LTE 에 있어도 돼요 (맨 앞)
  if (ts?.running && ts.ip) addrs.push({ kind: 'tailscale', label: 'Tailscale (어디서나)', host: ts.ip })
  // ② 같은 와이파이
  for (const ip of lanAddresses()) {
    if (ts?.ip === ip) continue
    addrs.push({ kind: 'wifi', label: '같은 와이파이', host: ip })
  }
  const list = addrs.map((a) => ({ ...a, url: `http://${a.host}:${LAN_PORT}/`, keyUrl: `http://${a.host}:${LAN_PORT}/?key=${token}` }))
  const qr = list[0] ? await QRCode.toString(list[0].keyUrl, { type: 'svg', margin: 1, color: { dark: '#3b2410', light: '#fff4da' } }) : null
  const code = pairCode()
  return { enabled: true, addresses: list.map(({ keyUrl, ...a }) => a), urls: list.map((a) => a.keyUrl), qr, code, tailscale: ts }
}

/** 6자리 숫자 틀린 횟수 (주소별) — 10분에 5번까지 */
const pairFails = new Map()

/** 휴대폰에서 처음 열 때 보이는 '숫자 입력' 화면 */
function pairPage(res, msg = '') {
  res.writeHead(msg ? 401 : 200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ocean Company</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#3b2a1a;font-family:-apple-system,'Apple SD Gothic Neo',sans-serif;color:#4a2f17}
.box{width:min(340px,88vw);background:#fff4da;border:3px solid #5b3a1e;border-radius:14px;box-shadow:0 4px 0 #3b2410;padding:22px 20px;text-align:center}
h1{margin:0 0 6px;font-size:20px}p{margin:0 0 14px;font-size:14px;color:#8a6846;line-height:1.5}
input{width:100%;box-sizing:border-box;font-size:30px;letter-spacing:10px;text-align:center;padding:10px;border:2.5px solid #5b3a1e;border-radius:10px;background:#fffaf0}
button{margin-top:12px;width:100%;font-size:17px;font-weight:800;padding:11px;border:2.5px solid #5b3a1e;border-radius:10px;background:#f8e7c2;box-shadow:0 3px 0 #3b2410}
.err{color:#b8402e;font-weight:700;margin-top:10px;font-size:14px}</style></head><body>
<form class="box" method="post" action="/pair"><h1>🌊 Ocean Company</h1>
<p>PC의 <b>📱 휴대폰 접속</b> 창에 보이는<br>6자리 숫자를 넣어 주세요.</p>
<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" autofocus required>
<button type="submit">들어가기</button>${msg ? `<div class="err">${msg}</div>` : ''}</form></body></html>`)
}

function parseCookies(req) {
  return Object.fromEntries((req.headers.cookie ?? '').split(';').map((c) => c.trim().split('=')).filter((p) => p.length === 2))
}
function keyOk(given) {
  const token = state.phoneAccess.token
  if (!token || typeof given !== 'string' || given.length !== token.length) return false
  return timingSafeEqual(Buffer.from(given), Buffer.from(token))
}

// ───────── 파일 보내기 ─────────
function safeDeskPath(agentId, relPath) {
  if (!AGENTS[agentId] || typeof relPath !== 'string') return null
  const desk = deskOf(agentId)
  const full = resolve(desk, relPath)
  return full.startsWith(desk + sep) ? full : null
}

async function serveFile(res, full, extraHeaders = {}) {
  const s = await stat(full).catch(() => null)
  if (!s || !s.isFile()) return sendJson(res, 404, { error: '파일이 없어요.' })
  res.writeHead(200, {
    'Content-Type': MIME[extname(full).toLowerCase()] ?? 'application/octet-stream',
    'Content-Length': s.size,
    ...extraHeaders,
  })
  createReadStream(full).pipe(res)
}

async function listDesk(agentId) {
  const snap = await snapshot(deskOf(agentId))
  return Object.entries(snap)
    .sort((a, b) => b[1].mtime - a[1].mtime)
    .map(([p, s]) => ({ ...fileInfo(p, s.size), modified: s.mtime }))
}

// ───────── 요청 처리 ─────────
async function handle(req, res, lan) {
  try {
    const url = new URL(req.url, 'http://x')
    const path = url.pathname
    const host = req.headers.host ?? ''

    if (lan) {
      // 휴대폰: 열쇠(key)가 있어야 해요. 처음 한 번 주소의 key 로 들어오면 쿠키로 기억해요.
      if (!state.phoneAccess.enabled) return sendJson(res, 403, { error: '휴대폰 접속이 꺼져 있어요.' })
      const qKey = url.searchParams.get('key')
      if (qKey && keyOk(qKey)) {
        res.writeHead(302, {
          'Set-Cookie': `oo_key=${qKey}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000`,
          Location: '/',
        })
        return res.end()
      }
      // 6자리 숫자로 들어오기
      if (path === '/pair' && req.method === 'POST') {
        if (req.headers.origin && req.headers.origin !== `http://${host}`) return pairPage(res, '다시 시도해 주세요.')
        const who = req.socket.remoteAddress ?? '?'
        const f = pairFails.get(who)
        if (f && f.count >= 5 && Date.now() - f.at < 10 * 60 * 1000) return pairPage(res, '너무 많이 틀렸어요. 10분 뒤에 다시 해 주세요.')
        const raw = (await new Promise((r) => { let b = ''; req.on('data', (c) => { b += c; if (b.length > 1000) req.destroy() }); req.on('end', () => r(b)) })).toString()
        const code = (new URLSearchParams(raw).get('code') ?? '').replace(/\D/g, '')
        const cur = state.phoneAccess.code
        if (cur && cur.expiresAt > Date.now() && code.length === 6 && timingSafeEqual(Buffer.from(code), Buffer.from(cur.value))) {
          pairFails.delete(who)
          pairCode(true) // 한 번 쓴 숫자는 바로 바꿔요
          res.writeHead(303, {
            'Set-Cookie': `oo_key=${state.phoneAccess.token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000`,
            Location: '/',
          })
          return res.end()
        }
        pairFails.set(who, { count: (f && Date.now() - f.at < 10 * 60 * 1000 ? f.count : 0) + 1, at: Date.now() })
        return pairPage(res, cur && cur.expiresAt <= Date.now() ? '숫자 시간이 지났어요. PC에서 새 숫자를 확인해 주세요.' : '숫자가 맞지 않아요.')
      }
      if (!keyOk(parseCookies(req).oo_key)) {
        if (req.method === 'GET' && !path.startsWith('/api/')) return pairPage(res)
        return sendJson(res, 401, { error: '휴대폰 접속 열쇠가 없어요. 6자리 숫자로 다시 들어와 주세요.' })
      }
      if (req.method !== 'GET' && req.headers.origin !== `http://${host}`) return sendJson(res, 403, { error: 'forbidden origin' })
    } else if (path.startsWith('/api/internal/') && req.method === 'POST') {
      // 직원 전용 도구 서버에서 오는 허락 요청 (비밀 열쇠 확인)
      const k = String(req.headers['x-ocean-key'] ?? '')
      if (!LOCAL_HOSTS.has(host) || k.length !== INTERNAL_KEY.length || !timingSafeEqual(Buffer.from(k), Buffer.from(INTERNAL_KEY))) {
        return sendJson(res, 403, { error: 'forbidden' })
      }
      if (path === '/api/internal/approvals') return await requestApproval(req, res)
      if (path === '/api/internal/delegate') return await delegate(req, res)
      if (path === '/api/internal/team-status') return teamStatus(req, res, await readBody(req))
      if (path === '/api/internal/office-status') return officeStatus(req, res, await readBody(req))
      if (path === '/api/internal/ask') return await askBoss(req, res)
      if (path === '/api/internal/excel') return await saveExcel(req, res)
      if (path === '/api/internal/helper') return await askHelper(req, res)
      return sendJson(res, 404, { error: 'not found' })
    } else {
      // 이 PC: 다른 사이트나 다른 주소에서 온 요청은 받지 않아요.
      if (!LOCAL_HOSTS.has(host)) return sendJson(res, 403, { error: 'forbidden host' })
      if (req.method !== 'GET' && !LOCAL_ORIGINS.has(req.headers.origin ?? '')) return sendJson(res, 403, { error: 'forbidden origin' })
    }
    if (req.method === 'POST' && path === '/api/upload') return await handleUpload(req, res, url)
    if (req.method === 'POST' && !(req.headers['content-type'] ?? '').startsWith('application/json')) {
      return sendJson(res, 415, { error: 'json only' })
    }

    // ── 읽기 ──
    if (req.method === 'GET' && path === '/api/ping') return sendJson(res, 200, { ok: true })
    if (req.method === 'GET' && path === '/api/health') {
      const [claude, gpt] = await Promise.all([authStatus(), codexStatus()])
      return sendJson(res, 200, { ...claude, gpt, videoConnectors: animalConfig.videoConnectors() })
    }
    if (req.method === 'GET' && path === '/api/state') {
      return sendJson(res, 200, {
        tasks,
        resets: state.resets,
        models: modelInfo(),
        usage: { claude: state.usage, gpt: await gptUsage() },
        claudeLimit: claudeLimited() ? state.claudeLimit : null,
        phoneAlerts: { enabled: state.phoneAlerts.enabled, topic: state.phoneAlerts.topic },
        phoneAccess: { enabled: state.phoneAccess.enabled },
        remote: lan,
      })
    }
    if (req.method === 'GET' && path === '/api/usage') {
      return sendJson(res, 200, { claude: state.usage, gpt: await gptUsage() })
    }
    if (req.method === 'GET' && path === '/api/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache', Connection: 'keep-alive' })
      res.write(': hello\n\n')
      clients.add(res)
      res.on('error', () => clients.delete(res))
      req.on('close', () => clients.delete(res))
      return
    }
    if (req.method === 'GET' && path === '/api/xlsx-preview') {
      const ft = url.searchParams.get('task') ? tasks.find((x) => x.id === url.searchParams.get('task')) : null
      const rel = url.searchParams.get('path') ?? ''
      const full = ft?.folder ? (() => { const f = resolve(ft.folder, rel); return f.startsWith(ft.folder + sep) ? f : null })() : safeDeskPath(url.searchParams.get('agentId') ?? '', rel)
      if (!full || !/\.xlsx$/i.test(full)) return sendJson(res, 404, { error: '엑셀 파일이 없어요.' })
      try { return sendJson(res, 200, { sheets: await excelPreview(full) }) } catch (err) { return sendJson(res, 200, { error: String(err.message) }) }
    }
    if (req.method === 'GET' && path === '/api/history') {
      const agentId = url.searchParams.get('agentId') ?? ''
      if (!AGENTS[agentId]) return sendJson(res, 404, { error: '없는 직원이에요.' })
      return sendJson(res, 200, { tasks: await archivedFor(agentId) })
    }
    if (req.method === 'GET' && path === '/api/desk') {
      const agentId = url.searchParams.get('agentId') ?? ''
      if (!AGENTS[agentId]) return sendJson(res, 404, { error: '없는 직원이에요.' })
      return sendJson(res, 200, { files: await listDesk(agentId) })
    }
    // 책상 파일을 경로로: /desk/<직원>/<파일> — 상세페이지 안의 ../fish/그림.png 같은 상대 경로가 그대로 열려요.
    // 작업 폴더의 결과 파일: /folder/<일 id>/<파일> (그 일의 폴더 안만)
    const fm = /^\/folder\/([0-9a-f]+)\/(.+)$/.exec(path)
    if (req.method === 'GET' && fm) {
      const t = tasks.find((x) => x.id === fm[1])
      if (!t?.folder) return sendJson(res, 404, { error: '파일이 없어요.' })
      const full = resolve(t.folder, decodeURIComponent(fm[2]))
      if (!full.startsWith(t.folder + sep)) return sendJson(res, 404, { error: '파일이 없어요.' })
      return await serveFile(res, full, {
        'Content-Security-Policy': "sandbox; default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; font-src data:",
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-cache',
      })
    }
    const dm = /^\/desk\/([a-z]+)\/(.+)$/.exec(path)
    if (req.method === 'GET' && dm) {
      const full = safeDeskPath(dm[1], decodeURIComponent(dm[2]))
      if (!full) return sendJson(res, 404, { error: '파일이 없어요.' })
      return await serveFile(res, full, {
        'Content-Security-Policy': "sandbox; default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; font-src data:",
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-cache',
      })
    }
    if (req.method === 'GET' && path === '/api/file') {
      const full = safeDeskPath(url.searchParams.get('agentId') ?? '', url.searchParams.get('path') ?? '')
      if (!full) return sendJson(res, 404, { error: '파일이 없어요.' })
      // 직원이 만든 파일 안의 스크립트는 실행되지 않게 막아요.
      return await serveFile(res, full, {
        'Content-Security-Policy': "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'",
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-cache',
      })
    }

    // ── 일 맡기기 ──
    if (req.method === 'POST' && path === '/api/tasks') {
      const { agentId, text, attachments, draftFirst, folder } = await readBody(req)
      if (!AGENTS[agentId]) return sendJson(res, 404, { error: '없는 직원이에요.' })
      if (typeof text !== 'string' || !text.trim()) return sendJson(res, 400, { error: '부탁 내용이 비었어요.' })
      const refs = Array.isArray(attachments) ? attachments.filter((p) => typeof p === 'string' && p.startsWith('refs/') && safeDeskPath(agentId, p)).slice(0, 6) : []
      // 작업 폴더: 보내지 않으면 그 직원에게 골라 둔 폴더 (없으면 책상)
      let useFolder
      if (folder === null) useFolder = null
      else if (typeof folder === 'string') {
        if (!knownFolders().has(folder) || !folderOk(folder)) return sendJson(res, 400, { error: '고를 수 없는 폴더예요.' })
        useFolder = folder
      }
      return sendJson(res, 200, createTask(agentId, text.trim().slice(0, 20000), refs, { draftFirst: !!draftFirst, folder: useFolder }))
    }
    const qm = /^\/api\/questions\/([0-9a-f]+)$/.exec(path)
    if (req.method === 'POST' && qm) {
      const { answers } = await readBody(req)
      const ok = answerQuestion(qm[1], (Array.isArray(answers) ? answers : []).map((a) => String(a).slice(0, 300)))
      return sendJson(res, ok ? 200 : 404, ok ? { ok: true } : { error: '이미 끝난 질문이에요.' })
    }
    const sm = /^\/api\/tasks\/([0-9a-f]+)\/say$/.exec(path)
    if (req.method === 'POST' && sm) {
      const { text } = await readBody(req)
      const task = tasks.find((t) => t.id === sm[1])
      if (!task || typeof text !== 'string' || !text.trim()) return sendJson(res, 400, { error: '보낼 말이 없어요.' })
      const job = running.get(task.agentId)
      if (task.status === 'running' && job?.task === task && job.say?.(text.trim())) {
        task.interjections ??= []
        task.interjections.push({ text: text.trim(), at: Date.now() })
        pushTask(task)
        saveTasksSoon(true)
        return sendJson(res, 200, { ok: true, delivered: true })
      }
      // 이미 끝났거나 GPT 로 일하는 직원이면 다음 일로 맡겨요.
      const t = createTask(task.agentId, text.trim())
      return sendJson(res, 200, { ok: true, delivered: false, queuedTaskId: t.id })
    }
    if (req.method === 'POST' && path === '/api/import-legacy') return await importLegacy(req, res)
    if (req.method === 'GET' && path === '/api/folders') return sendJson(res, 200, await folderList())
    if (req.method === 'POST' && path === '/api/folders/pick') {
      if (lan) return sendJson(res, 403, { error: '폴더 선택 창은 PC에서만 열 수 있어요.' })
      const p = await chooseFolderDialog()
      if (!p) return sendJson(res, 200, { cancelled: true })
      if (!folderOk(p)) return sendJson(res, 200, { error: '그 폴더에서는 일할 수 없어요. 다른 폴더를 골라 주세요.' })
      rememberFolder(p)
      await saveState()
      return sendJson(res, 200, { path: p, name: folderName(p) })
    }
    if (req.method === 'POST' && path === '/api/folders/set') {
      const { agentId, path: p } = await readBody(req)
      if (!AGENTS[agentId]) return sendJson(res, 404, { error: '없는 직원이에요.' })
      if (p === null) {
        if (state.folders) delete state.folders[agentId]
      } else {
        if (!knownFolders().has(p) || !folderOk(p) || !(await stat(p).catch(() => null))?.isDirectory()) return sendJson(res, 400, { error: '고를 수 없는 폴더예요.' })
        state.folders = { ...(state.folders ?? {}), [agentId]: p }
        rememberFolder(p)
      }
      await saveState()
      broadcast('folders', await folderList())
      return sendJson(res, 200, await folderList())
    }
    // 직원이 만든 결과 파일을 이 맥에서 열기 (reveal: Finder 에서 위치 보기)
    if (req.method === 'POST' && path === '/api/files/open') {
      if (lan) return sendJson(res, 403, { error: 'PC에서만 열 수 있어요.' })
      const { taskId, path: rel, reveal } = await readBody(req)
      const t = tasks.find((x) => x.id === taskId)
      const f = t?.files?.find((x) => x.path === rel)
      if (!f) return sendJson(res, 404, { error: '모르는 파일이에요.' })
      const full = fileAbs(t, f)
      if (!existsSync(full)) return sendJson(res, 404, { error: '파일이 옮겨졌거나 지워졌어요.' })
      execFile('open', reveal ? ['-R', full] : [full], () => {})
      return sendJson(res, 200, { ok: true, path: full })
    }
    if (req.method === 'POST' && path === '/api/folders/open') {
      if (lan) return sendJson(res, 403, { error: 'PC에서만 열 수 있어요.' })
      const { path: p } = await readBody(req)
      if (!knownFolders().has(p)) return sendJson(res, 400, { error: '모르는 폴더예요.' })
      execFile('open', [p], () => {})
      return sendJson(res, 200, { ok: true })
    }
    if (req.method === 'POST' && path === '/api/models') {
      const { agentId, model } = await readBody(req)
      const info = modelInfo()[agentId]
      if (!info) return sendJson(res, 404, { error: '없는 직원이에요.' })
      if (!info.options.includes(model)) return sendJson(res, 400, { error: '이 직원은 그 모델을 쓸 수 없어요.' })
      state.models = { ...(state.models ?? {}), [agentId]: model }
      await saveState()
      broadcast('models', modelInfo())
      return sendJson(res, 200, modelInfo()[agentId])
    }
    const ap = /^\/api\/approvals\/([0-9a-f]+)$/.exec(path)
    if (req.method === 'POST' && ap) {
      const { decision } = await readBody(req)
      const ok = decideApproval(ap[1], decision === 'allow' ? 'allow' : 'deny')
      return sendJson(res, ok ? 200 : 404, ok ? { ok: true } : { error: '이미 끝난 허락 요청이에요.' })
    }
    if (req.method === 'POST' && path === '/api/usage/refresh') {
      await refreshClaudeUsage()
      return sendJson(res, 200, { claude: state.usage, claudeLimit: claudeLimitedRaw(Date.now()) ? state.claudeLimit : null })
    }
    const m = /^\/api\/tasks\/([0-9a-f]+)\/(ack|cancel|retry)$/.exec(path)
    if (req.method === 'POST' && m) {
      const task = tasks.find((t) => t.id === m[1])
      if (!task) return sendJson(res, 404, { error: '없는 일이에요.' })
      if (m[2] === 'ack' && task.status === 'review') {
        task.status = 'done'
        pushTask(task)
        saveTasksSoon(true)
      } else if (m[2] === 'retry') {
        // 실패한 일을 같은 자리(같은 순서·같은 검수 흐름)에서 다시 시작해요
        if (task.status === 'queued' || task.status === 'running') return sendJson(res, 409, { error: '다시 할 수 없는 일이에요.' })
        Object.assign(task, { status: 'queued', error: null, reply: '', steps: [], files: [], activity: null, startedAt: null, finishedAt: null, fallback: false, stopped: false, retried: (task.retried ?? 0) + 1 })
        pushTask(task)
        saveTasksSoon(true)
        startAll()
      } else if (m[2] === 'cancel') {
        if (task.status === 'queued') {
          task.status = 'done'
          task.error = '맡기기를 취소했어요.'
          task.finishedAt = Date.now()
          pushTask(task)
          saveTasksSoon(true)
          startAll()
          checkReviews(task)
        } else if (task.status === 'running') {
          task.stopped = true
          running.get(task.agentId)?.child?.kill('SIGTERM')
        }
      }
      return sendJson(res, 200, { ok: true })
    }
    // 지금까지 대화를 요약하고 새 대화로 (요약 + 최근 대화 3개를 이어받아요)
    if (req.method === 'POST' && path === '/api/rollover') {
      const { agentId } = await readBody(req)
      if (!AGENTS[agentId]) return sendJson(res, 404, { error: '없는 직원이에요.' })
      if (running.has(agentId)) return sendJson(res, 409, { error: '일하는 중이에요. 끝난 뒤에 눌러 주세요.' })
      rollover(agentId, '사장님이 "요약하고 새 대화"를 눌렀어요').catch(() => {})
      return sendJson(res, 200, { ok: true })
    }
    if (req.method === 'POST' && path === '/api/reset') {
      const { agentId } = await readBody(req)
      if (!AGENTS[agentId]) return sendJson(res, 404, { error: '없는 직원이에요.' })
      delete state.sessions[agentId]
      state.resets[agentId] = Date.now()
      await saveState()
      broadcast('resets', state.resets)
      return sendJson(res, 200, { ok: true })
    }

    // ── 설정 (이 PC에서만 바꿀 수 있어요) ──
    if (path.startsWith('/api/settings/')) {
      if (lan) return sendJson(res, 403, { error: '이 설정은 PC에서만 바꿀 수 있어요.' })
      if (req.method === 'GET' && path === '/api/settings/phone-access') return sendJson(res, 200, await phoneAccessInfo())
      if (req.method === 'POST' && path === '/api/settings/phone-access/code') {
        pairCode(true)
        return sendJson(res, 200, await phoneAccessInfo())
      }
      if (req.method === 'POST' && path === '/api/settings/phone-access') {
        const { enabled, renew } = await readBody(req)
        state.phoneAccess.enabled = !!enabled
        if (enabled && (!state.phoneAccess.token || renew)) state.phoneAccess.token = randomBytes(16).toString('hex')
        await saveState()
        stopLan()
        if (enabled) startLan()
        return sendJson(res, 200, await phoneAccessInfo())
      }
      if (req.method === 'POST' && path === '/api/settings/phone-alerts') {
        const { enabled } = await readBody(req)
        state.phoneAlerts.enabled = !!enabled
        if (enabled && !state.phoneAlerts.topic) state.phoneAlerts.topic = `ocean-company-${randomBytes(9).toString('hex')}`
        await saveState()
        const topic = state.phoneAlerts.topic
        const subscribeUrl = topic ? `https://ntfy.sh/${topic}` : null
        const qr = subscribeUrl ? await QRCode.toString(subscribeUrl, { type: 'svg', margin: 1, color: { dark: '#3b2410', light: '#fff4da' } }) : null
        broadcast('phoneAlerts', { enabled: state.phoneAlerts.enabled, topic })
        return sendJson(res, 200, { enabled: state.phoneAlerts.enabled, topic, subscribeUrl, qr })
      }
      if (req.method === 'POST' && path === '/api/settings/phone-alerts/test') {
        return sendJson(res, 200, await phoneNotify('Ocean Company', '휴대폰 알림이 잘 와요! 🐬'))
      }
    }

    // ── 화면 (npm run build 결과) ──
    if (req.method === 'GET' && !path.startsWith('/api/')) {
      const full = resolve(DIST, '.' + decodeURIComponent(path))
      if (!full.startsWith(DIST)) return sendJson(res, 404, { error: 'not found' })
      const s = await stat(full).catch(() => null)
      if (s?.isFile()) return await serveFile(res, full)
      const index = join(DIST, 'index.html')
      if (await stat(index).catch(() => null)) return await serveFile(res, index, { 'Cache-Control': 'no-cache' })
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
      return res.end('화면이 아직 없어요. 터미널에서 npm run build 를 실행해 주세요.')
    }
    sendJson(res, 404, { error: 'not found' })
  } catch (err) {
    if (!res.headersSent) sendJson(res, 500, { error: String(err?.message ?? err) })
    else res.end()
  }
}

// ───────── 시작 ─────────
const loaded = await loadJson(STATE_FILE, null)
if (loaded) state = { ...state, ...loaded, phoneAlerts: { ...state.phoneAlerts, ...loaded.phoneAlerts }, phoneAccess: { ...state.phoneAccess, ...loaded.phoneAccess } }
else {
  // 예전 형식(sessions.json)에서 이어받기
  const old = await loadJson(join(DATA_DIR, 'sessions.json'), {})
  state.sessions = old
}
tasks = await loadJson(TASKS_FILE, [])
// 서버가 꺼지는 바람에 중간에 멈춘 일은 '확인 대기'로
for (const t of tasks) {
  if (t.status === 'running') {
    t.status = 'review'
    t.error = '서버가 다시 켜져서 일이 중간에 멈췄어요.'
    t.activity = null
  }
}
await mkdir(WORKSPACE, { recursive: true })
await animalConfig.init()
await backupDaily().catch(() => {})
setInterval(() => backupDaily().catch(() => {}), 6 * 3600 * 1000)
// 역할이 바뀌었으면 직원들의 예전 대화 기억을 새로 시작해요 (작업 보드 기록은 그대로)
if (state.rolesVersion !== ROLES_VERSION) {
  state.sessions = {}
  state.codexSessions = {}
  const now = Date.now()
  state.resets = Object.fromEntries(Object.keys(AGENTS).map((id) => [id, now]))
  state.rolesVersion = ROLES_VERSION
  await saveState()
}

const server = createServer((req, res) => handle(req, res, false))
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n⚠️  ${PORT}번 포트를 이미 다른 프로그램이 쓰고 있어요.`)
    console.error('   Ocean Company가 이미 켜져 있는지 확인하거나, 아래로 쓰는 프로그램을 찾아 꺼 주세요:')
    console.error(`   lsof -nP -iTCP:${PORT} -sTCP:LISTEN\n`)
    process.exit(1)
  }
  throw err
})
server.listen(PORT, HOST, () => {
  console.log(`🌊 Ocean Company: http://${HOST}:${PORT}  (${new Date().toLocaleString('ko-KR', { hour12: false })})`)
  startLan()
  // 켜질 때 사용량을 먼저 새로 받고 일을 시작해요 (예전 요금제 숫자로 GPT 로 잘못 넘어가지 않게)
  lastUsageCheck = Date.now()
  refreshClaudeUsage().finally(() => startAll())
  // 한도에 걸려 있으면 10분마다 다시 확인해요
  setInterval(() => { if (claudeLimitedRaw(Date.now())) { lastUsageCheck = Date.now(); refreshClaudeUsage() } }, 10 * 60 * 1000)
  // 'localhost' 로 열어도 되게 (IPv6), 그리고 예전에 저장한 localhost:5180 주소로도 열리게 같은 서버를 하나 더 열어요
  const alias = (port, host) => {
    const a = createServer((req, res) => handle(req, res, false))
    a.on('error', () => {}) // 이미 쓰는 중이거나 IPv6 가 없으면 조용히 넘어가요
    a.listen(port, host)
  }
  alias(PORT, '::1')
  if (PORT === 8787) { alias(5180, HOST); alias(5180, '::1') }
  // 바탕화면 아이콘이 이 폴더를 찾을 수 있게 위치를 적어 둬요 (폴더를 옮겨도 다음에 켤 때 따라가요)
  const pointer = join(homedir(), '.ocean-company')
  mkdir(pointer, { recursive: true }).then(() => writeFile(join(pointer, 'path'), ROOT)).catch(() => {})
})

// 서버를 끌 때는 일하던 직원 프로세스도 같이 정리해요 (혼자 남아 엉뚱한 곳에 쓰지 않게)
for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) {
  process.on(sig, () => {
    for (const job of running.values()) {
      try { job.child?.kill('SIGTERM') } catch { /* 이미 끝남 */ }
    }
    saveJson(TASKS_FILE, tasks).catch(() => {}).finally(() => setTimeout(() => process.exit(0), 300))
  })
}

// 예상 못 한 오류가 나도 서버가 꺼지지 않게: 기록만 남기고 계속 일해요
process.on('uncaughtException', (err) => console.error('⚠️ 처리 못 한 오류 (서버는 계속 돌아요):', err?.stack ?? err))
process.on('unhandledRejection', (err) => console.error('⚠️ 처리 못 한 오류 (서버는 계속 돌아요):', err?.stack ?? err))
