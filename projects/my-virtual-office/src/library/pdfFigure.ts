import { getFile, type FileMeta } from '../lib/storage'

/*
 * 그림 노트: 수업 자료 PDF 의 한 쪽(또는 그 쪽의 그림 영역)을 그림으로
 *   box = [x, y, w, h] (쪽에 대한 0~1 비율) — 사서가 짚어 준 그림 자리. 없으면 쪽 전체
 *   한 번 그린 것은 이 화면이 열려 있는 동안 기억
 */

type Doc = { numPages: number; getPage: (n: number) => Promise<Page> }
type Page = {
  getViewport: (o: { scale: number }) => { width: number; height: number }
  render: (o: { canvasContext: CanvasRenderingContext2D; viewport: unknown; canvas: HTMLCanvasElement }) => { promise: Promise<void> }
}

const docs = new Map<string, Promise<Doc | null>>()
const shots = new Map<string, Promise<string | null>>()

async function openDoc(file: FileMeta): Promise<Doc | null> {
  const blob = await getFile(file.id, file.owner)
  if (!blob) return null
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  return (await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise) as unknown as Doc
}

const clamp = (n: number) => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0))

export function pdfFigure(file: FileMeta, page: number, box?: number[]): Promise<string | null> {
  const b = box && box.length === 4 && box[2] > 0.02 && box[3] > 0.02 ? box.map(clamp) : null
  const key = `${file.id}:${page}:${b?.map((n) => n.toFixed(3)).join(',') ?? 'all'}`
  let hit = shots.get(key)
  if (!hit) {
    hit = (async () => {
      try {
        let d = docs.get(file.id)
        if (!d) docs.set(file.id, (d = openDoc(file)))
        const doc = await d
        if (!doc || page < 1 || page > doc.numPages) return null
        const pg = await doc.getPage(page)
        const base = pg.getViewport({ scale: 1 })
        const scale = Math.min(3, 1800 / base.width)
        const vp = pg.getViewport({ scale })
        const c = document.createElement('canvas')
        c.width = Math.ceil(vp.width)
        c.height = Math.ceil(vp.height)
        const ctx = c.getContext('2d')!
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, c.width, c.height)
        await pg.render({ canvasContext: ctx, viewport: vp, canvas: c }).promise
        if (!b) return c.toDataURL('image/jpeg', 0.88)
        // 영역을 조금 넉넉하게 잘라 냄
        const pad = 0.015
        const x = clamp(b[0] - pad) * c.width
        const y = clamp(b[1] - pad) * c.height
        const w = Math.min(c.width - x, (b[2] + pad * 2) * c.width)
        const h = Math.min(c.height - y, (b[3] + pad * 2) * c.height)
        const out = document.createElement('canvas')
        out.width = Math.max(1, Math.round(w))
        out.height = Math.max(1, Math.round(h))
        out.getContext('2d')!.drawImage(c, x, y, w, h, 0, 0, out.width, out.height)
        return out.toDataURL('image/jpeg', 0.9)
      } catch {
        return null
      }
    })()
    shots.set(key, hit)
  }
  return hit
}

/** 사서가 적은 자료 이름 → 파일 (이름이 조금 달라도) */
export function findFile(files: FileMeta[], name: string) {
  if (!files.length) return undefined
  const n = name.trim().toLowerCase()
  return files.find((f) => f.name.toLowerCase() === n) ?? files.find((f) => n && (f.name.toLowerCase().includes(n) || n.includes(f.name.toLowerCase()))) ?? (files.length === 1 ? files[0] : undefined)
}
