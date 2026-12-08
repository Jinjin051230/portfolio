import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CanvasTexture, SRGBColorSpace } from 'three'
import type { Sprite } from 'three'

/* 머리 위 말풍선 이모지 (동작할 때 잠깐 떠오름) */

const cache = new Map<string, CanvasTexture>()
function emojiTexture(emoji: string) {
  const hit = cache.get(emoji)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  if (g) {
    g.fillStyle = 'rgba(255,255,255,0.95)'
    g.beginPath()
    g.arc(64, 58, 50, 0, Math.PI * 2)
    g.fill()
    g.beginPath()
    g.moveTo(52, 100)
    g.lineTo(64, 124)
    g.lineTo(76, 100)
    g.fill()
    g.font = '60px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(emoji, 64, 62)
  }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  cache.set(emoji, t)
  return t
}

export default function EmojiBubble({ emoji, seq, y = 1.8, hold = 2.2 }: { emoji?: string; seq?: number; y?: number; hold?: number }) {
  const ref = useRef<Sprite>(null)
  const start = useRef(-99)
  useEffect(() => {
    if (seq !== undefined) start.current = performance.now() / 1000
  }, [seq])
  const map = useMemo(() => (emoji ? emojiTexture(emoji) : null), [emoji])
  useFrame(() => {
    const s = ref.current
    if (!s) return
    const age = performance.now() / 1000 - start.current
    const on = age >= 0 && age < hold
    const pop = on ? Math.min(1, age * 6) * (age > hold - 0.3 ? (hold - age) / 0.3 : 1) : 0
    s.visible = pop > 0.01
    s.scale.setScalar(0.42 * pop)
    s.position.y = y + Math.min(age, 0.5) * 0.15
  })
  if (!map) return null
  return (
    <sprite ref={ref} position={[0, y, 0]} visible={false}>
      <spriteMaterial map={map} transparent depthTest={false} />
    </sprite>
  )
}
