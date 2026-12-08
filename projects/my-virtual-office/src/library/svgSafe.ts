/*
 * 사서가 그린 SVG(그림 노트)를 화면에 넣기 전에 걸러 냄
 *   허용: 도형 · 글자 태그와 좌표 · class · 화살표(marker) 속성만 — 스크립트 · 링크 · 이미지 · style 은 버림
 */

const TAGS = new Set(['svg', 'g', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'path', 'text', 'tspan', 'title', 'desc'])
const ATTRS = new Set([
  'viewbox', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'd', 'points', 'transform',
  'class', 'text-anchor', 'dominant-baseline', 'dx', 'dy', 'stroke-dasharray', 'marker-end', 'marker-start', 'role', 'aria-label', 'font-size', 'font-weight',
])
const MARKER = /^url\(#ahA?\)$/

export function safeSvg(src: string): string {
  if (!src || !/<svg[\s>]/i.test(src)) return ''
  const doc = new DOMParser().parseFromString(src, 'image/svg+xml')
  const root = doc.documentElement
  if (!root || root.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) return ''
  const walk = (el: Element) => {
    for (const child of [...el.children]) {
      if (!TAGS.has(child.nodeName.toLowerCase())) child.remove()
      else walk(child)
    }
    for (const a of [...el.attributes]) {
      const n = a.name.toLowerCase()
      const ok = ATTRS.has(n) && !(n.startsWith('marker') && !MARKER.test(a.value.trim())) && !/javascript:|url\(/i.test(n.startsWith('marker') ? '' : a.value)
      if (!ok) el.removeAttribute(a.name)
    }
  }
  walk(root)
  root.setAttribute('role', 'img')
  root.removeAttribute('width')
  root.removeAttribute('height')
  return new XMLSerializer().serializeToString(root)
}
