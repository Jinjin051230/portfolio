// claude · codex 명령어 위치 찾기.
// 터미널, 바탕화면 아이콘 등 어디서 켜도 찾을 수 있게, PATH 와 흔히 설치되는 곳을 차례로 살펴요.
// (Claude 는 자동 업데이트하면서 ~/.local/bin 으로 옮겨 가기도 해요)
import { accessSync, constants, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'

function candidates(name) {
  const home = homedir()
  const dirs = [
    ...(process.env.PATH ?? '').split(delimiter),
    join(home, '.local', 'bin'),
    join(home, '.claude', 'local'),
    '/opt/homebrew/bin',
    '/usr/local/bin',
    dirname(process.execPath), // 지금 쓰는 node 와 같은 곳 (npm -g 설치)
  ]
  try {
    const nvm = join(home, '.nvm', 'versions', 'node')
    for (const v of readdirSync(nvm).sort().reverse()) dirs.push(join(nvm, v, 'bin'))
  } catch { /* nvm 없음 */ }
  return [...new Set(dirs.filter(Boolean))].map((d) => join(d, name))
}

const cache = new Map()

/** 실행할 수 있는 전체 경로. 못 찾으면 이름 그대로 (실행하면 '없음'으로 알려 줘요) */
export function bin(name) {
  const hit = cache.get(name)
  if (hit) {
    try { accessSync(hit, constants.X_OK); return hit } catch { cache.delete(name) }
  }
  for (const p of candidates(name)) {
    try {
      accessSync(p, constants.X_OK)
      cache.set(name, p)
      return p
    } catch { /* 다음 */ }
  }
  return name
}

/** 직원 프로세스에 줄 PATH: 찾은 claude·codex·node 폴더를 앞에 붙여요 */
export function childPath() {
  const extra = ['claude', 'codex', 'node'].map((n) => bin(n)).filter((p) => p.includes('/')).map((p) => dirname(p))
  return [...new Set([...extra, ...(process.env.PATH ?? '').split(delimiter)])].join(delimiter)
}
