import fs from 'node:fs'
import path from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'

/*
 * 공유 저장소 + 실시간 접속자 (서버 연결 전, 이 컴퓨터의 개발 서버가 대신함)
 * - 다른 계정 · 다른 브라우저로 들어와도 승인 요청 · 승인 · 공지 · 그룹 · 접속자 목록이 같이 보임
 * - 데이터는 프로젝트의 .mvo-data/store.json 에 저장 (git 에 안 올라감)
 * 나중에 Supabase 로 옮기면 이 파일과 src/lib/sync.ts 만 교체
 */

/** 모두가 같이 보는 오피스 데이터 (개인 작업 데이터는 각자 브라우저에) */
const SHARED_KEYS = new Set(['mvo-lounge', 'mvo-notices', 'mvo-groups'])
/** 그룹별 Meeting Room 공간 (mvo-meeting-g-<그룹 id>) */
const SHARED_PREFIX = 'mvo-meeting-g-'
const isShared = (key: string) => SHARED_KEYS.has(key) || (key.startsWith(SHARED_PREFIX) && /^[\w-]{1,80}$/.test(key))
const PRESENCE_TTL = 8000
const MAX_BODY = 5 * 1024 * 1024

type PresenceState = { id: string; [k: string]: unknown }

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks: Buffer[] = []
    req.on('data', (c: Buffer) => {
      size += c.length
      if (size > MAX_BODY) {
        reject(new Error('too large'))
        req.destroy()
      } else chunks.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

const json = (res: ServerResponse, code: number, body: unknown) => {
  res.statusCode = code
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}

export function syncPlugin(): Plugin {
  const dir = path.resolve('.mvo-data')
  const file = path.join(dir, 'store.json')
  let kv: Record<string, string> = {}
  try {
    kv = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, string>
  } catch {
    /* 처음 */
  }
  let saveTimer: NodeJS.Timeout | null = null
  const save = () => {
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(file, JSON.stringify(kv))
    }, 300)
  }

  const clients = new Set<ServerResponse>()
  const presence = new Map<string, { state: PresenceState; t: number }>()
  const broadcast = (msg: unknown) => {
    const line = `data: ${JSON.stringify(msg)}\n\n`
    for (const c of clients) c.write(line)
  }
  const presenceMsg = () => ({ type: 'presence', list: [...presence.values()].map((p) => p.state) })

  const timer = setInterval(() => {
    const now = Date.now()
    let changed = false
    for (const [id, p] of presence) {
      if (now - p.t > PRESENCE_TTL) {
        presence.delete(id)
        changed = true
      }
    }
    if (changed) broadcast(presenceMsg())
    for (const c of clients) c.write(': ping\n\n')
  }, 3000)
  timer.unref()

  const handle = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = new URL(req.url ?? '/', 'http://x')
    if (!url.pathname.startsWith('/api/sync/')) return next()
    const route = url.pathname.slice('/api/sync/'.length)
    try {
      if (req.method === 'GET' && route === 'state') return json(res, 200, { kv })

      if (req.method === 'GET' && route === 'events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' })
        res.write(`data: ${JSON.stringify(presenceMsg())}\n\n`)
        clients.add(res)
        req.on('close', () => clients.delete(res))
        return
      }

      if (req.method === 'PUT' && route.startsWith('kv/')) {
        const key = decodeURIComponent(route.slice(3))
        if (!isShared(key)) return json(res, 403, { error: 'not shared' })
        const { value, from } = JSON.parse(await readBody(req)) as { value: string; from: string }
        if (typeof value !== 'string') return json(res, 400, { error: 'bad value' })
        kv[key] = value
        save()
        broadcast({ type: 'kv', key, value, from })
        return json(res, 200, { ok: true })
      }

      if (req.method === 'POST' && route === 'presence') {
        const { state } = JSON.parse(await readBody(req)) as { state: PresenceState }
        if (!state || typeof state.id !== 'string') return json(res, 400, { error: 'bad state' })
        presence.set(state.id, { state, t: Date.now() })
        broadcast(presenceMsg())
        return json(res, 200, { ok: true })
      }

      // 개발용: 시험용 3D 모델 저장 → public/models/<이름>/model.glb
      if (req.method === 'POST' && route === 'dev-save-model') {
        const name = url.searchParams.get('name') ?? ''
        if (!/^[a-z0-9-]{1,32}$/.test(name)) return json(res, 400, { error: 'bad name' })
        const raw = await readBody(req)
        const dirOut = path.resolve('public/models', name)
        fs.mkdirSync(dirOut, { recursive: true })
        fs.writeFileSync(path.join(dirOut, 'model.glb'), Buffer.from(raw, 'base64'))
        return json(res, 200, { ok: true })
      }

      // 개발용: 캐릭터 미리보기(#avatar-lab) 화면 저장 → .mvo-data/avatar-lab.jpg
      if (req.method === 'POST' && route === 'dev-snapshot') {
        const raw = await readBody(req)
        const b64 = raw.replace(/^data:image\/\w+;base64,/, '')
        fs.mkdirSync(dir, { recursive: true })
        fs.writeFileSync(path.join(dir, 'avatar-lab.jpg'), Buffer.from(b64, 'base64'))
        return json(res, 200, { ok: true })
      }

      if (req.method === 'POST' && route === 'leave') {
        const { id } = JSON.parse(await readBody(req)) as { id: string }
        if (presence.delete(id)) broadcast(presenceMsg())
        return json(res, 200, { ok: true })
      }

      json(res, 404, { error: 'not found' })
    } catch {
      json(res, 400, { error: 'bad request' })
    }
  }

  return {
    name: 'mvo-sync',
    configureServer(server) {
      server.middlewares.use((req, res, next) => void handle(req, res, next))
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => void handle(req, res, next))
    },
  }
}
