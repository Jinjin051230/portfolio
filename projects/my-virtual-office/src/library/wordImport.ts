import { aiWordList } from './ai'
import { parseWords, type WordEntry } from './wordParse'

/*
 * 단어장 파일 읽기 — PDF · 글(txt · csv · md) → 줄 목록 → 단어 목록
 * PDF 는 브라우저에서 바로 읽음 (pdf.js, 처음 쓸 때만 불러옴) — 400쪽짜리도 서버 · AI 없이
 */

export type { WordEntry }

const isPdf = (f: { type: string; name: string }) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name)
const isText = (f: { type: string; name: string }) => f.type.startsWith('text/') || /\.(txt|csv|tsv|md)$/i.test(f.name)
export const canReadWords = (f: { type: string; name: string }) => isPdf(f) || isText(f)

async function pdfLines(blob: Blob, onProgress?: (done: number, total: number) => void) {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) })
  const doc = await task.promise
  const lines: string[] = []
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent()
    let line = ''
    let lastY: number | null = null
    for (const it of tc.items) {
      if (!('str' in it)) continue
      const y = Math.round(it.transform[5])
      // 높이가 바뀌면 새 줄
      if (lastY !== null && Math.abs(y - lastY) > 2) {
        lines.push(line)
        line = ''
      }
      line += it.str
      lastY = y
    }
    lines.push(line)
    if (p % 10 === 0) onProgress?.(p, doc.numPages)
  }
  void task.destroy()
  return lines
}

export async function fileLines(blob: Blob, meta: { type: string; name: string }, onProgress?: (done: number, total: number) => void) {
  if (isPdf(meta)) return pdfLines(blob, onProgress)
  return (await blob.text()).split(/\r?\n/)
}

/**
 * 파일 · 글에서 단어 찾기
 * 규칙으로 먼저 → 안 되면(그리고 단어장처럼 보이면) 사서에게 나눠서 부탁
 */
export async function findWords(lines: string[], opts: { askAI: boolean; onProgress?: (msg: string) => void }): Promise<{ words: WordEntry[]; how: 'cards' | 'list' | 'ai' }> {
  const ruled = parseWords(lines)
  if (ruled.words.length >= 5 || !opts.askAI) return ruled
  // 사서에게: 1만 2천 자씩, 최대 12번
  const text = lines.join('\n')
  const chunks: string[] = []
  for (let i = 0; i < text.length && chunks.length < 12; i += 12000) chunks.push(text.slice(i, i + 12000))
  const words: WordEntry[] = []
  for (let i = 0; i < chunks.length; i++) {
    opts.onProgress?.(`사서가 읽는 중… (${i + 1}/${chunks.length})`)
    const got = await aiWordList(chunks[i])
    if (!got) break
    words.push(...got)
  }
  const seen = new Set<string>()
  return { words: words.filter((w) => !seen.has(w.word.toLowerCase()) && seen.add(w.word.toLowerCase())), how: 'ai' }
}

/** 단어장처럼 보이는 파일 이름 */
export const looksLikeWordFile = (name: string) => /voca|word|단어|어휘|toeic|toefl|ielts|gre|sat|oxford|5000|3000/i.test(name)
