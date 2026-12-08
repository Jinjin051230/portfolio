import { CanvasTexture, SRGBColorSpace } from 'three'
import { softTone } from '../../scenes/roomThemes'
import type { Avatar } from './avatarTypes'

/* 애니메이션 스타일 얼굴(눈 · 눈썹 · 코 · 입 · 볼터치)을 캔버스에 그려 머리 앞쪽에 입힘 */

const S = 512
const CX = S / 2
const EYE_Y = 268
const EYE_DX = 92
const LINE = '#2B1F22'

type Ctx = CanvasRenderingContext2D
type FaceParts = Pick<Avatar, 'eyeShape' | 'eyeColor' | 'noseShape' | 'mouthShape' | 'mouthColor' | 'blush' | 'skin' | 'hair'>

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number) {
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
}

function star(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2
    const rr = i % 2 === 0 ? r : r * 0.32
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  ctx.closePath()
  ctx.fill()
}

/** 뜬 눈 하나 (오른쪽 눈 기준으로 그리고, 왼쪽은 좌우 반전) */
function openEye(ctx: Ctx, p: FaceParts, variant: 'round' | 'sparkle' | 'sleepy' | 'cool') {
  const w = 46
  const h = variant === 'cool' ? 46 : 62
  // 흰자 + 홍채를 눈 모양 안에만 그림
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(-w * 1.05, -h * 0.25)
  ctx.quadraticCurveTo(-w * 0.1, variant === 'cool' ? -h * 1.05 : -h * 1.25, w * 1.05, variant === 'cool' ? -h * 0.55 : -h * 0.4)
  ctx.quadraticCurveTo(w * 1.0, h * 1.0, -w * 0.05, h * 1.0)
  ctx.quadraticCurveTo(-w * 1.1, h * 0.85, -w * 1.05, -h * 0.25)
  ctx.closePath()
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.clip()

  const g = ctx.createLinearGradient(0, -h, 0, h)
  g.addColorStop(0, softTone(p.eyeColor, 0.55, '#000000'))
  g.addColorStop(0.55, p.eyeColor)
  g.addColorStop(1, softTone(p.eyeColor, 0.45, '#FFFFFF'))
  ctx.fillStyle = g
  ellipse(ctx, 0, h * 0.12, w * 0.82, h * 0.98)
  ctx.fill()
  ctx.fillStyle = softTone(p.eyeColor, 0.7, '#000000')
  ellipse(ctx, 0, h * 0.05, w * 0.4, h * 0.5)
  ctx.fill()
  // 하이라이트
  ctx.fillStyle = '#FFFFFF'
  ellipse(ctx, -w * 0.3, -h * 0.28, w * 0.24, h * 0.22)
  ctx.fill()
  ellipse(ctx, w * 0.3, h * 0.42, w * 0.1, h * 0.09)
  ctx.fill()
  if (variant === 'sparkle') {
    star(ctx, w * 0.32, -h * 0.35, 13)
    star(ctx, -w * 0.25, h * 0.45, 8)
  }
  if (variant === 'sleepy') {
    ctx.fillStyle = p.skin
    ctx.fillRect(-w * 1.3, -h * 1.4, w * 2.6, h * 1.25)
  }
  ctx.restore()

  // 윗눈꺼풀 · 속눈썹
  ctx.strokeStyle = LINE
  ctx.lineCap = 'round'
  ctx.lineWidth = 10
  ctx.beginPath()
  if (variant === 'sleepy') {
    ctx.moveTo(-w * 1.05, -h * 0.1)
    ctx.quadraticCurveTo(0, -h * 0.25, w * 1.1, -h * 0.05)
  } else {
    ctx.moveTo(-w * 1.05, -h * 0.25)
    ctx.quadraticCurveTo(-w * 0.1, variant === 'cool' ? -h * 1.05 : -h * 1.25, w * 1.05, variant === 'cool' ? -h * 0.55 : -h * 0.4)
  }
  ctx.stroke()
  ctx.lineWidth = 5
  ctx.beginPath()
  const ox = w * 1.05
  const oy = variant === 'sleepy' ? -h * 0.05 : variant === 'cool' ? -h * 0.55 : -h * 0.4
  ctx.moveTo(ox - 4, oy)
  ctx.lineTo(ox + 14, oy - 12)
  ctx.stroke()
  // 아랫속눈썹
  ctx.lineWidth = 3
  ctx.strokeStyle = softTone(LINE, 0.3, '#FFFFFF')
  ctx.beginPath()
  ctx.moveTo(-w * 0.2, h * 1.02)
  ctx.quadraticCurveTo(w * 0.4, h * 1.05, w * 0.75, h * 0.7)
  ctx.stroke()
}

