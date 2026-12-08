// `npm run dev` 한 번으로 로컬 서버와 화면(개발용, 5180)을 같이 켜요.
// 서버(8787)가 이미 켜져 있으면 (바탕화면 아이콘 등) 화면만 켜요.
import { spawn } from 'node:child_process'

const env = { ...process.env }
delete env.PORT // 다른 도구가 넣어 준 PORT 가 서버 포트를 바꾸지 않게

let serverUp = false
try {
  serverUp = (await fetch('http://127.0.0.1:8787/api/ping', { signal: AbortSignal.timeout(1500) })).ok
} catch { /* 꺼져 있음 */ }

const procs = []
if (serverUp) console.log('🌊 Ocean Company 서버가 이미 켜져 있어서, 화면만 켤게요.')
else procs.push(spawn(process.execPath, ['server/server.mjs'], { stdio: 'inherit', env }))
procs.push(spawn('npx', ['vite'], { stdio: 'inherit', env }))

const stop = () => {
  for (const p of procs) p.kill('SIGTERM')
  process.exit(0)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
for (const p of procs) p.on('exit', (code) => { if (code) stop() })
