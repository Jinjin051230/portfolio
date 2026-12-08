// 동물 직원 전용 Claude 설정.
// 사장님의 평소 Claude 설정 파일은 건드리지 않고, 직원이 일할 때만 `--settings` 로 덧씌워요.
// - 플러그인: 모두 끄기
// - claude.ai 커넥터: 영상 커넥터(Higgsfield, 빠나나 AI)만 꼬마에게 남기고 나머지는 끄기
import { execFile } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { bin } from './bins.mjs'

/** 꼬마에게 남길 커넥터 이름 (claude.ai 커넥터 이름에서 찾아요) */
export const VIDEO_CONNECTOR = /higgsfield|banana|바나나|빠나나/i
/** 달수(데이터)에게 남길 커넥터 */
export const DATA_CONNECTOR = /google sheets|google drive/i

/** 처음 켰을 때 쓸 목록 (곧 이 PC에서 실제 목록을 읽어 바꿔요) */
const FALLBACK = {
  plugins: [
    'youtube-transcriber@synced', 'marketing@synced', 'meshy-3d-agent@synced', 'canva@synced', 'design@synced',
    'figma@synced', 'frontend-design@synced', 'small-business@synced', 'adobe-for-creativity@synced',
    'cc-plugin-agents-md@builtin', 'cc-plugin-easel@builtin', 'cc-plugin-plugin-authoring@builtin', 'cc-plugin-verbs@builtin',
  ],
  connectors: [
    'claude.ai Claude Docs', 'claude.ai Gamma', 'claude.ai Adobe', 'claude.ai beehiiv', 'claude.ai Supabase',
    'claude.ai Higgsfield AI', 'claude.ai Google Sheets', 'claude.ai Figma', 'claude.ai Melon', 'claude.ai Canva',
    'claude.ai Google Calendar', 'claude.ai Gmail', 'claude.ai Google Docs', 'claude.ai Notion', 'claude.ai Google Drive',
  ],
}
// 끌 수 없는 기본 플러그인 (회사 설정)
const KEEP_PLUGINS = new Set(['cc-plugin-telemetry@builtin', 'cc-plugin-privacy@builtin'])

const run = (args, timeout) =>
  new Promise((done) => execFile(bin('claude'), args, { timeout, maxBuffer: 4 << 20 }, (err, stdout) => done(err && !stdout ? '' : stdout)))

export function createAnimalConfig(dataDir) {
  const dir = join(dataDir, 'claude-animal')
  const invFile = join(dir, 'inventory.json')
  let inventory = { ...FALLBACK, updatedAt: 0 }

  const files = {
    basic: join(dir, 'settings-basic.json'),
    video: join(dir, 'settings-video.json'),
    data: join(dir, 'settings-data.json'),
  }

  async function writeSettings() {
    await mkdir(dir, { recursive: true })
    const enabledPlugins = Object.fromEntries(inventory.plugins.filter((p) => !KEEP_PLUGINS.has(p)).map((p) => [p, false]))
    const deny = (keep) => inventory.connectors.filter((n) => !keep(n)).map((serverName) => ({ serverName }))
    const base = { enabledPlugins, spinnerTipsEnabled: false }
    await writeFile(files.basic, JSON.stringify({ ...base, deniedMcpServers: deny(() => false) }, null, 1))
    await writeFile(files.video, JSON.stringify({ ...base, deniedMcpServers: deny((n) => VIDEO_CONNECTOR.test(n)) }, null, 1))
    await writeFile(files.data, JSON.stringify({ ...base, deniedMcpServers: deny((n) => DATA_CONNECTOR.test(n)) }, null, 1))
  }

  /** 이 PC의 실제 플러그인·커넥터 목록 읽기 (조금 걸려요) */
  async function refresh() {
    const plugins = []
    try {
      const list = JSON.parse((await run(['plugin', 'list', '--json'], 60000)) || '[]')
      for (const p of list) if (p.enabled !== false && p.id) plugins.push(p.id)
    } catch { /* 그대로 */ }
    const connectors = []
    const mcp = await run(['mcp', 'list'], 120000)
    for (const line of mcp.split('\n')) {
      const m = /^(claude\.ai [^:]+):/.exec(line.trim())
      if (m) connectors.push(m[1])
    }
    if (plugins.length) inventory.plugins = [...new Set([...plugins, ...inventory.plugins])]
    // 'claude mcp list' 에 안 나오는 커넥터도 있어서, 원래 알던 이름과 합쳐요 (빠지면 끄지 못해요)
    if (connectors.length) inventory.connectors = [...new Set([...inventory.connectors, ...FALLBACK.connectors, ...connectors])]
    inventory.updatedAt = Date.now()
    await mkdir(dir, { recursive: true })
    await writeFile(invFile, JSON.stringify(inventory, null, 1))
    await writeSettings()
  }

  async function init() {
    try {
      inventory = { ...inventory, ...JSON.parse(await readFile(invFile, 'utf8')) }
    } catch { /* 처음 */ }
    inventory.connectors = [...new Set([...inventory.connectors, ...FALLBACK.connectors])]
    await writeSettings()
    // 하루에 한 번쯤 새로 읽어요 (새로 연결한 커넥터도 반영)
    if (Date.now() - inventory.updatedAt > 6 * 3600 * 1000) refresh().catch(() => {})
  }

  /** 직원이 일을 시작할 때 실제로 보인 커넥터 이름을 배워서, 모르는 게 있으면 끄는 목록에 더해요 */
  async function learn(names) {
    const fresh = names.filter((n) => /^claude\.ai /.test(n) && !inventory.connectors.includes(n))
    if (!fresh.length) return false
    inventory.connectors = [...inventory.connectors, ...fresh]
    await mkdir(dir, { recursive: true })
    await writeFile(invFile, JSON.stringify(inventory, null, 1))
    await writeSettings()
    return true
  }

  return {
    init,
    refresh,
    learn,
    files,
    /** 꼬마가 쓸 수 있는 영상 커넥터 이름들 */
    videoConnectors: () => inventory.connectors.filter((n) => VIDEO_CONNECTOR.test(n)),
  }
}

/** 커넥터 도구 이름이 읽기 전용(크레딧 안 듦)인지: 잔액·목록·조회 */
export function isReadOnlyTool(toolName) {
  const tool = toolName.split('__').pop() ?? ''
  return /^(balance|credits?|list|get|show|search|status|models?_(list|get)|show_generations|list_workspaces|whoami)/i.test(tool)
}