function closedEye(ctx: Ctx) {
  ctx.strokeStyle = LINE
  ctx.lineCap = 'round'
  ctx.lineWidth = 10
  ctx.beginPath()
  ctx.moveTo(-44, 14)
  ctx.quadraticCurveTo(0, -38, 44, 14)
  ctx.stroke()
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.moveTo(40, 8)
  ctx.lineTo(54, 0)
  ctx.stroke()
}

const DARK = '#5A1A22'

/** 단순한 귀요미 눈 (●, ◉, > <, 삐짐, — —) */
function kawaiiEye(ctx: Ctx, p: FaceParts) {
  const col = p.eyeColor === '#5B3A29' ? DARK : softTone(p.eyeColor, 0.45, '#000000')
  ctx.fillStyle = col
  ctx.strokeStyle = col
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  switch (p.eyeShape) {
    case 'anime': {
      // 큰 애니 눈: 진한 윗 속눈썹 + 눈동자 그라데이션 + 반짝임 두 개
      ctx.scale(1.3, 1.3)
      const iris = p.eyeColor
      ctx.fillStyle = '#FFFFFF'
      ellipse(ctx, 0, 4, 30, 40)
      ctx.fill()
      const gr = ctx.createLinearGradient(0, -34, 0, 40)
      gr.addColorStop(0, softTone(iris, 0.55, '#000000'))
      gr.addColorStop(0.6, iris)
      gr.addColorStop(1, softTone(iris, 0.5, '#FFFFFF'))
      ctx.fillStyle = gr
      ellipse(ctx, 0, 8, 25, 34)
      ctx.fill()
      ctx.fillStyle = softTone(iris, 0.75, '#000000')
      ellipse(ctx, 0, 10, 12, 17)
      ctx.fill()
      ctx.fillStyle = '#FFFFFF'
      ellipse(ctx, -9, -8, 8, 10)
      ctx.fill()
      ellipse(ctx, 9, 22, 4, 4)
      ctx.fill()
      // 윗 속눈썹 (두꺼운 선, 바깥쪽 꼬리)
      ctx.strokeStyle = '#2B1E1E'
      ctx.lineWidth = 9
      ctx.beginPath()
      ctx.moveTo(-32, -18)
      ctx.quadraticCurveTo(0, -46, 34, -24)
      ctx.lineTo(42, -30)
      ctx.stroke()
      // 아래 테두리 (얇게)
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(-24, 40)
      ctx.quadraticCurveTo(0, 50, 24, 40)
      ctx.stroke()
      break
    }
    case 'bean':
      // 세로로 긴 콩알 눈 (기본 캐릭터) + 작은 반짝임
      ellipse(ctx, 0, 0, 15, 36)
      ctx.fill()
      ctx.fillStyle = '#FFFFFF'
      ellipse(ctx, -4, -16, 5, 7)
      ctx.fill()
      break
    case 'dot':
    case 'angry':
      ellipse(ctx, 0, 0, 22, 24)
      ctx.fill()
      ctx.fillStyle = '#FFFFFF'
      ellipse(ctx, -7, -9, 6, 6)
      ctx.fill()
      if (p.eyeShape === 'angry') {
        ctx.lineWidth = 8
        ctx.beginPath()
        ctx.moveTo(-34, -52)
        ctx.lineTo(30, -30)
        ctx.stroke()
      }
      break
    case 'ring':
      ctx.fillStyle = '#FFFFFF'
      ellipse(ctx, 0, 0, 30, 30)
      ctx.fill()
      ctx.lineWidth = 7
      ctx.stroke()
      ctx.fillStyle = col
      ellipse(ctx, 4, 2, 11, 11)
      ctx.fill()
      break
    case 'xx':
      ctx.lineWidth = 9
      ctx.beginPath()
      ctx.moveTo(-26, -22)
      ctx.lineTo(16, 0)
      ctx.lineTo(-26, 22)
      ctx.stroke()
      break
    case 'flat':
      ctx.lineWidth = 9
      ctx.beginPath()
      ctx.moveTo(-34, -4)
      ctx.lineTo(34, -4)
      ctx.stroke()
      ellipse(ctx, 8, 8, 14, 12)
      ctx.fill()
      break
  }
}

