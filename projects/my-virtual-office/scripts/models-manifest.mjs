// 3D 캐릭터 목록 만들기: public/models/<이름>/ 폴더들을 훑어 public/models/manifest.json 을 씀
// 사용법: npm run models
//
// 폴더 하나 = 캐릭터 하나
//   public/models/<이름>/model.glb        ← 필수 (캐릭터 모델)
//   public/models/<이름>/idle.glb walk.glb run.glb sit.glb wave.glb dance.glb jump.glb lie.glb  ← 있으면 그 동작에 씀
//   public/models/<이름>/meta.json        ← 선택: { "label": "데일리 후디", "rotationY": 0, "height": 1.45 }
//   public/models/<이름>/thumb.png        ← 선택: 캐릭터 고르기 화면의 사진

import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve('public/models')
const ANIMS = ['idle', 'walk', 'run', 'sit', 'wave', 'dance', 'jump', 'lie', 'cheer', 'bow']

fs.mkdirSync(root, { recursive: true })
const entries = []
for (const id of fs.readdirSync(root).sort()) {
  const dir = path.join(root, id)
  if (!fs.statSync(dir).isDirectory()) continue
  if (!fs.existsSync(path.join(dir, 'model.glb'))) {
    console.warn(`· ${id}: model.glb 가 없어서 건너뜀`)
    continue
  }
  let meta = {}
  try {
    meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'))
  } catch {
    /* 없으면 기본값 */
  }
  const anims = {}
  for (const a of ANIMS) if (fs.existsSync(path.join(dir, `${a}.glb`))) anims[a] = `/models/${id}/${a}.glb`
  entries.push({
    id,
    label: meta.label ?? id,
    model: `/models/${id}/model.glb`,
    anims,
    thumb: fs.existsSync(path.join(dir, 'thumb.png')) ? `/models/${id}/thumb.png` : null,
    rotationY: meta.rotationY ?? 0,
    height: meta.height ?? 1.45,
  })
  console.log(`✓ ${id} (${meta.label ?? id}) · 동작: ${Object.keys(anims).join(', ') || '없음 (모델에 들어 있는 동작을 씀)'}`)
}
fs.writeFileSync(path.join(root, 'manifest.json'), JSON.stringify(entries, null, 2))
console.log(`\n캐릭터 ${entries.length}개 → public/models/manifest.json`)
