import { getFile, type FileMeta } from '../lib/storage'
import type { ReviewBook, ReviewFigure } from './ai'

/*
 * AI 없이 복습 만들기: 강의 PDF 를 슬라이드(쪽)마다 한 칸으로 옮김
 *   제목 = 그 쪽 첫 줄, 내용 = 나머지 줄 (영어 원문 그대로), 슬라이드 그림 = 그 쪽 전체
 *   쪽마다 되풀이되는 머리말 · 꼬리말 · 쪽 번호는 뺌
 *   부가 설명(한국어)은 비워 둠 — 사서가 켜지면 "다시 만들기"로 채움
 */

const isPdf = (f: FileMeta) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name)

async function pageLines(blob: Blob): Promise<string[][]> {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) })
  const doc = await task.promise
  const pages: string[][] = []
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent()
    const lines: string[] = []
    let line = ''
    let lastY: number | null = null
    for (const it of tc.items) {
      if (!('str' in it)) continue
      const y = Math.round(it.transform[5])
      if (lastY !== null && Math.abs(y - lastY) > 2) {
        lines.push(line)
        line = ''
      }
      line += it.str
      lastY = y
    }
    lines.push(line)
    pages.push(lines.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean))
  }
  void task.destroy()
  return pages
}

/** 숫자만 다른 줄은 같은 줄로 (꼬리말 "… 3", "… 4" 찾기) */
const shape = (l: string) => l.replace(/\d+/g, '#')
const noise = (l: string) => /^#?\s*\d+\s*(\/\s*\d+)?$/.test(l) || /^[-–—·•\s]*$/.test(l)

function clean(pages: string[][]) {
  const count = new Map<string, number>()
  pages.forEach((ls) => new Set(ls.map(shape)).forEach((s) => count.set(s, (count.get(s) ?? 0) + 1)))
  const min = Math.max(3, Math.ceil(pages.length * 0.4))
  return pages.map((ls) => ls.filter((l) => !noise(l) && (pages.length < 4 || (count.get(shape(l)) ?? 0) < min)))
}

const short = (name: string) => name.replace(/\.pdf$/i, '')

/** 강의 PDF 들 → 슬라이드 순서대로의 복습 책 (PDF 가 없으면 null) */
export async function slideBook(files: FileMeta[], title: string): Promise<{ book: ReviewBook; skipped: string[] } | null> {
  const pdfs = files.filter(isPdf)
  const skipped = files.filter((f) => !isPdf(f)).map((f) => f.name)
  const sections: ReviewBook['sections'] = []
  const figures: ReviewFigure[] = []
  for (const f of pdfs) {
    const blob = await getFile(f.id, f.owner)
    if (!blob) {
      skipped.push(`${f.name} (이 기기에 없음)`)
      continue
    }
    let pages: string[][]
    try {
      pages = clean(await pageLines(blob))
    } catch {
      skipped.push(f.name)
      continue
    }
    pages.forEach((ls, i) => {
      if (!ls.length) return
      const [heading, ...points] = ls
      const page = i + 1
      figures.push({ title: heading, source: 'pdf', file: f.name, page, box: [], svg: '', explain: '', caption: '', terms: [] })
      sections.push({ heading, ko: '', pages: pdfs.length > 1 ? `${short(f.name)} · p${page}` : `p${page}`, points, explain: '', fig: figures.length - 1 })
    })
  }
  if (!sections.length) return null
  return { book: { title, summary: '', sections, terms: [], quiz: [], figures, atlas: { name: '', lede: '', subjects: [] } }, skipped }
}