const KAWAII = new Set(['anime', 'bean', 'dot', 'ring', 'xx', 'angry', 'flat'])

function brow(ctx: Ctx, p: FaceParts) {
  ctx.strokeStyle = softTone(p.hair, 0.35, '#000000')
  ctx.lineCap = 'round'
  ctx.lineWidth = 7
  ctx.beginPath()
  if (p.eyeShape === 'cool') {
    ctx.moveTo(-42, -88)
    ctx.lineTo(48, -104)
  } else if (p.eyeShape === 'sleepy') {
    ctx.moveTo(-42, -80)
    ctx.quadraticCurveTo(0, -92, 46, -80)
  } else {
    ctx.moveTo(-44, -84)
    ctx.quadraticCurveTo(0, -104, 46, -90)
  }
  ctx.stroke()
}

function eyePair(ctx: Ctx, p: FaceParts) {
  ;[-1, 1].forEach((side) => {
    ctx.save()
    ctx.translate(CX + side * EYE_DX, EYE_Y)
    ctx.scale(side, 1) // 바깥쪽 꼬리가 바깥을 향하도록
    const shape = p.eyeShape
    if (KAWAII.has(shape)) {
      if (shape !== 'anime') ctx.scale(-1, 1) // > < 와 삐짐 눈썹은 안쪽을 향하게 (애니 눈은 눈꼬리가 바깥쪽)
      kawaiiEye(ctx, p)
      ctx.restore()
      return
    }
    brow(ctx, p)
    if (shape === 'smile' || (shape === 'wink' && side === 1)) closedEye(ctx)
    else openEye(ctx, p, shape === 'wink' ? 'round' : (shape as 'round' | 'sparkle' | 'sleepy' | 'cool'))
    ctx.restore()
  })
}

function nose(ctx: Ctx, p: FaceParts) {
  const shade = softTone(p.skin, 0.35, '#7A3E2E')
  ctx.strokeStyle = shade
  ctx.fillStyle = shade
  ctx.lineCap = 'round'
  const y = 338
  switch (p.noseShape) {
    case 'dot':
      ellipse(ctx, CX, y, 5, 4)
      ctx.fill()
      break
    case 'small':
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.moveTo(CX + 2, y - 14)
      ctx.lineTo(CX - 6, y + 2)
      ctx.lineTo(CX + 4, y + 4)
      ctx.stroke()
      break
    case 'triangle':
      ctx.lineWidth = 4
      ctx.lineJoin = 'round'
      ctx.beginPath()
      ctx.moveTo(CX, y - 14)
      ctx.lineTo(CX - 10, y + 5)
      ctx.lineTo(CX + 10, y + 5)
      ctx.closePath()
      ctx.fillStyle = softTone(p.skin, 0.2, '#C9545F')
      ctx.fill()
      ctx.stroke()
      break
    case 'line':
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.moveTo(CX + 4, y - 26)
      ctx.lineTo(CX + 6, y)
      ctx.stroke()
      break
  }
}

