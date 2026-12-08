import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'

/* 캔버스로 그리는 절차적 텍스처 (외부 이미지 없이 사실적인 질감) */

const cache = new Map<string, CanvasTexture>()

function rand(seed: number) {
  const x = Math.sin(seed * 9301.17) * 49297.31
  return x - Math.floor(x)
}

function make(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, repeat = true) {
  const hit = cache.get(key)
  if (hit) return hit
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (ctx) draw(ctx)
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 8
  if (repeat) {
    tex.wrapS = RepeatWrapping
    tex.wrapT = RepeatWrapping
  }
  cache.set(key, tex)
  return tex
}

/** 따뜻한 오크 원목 마루 */
export function woodFloorTexture() {
  const tex = make('wood', 1024, 1024, (ctx) => {
    const rows = 8
    const rowH = 1024 / rows
    let seed = 1
    for (let r = 0; r < rows; r++) {
      let x = -rand(r + 0.5) * 300
      while (x < 1024) {
        const len = 260 + rand(seed++) * 260
        const tone = rand(seed++)
        const base = [196 + tone * 26, 150 + tone * 24, 104 + tone * 20]
        ctx.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`
        ctx.fillRect(x, r * rowH, len, rowH)
        // 나뭇결
        for (let g = 0; g < 14; g++) {
          const gy = r * rowH + rand(seed++) * rowH
          ctx.strokeStyle = `rgba(110,70,40,${0.06 + rand(seed++) * 0.1})`
          ctx.lineWidth = 1 + rand(seed++) * 2
          ctx.beginPath()
          ctx.moveTo(x, gy)
          ctx.bezierCurveTo(x + len * 0.3, gy + (rand(seed++) - 0.5) * 10, x + len * 0.7, gy + (rand(seed++) - 0.5) * 10, x + len, gy)
          ctx.stroke()
        }
        // 이음새
        ctx.fillStyle = 'rgba(90,55,30,0.55)'
        ctx.fillRect(x, r * rowH, 2, rowH)
        x += len
      }
      ctx.fillStyle = 'rgba(90,55,30,0.5)'
      ctx.fillRect(0, r * rowH, 1024, 2)
    }
  })
  tex.repeat.set(1.4, 1.4)
  return tex
}

/** 은은한 미장 벽 */
export function plasterTexture() {
  return make('plaster', 512, 512, (ctx) => {
    // 따뜻한 미장 — 부드러운 얼룩 + 아주 고운 입자
    ctx.fillStyle = '#FBF7F1'
    ctx.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 60; i++) {
      const x = rand(i + 0.11) * 512
      const y = rand(i + 0.37) * 512
      const r = 40 + rand(i + 0.73) * 120
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      const warm = rand(i + 0.9) > 0.5
      g.addColorStop(0, warm ? 'rgba(240,226,206,0.25)' : 'rgba(255,255,255,0.3)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = g
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }
    for (let i = 0; i < 6000; i++) {
      const v = 236 + rand(i) * 19
      ctx.fillStyle = `rgba(${v},${v - 4},${v - 10},0.18)`
      ctx.fillRect(rand(i + 0.3) * 512, rand(i + 0.7) * 512, 1.5, 1.5)
    }
  })
}

/** 창밖 도시 + 나무 풍경 */
export function cityViewTexture() {
  return make(
    'city',
    512,
    768,
    (ctx) => {
      const sky = ctx.createLinearGradient(0, 0, 0, 768)
      sky.addColorStop(0, '#DCE8F2')
      sky.addColorStop(0.6, '#EEF3F4')
      sky.addColorStop(1, '#F4F2EA')
      ctx.fillStyle = sky
      ctx.fillRect(0, 0, 512, 768)
      // 먼 빌딩
      for (let i = 0; i < 14; i++) {
        const bw = 40 + rand(i) * 60
        const bh = 180 + rand(i + 3) * 300
        const bx = rand(i + 7) * 512 - 20
        ctx.fillStyle = `rgba(${150 + rand(i) * 30},${165 + rand(i) * 25},${185 + rand(i) * 20},0.55)`
        ctx.fillRect(bx, 560 - bh, bw, bh)
        ctx.fillStyle = 'rgba(255,255,255,0.35)'
        for (let wy = 560 - bh + 10; wy < 550; wy += 18) {
          for (let wx = bx + 6; wx < bx + bw - 8; wx += 12) ctx.fillRect(wx, wy, 6, 8)
        }
      }
      // 나무
      for (let i = 0; i < 40; i++) {
        const tx = rand(i + 11) * 540 - 20
        const ty = 520 + rand(i + 13) * 140
        const r = 40 + rand(i + 17) * 50
        ctx.fillStyle = `rgba(${90 + rand(i) * 50},${140 + rand(i + 1) * 40},${80 + rand(i + 2) * 30},0.9)`
        ctx.beginPath()
        ctx.arc(tx, ty, r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.fillStyle = '#A9C08F'
      ctx.fillRect(0, 680, 512, 88)
    },
    false,
  )
}

/** 주름진 리넨 커튼 */
export function curtainTexture() {
  return make('curtain', 256, 512, (ctx) => {
    for (let x = 0; x < 256; x++) {
      const fold = Math.sin((x / 256) * Math.PI * 8)
      const v = 226 + fold * 18
      ctx.fillStyle = `rgb(${v},${v - 6},${v - 14})`
      ctx.fillRect(x, 0, 1, 512)
    }
  })
}