function mouth(ctx: Ctx, p: FaceParts) {
  const y = 392
  const lip = p.mouthColor
  const stroke = softTone(lip, 0.45, '#5A1E26')
  const inside = '#7A2533'
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = stroke
  ctx.lineWidth = 6
  switch (p.mouthShape) {
    case 'smile':
      ctx.beginPath()
      ctx.moveTo(CX - 28, y - 6)
      ctx.quadraticCurveTo(CX, y + 16, CX + 28, y - 6)
      ctx.stroke()
      break
    case 'grin':
      ctx.beginPath()
      ctx.moveTo(CX - 34, y - 10)
      ctx.quadraticCurveTo(CX, y - 4, CX + 34, y - 10)
      ctx.quadraticCurveTo(CX + 26, y + 34, CX, y + 34)
      ctx.quadraticCurveTo(CX - 26, y + 34, CX - 34, y - 10)
      ctx.closePath()
      ctx.fillStyle = inside
      ctx.fill()
      ctx.save()
      ctx.clip()
      ctx.fillStyle = lip
      ellipse(ctx, CX, y + 34, 22, 14)
      ctx.fill()
      ctx.restore()
      ctx.lineWidth = 4
      ctx.stroke()
      break
    case 'cat':
      ctx.beginPath()
      ctx.moveTo(CX - 26, y - 6)
      ctx.quadraticCurveTo(CX - 13, y + 12, CX, y - 2)
      ctx.quadraticCurveTo(CX + 13, y + 12, CX + 26, y - 6)
      ctx.stroke()
      break
    case 'neutral':
      ctx.beginPath()
      ctx.moveTo(CX - 18, y)
      ctx.lineTo(CX + 18, y)
      ctx.stroke()
      break
    case 'o':
      ellipse(ctx, CX, y + 2, 11, 15)
      ctx.fillStyle = inside
      ctx.fill()
      ctx.lineWidth = 4
      ctx.stroke()
      break
    case 'open':
      ctx.beginPath()
      ctx.moveTo(CX - 26, y - 8)
      ctx.lineTo(CX + 26, y - 8)
      ctx.quadraticCurveTo(CX + 24, y + 28, CX, y + 28)
      ctx.quadraticCurveTo(CX - 24, y + 28, CX - 26, y - 8)
      ctx.closePath()
      ctx.fillStyle = inside
      ctx.fill()
      ctx.save()
      ctx.clip()
      ctx.fillStyle = lip
      ellipse(ctx, CX, y + 26, 16, 11)
      ctx.fill()
      ctx.restore()
      ctx.lineWidth = 5
      ctx.stroke()
      break
    case 'catopen':
      ctx.fillStyle = inside
      ctx.beginPath()
      ctx.moveTo(CX - 14, y + 2)
      ctx.quadraticCurveTo(CX, y + 30, CX + 14, y + 2)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = lip
      ellipse(ctx, CX, y + 15, 8, 6)
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(CX - 28, y - 6)
      ctx.quadraticCurveTo(CX - 14, y + 10, CX, y - 2)
      ctx.quadraticCurveTo(CX + 14, y + 10, CX + 28, y - 6)
      ctx.stroke()
      break
    case 'frown':
      ctx.beginPath()
      ctx.moveTo(CX - 20, y + 8)
      ctx.quadraticCurveTo(CX, y - 14, CX + 20, y + 8)
      ctx.stroke()
      break
    case 'oval':
      ellipse(ctx, CX, y + 2, 22, 11)
      ctx.fillStyle = '#FFFFFF'
      ctx.fill()
      ctx.lineWidth = 5
      ctx.stroke()
      break
    case 'pout':
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(CX - 4, y - 14)
      ctx.quadraticCurveTo(CX + 16, y - 10, CX + 2, y)
      ctx.quadraticCurveTo(CX + 16, y + 10, CX - 4, y + 14)
      ctx.stroke()
      break
    case 'tongue':
      ctx.beginPath()
      ctx.moveTo(CX - 26, y - 6)
      ctx.quadraticCurveTo(CX, y + 12, CX + 26, y - 6)
      ctx.stroke()
      ctx.fillStyle = lip
      ctx.beginPath()
      ctx.moveTo(CX + 2, y + 4)
      ctx.quadraticCurveTo(CX + 4, y + 30, CX + 16, y + 26)
      ctx.quadraticCurveTo(CX + 24, y + 20, CX + 20, y + 1)
      ctx.closePath()
      ctx.fill()
      ctx.lineWidth = 3
      ctx.stroke()
      break
  }
}

function blush(ctx: Ctx, style: FaceParts['blush']) {
  ;[-1, 1].forEach((side) => {
    const x = CX + side * 128
    const y = 336
    if (style === 'round') {
      ctx.fillStyle = 'rgba(255,150,160,0.6)'
      ellipse(ctx, x, y - 6, 34, 28)
      ctx.fill()
      return
    }
    const g = ctx.createRadialGradient(x, y, 4, x, y, 44)
    g.addColorStop(0, 'rgba(255,140,155,0.5)')
    g.addColorStop(1, 'rgba(255,140,155,0)')
    ctx.fillStyle = g
    ellipse(ctx, x, y, 46, 30)
    ctx.fill()
    ctx.strokeStyle = 'rgba(230,90,110,0.55)'
    ctx.lineWidth = 3
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath()
      ctx.moveTo(x + i * 14 - 5, y + 8)
      ctx.lineTo(x + i * 14 + 5, y - 8)
      ctx.stroke()
    }
  })
}

export function drawFace(ctx: Ctx, p: FaceParts, withSkin = false) {
  ctx.clearRect(0, 0, S, S)
  if (withSkin) {
    ctx.fillStyle = p.skin
    ctx.fillRect(0, 0, S, S)
  }
  if (p.blush !== 'none') blush(ctx, p.blush)
  eyePair(ctx, p)
  nose(ctx, p)
  mouth(ctx, p)
}

const keyOf = (p: FaceParts) => [p.eyeShape, p.eyeColor, p.noseShape, p.mouthShape, p.mouthColor, p.blush, p.skin, p.hair].join('|')

const texCache = new Map<string, CanvasTexture>()

/** 머리 앞쪽에 입힐 얼굴 텍스처 (조합별로 재사용) */
export function getFaceTexture(p: FaceParts) {
  const key = keyOf(p)
  const hit = texCache.get(key)
  if (hit) return hit
  const canvas = document.createElement('canvas')
  canvas.width = S
  canvas.height = S
  const ctx = canvas.getContext('2d')
  if (ctx) drawFace(ctx, p)
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 4
  texCache.set(key, tex)
  if (texCache.size > 60) {
    const first = texCache.keys().next().value
    if (first) {
      texCache.get(first)?.dispose()
      texCache.delete(first)
    }
  }
  return tex
}

const REGIONS = {
  eyes: [104, 150, 304, 190],
  nose: [206, 290, 100, 90],
  mouth: [186, 350, 140, 100],
} as const

const iconCache = new Map<string, string>()

/** 선택 버튼에 보여 줄 작은 미리보기 그림 */
export function faceIcon(p: FaceParts, region: keyof typeof REGIONS) {
  const key = `${region}|${keyOf(p)}`
  const hit = iconCache.get(key)
  if (hit) return hit
  const big = document.createElement('canvas')
  big.width = S
  big.height = S
  const ctx = big.getContext('2d')
  if (!ctx) return ''
  drawFace(ctx, { ...p, blush: region === 'eyes' ? 'none' : p.blush }, true)
  const [x, y, w, h] = REGIONS[region]
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  out.getContext('2d')?.drawImage(big, x, y, w, h, 0, 0, w, h)
  const url = out.toDataURL()
  iconCache.set(key, url)
  return url
}
