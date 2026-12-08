import { useSyncExternalStore } from 'react'
import { supabase } from '../lib/supabase'
import { getFile, localDate, today, type FileMeta } from '../lib/storage'
import { ALL_PLACES, placeLabel } from './floors'
import { itemFor, type Proposal } from './librarian'
import type { Item, NewItem } from './store'

/*
 * AI 사서 — 서버 함수 supabase/functions/librarian 를 부름
 * 못 부르면(로그인 안 함 · 함수 아직 없음 · 키 없음) null 을 돌려주고, 화면은 기본 모드(낱말 규칙)로 계속 동작
 */

export type AIState = { on: boolean; reason: string }
const REASONS: Record<string, string> = {
  login: '로그인하면 AI 사서가 켜져요.',
  'owner-only': 'AI 사서는 도서관 주인 계정에서만 켜져요.',
  'no-key': '서버에 Claude API 키가 아직 없어요.',
  'bad-key': '서버의 Claude API 키가 맞지 않아요.',
  'key-shape': '서버에 넣은 값이 Claude API 키(sk-ant-api…) 모양이 아니에요.',
  missing: 'AI 사서 서버 함수가 아직 올라가 있지 않아요.',
  busy: 'AI 사서가 바빠요. 잠시 뒤 다시 해 보세요.',
  refusal: 'AI 사서가 이 내용은 처리하지 못했어요.',
  offline: 'AI 사서에 연결하지 못했어요.',
  credit: 'Claude API 크레딧이 다 떨어졌어요. console.anthropic.com → Plans & Billing 에서 충전하면 바로 다시 켜져요.',
}

let state: AIState = { on: !!supabase, reason: supabase ? '' : '클라우드가 연결되지 않아 기본 모드예요.' }
const subs = new Set<() => void>()
const setState = (s: AIState) => {
  if (s.on === state.on && s.reason === state.reason) return
  state = s
  subs.forEach((f) => f())
}
/** 마지막 실패 이유 (비동기 호출 뒤 바로 읽을 때) */
export const aiReason = () => state.reason || REASONS.offline
export function useAI() {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => state,
  )
}

// 로그인 여부를 미리 반영 (켜짐 표시가 거짓말하지 않게)
void supabase?.auth.getSession().then(({ data }) => {
  if (!data.session) setState({ on: false, reason: REASONS.login })
})
// 로그인 · 로그아웃만 반영 (토큰 갱신 같은 이벤트가 실패 이유를 지우지 않게)
supabase?.auth.onAuthStateChange((_e, s) => {
  if (!s) setState({ on: false, reason: REASONS.login })
  else if (state.reason === REASONS.login) setState({ on: true, reason: '' })
})

/** 서버 함수 부르기 — 실패하면 null (이유는 useAI().reason 으로) */
async function call<T>(task: string, body: Record<string, unknown>): Promise<T | null> {
  if (!supabase) return null
  const { data: s } = await supabase.auth.getSession()
  if (!s.session) {
    setState({ on: false, reason: REASONS.login })
    return null
  }
  try {
    const { data, error } = await supabase.functions.invoke('librarian', { body: { task, ...body } })
    if (error) {
      const res = (error as { context?: Response }).context
      let code = 'offline'
      let detail = error.message
      if (res instanceof Response) {
        const body = (await res.json().catch(() => ({}))) as { error?: string; detail?: string; message?: string }
        code = res.status === 404 && !body.error ? 'missing' : (body.error ?? 'offline')
        detail = `${res.status} ${body.error ?? ''} ${body.detail ?? body.message ?? ''}`.trim()
      }
      console.warn('[AI 사서]', task, detail)
      // 일시적인 것(바쁨 · 거절)은 AI 를 끄지 않음
      if (/credit balance/i.test(detail)) code = 'credit'
      if (code === 'busy' || code === 'refusal') setState({ on: true, reason: REASONS[code] })
      else if (code === 'key-shape' || code === 'bad-key') setState({ on: false, reason: `${REASONS[code]} (${detail.replace(/^\d+ [\w-]+ /, '').slice(0, 140)})` })
      else setState({ on: false, reason: REASONS[code] ?? `${REASONS.offline} (${detail.slice(0, 120)})` })
      return null
    }
    setState({ on: true, reason: '' })
    return (data as { result: T }).result
  } catch {
    setState({ on: false, reason: REASONS.offline })
    return null
  }
}

/* ---------- 1F 빠른 입력함 ---------- */

export type WordFields = { pron: string; ko: string; en: string; usage: string; syn: string; ant: string; pattern: string; examples: string }
type SortOut = {
  reply: string
  proposals: { floor: string; section: string; title: string; body: string; source: string; group: string; date: string; files: number[]; word: WordFields; sure: boolean; why: string; alt: { floor: string; section: string }[] }[]
}

const known = new Set(ALL_PLACES.map((p) => `${p.floor}:${p.section}`))
const pid = () => Math.random().toString(36).slice(2, 9)
const clean = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v?.trim()))

export async function aiSort(text: string, files: FileMeta[], items: Item[]): Promise<{ reply: string; proposals: Proposal[] } | null> {
  const fields = [...new Set(items.filter((it) => it.section === 'thoughts' && it.group).map((it) => it.group!))]
  const out = await call<SortOut>('sort', {
    text,
    files: files.map((f) => ({ name: f.name, type: f.type })),
    places: ALL_PLACES.map((p) => ({ floor: p.floor, section: p.section, label: p.label })),
    fields,
    today: today(),
  })
  if (!out?.proposals?.length) return null
  const used = new Set<number>()
  const proposals: Proposal[] = out.proposals.map((p) => {
    const ok = known.has(`${p.floor}:${p.section}`)
    const [floor, section] = ok ? [p.floor, p.section] : ['4F', 'thoughts']
    const attached = p.files.filter((i) => files[i] && !used.has(i))
    attached.forEach((i) => used.add(i))
    const base = itemFor(floor, section, p.body || p.source || p.title)
    const item: NewItem = {
      ...base,
      title: p.title || base.title,
      body: p.body,
      ...(p.source ? { source: p.source } : {}),
      ...(p.group ? { group: p.group } : {}),
      ...(p.date ? { date: p.date } : {}),
      ...(attached.length ? { files: attached.map((i) => files[i]) } : {}),
    }
    if (section === 'words') {
      item.body = ''
      item.fields = clean(p.word)
    }
    return { id: pid(), item, sure: ok && p.sure, alt: p.alt.filter((a) => known.has(`${a.floor}:${a.section}`)), why: p.why }
  })
  // 사서가 빠뜨린 파일도 잃어버리지 않게
  files.forEach((f, i) => {
    if (!used.has(i)) proposals.push({ id: pid(), item: { floor: '2F', section: 'courses', title: f.name, body: '', files: [f] }, sure: false, alt: [{ floor: '8F', section: 'ideas' }], why: '사서가 자리를 정하지 못한 파일' })
  })
  return { reply: out.reply, proposals }
}

/* ---------- 1F 사서에게 묻기 ---------- */

const brief = (it: Item) => ({
  id: it.id,
  place: placeLabel(it.floor, it.section),
  title: it.title,
  date: (it.date ?? it.updatedAt).slice(0, 10),
  ...(it.group ? { group: it.group } : {}),
  text: [it.body, it.source, ...Object.values(it.fields ?? {}), ...(it.files ?? []).map((f) => `[파일] ${f.name}`)].filter(Boolean).join('\n').slice(0, 700),
})

/** 찾은 기록을 먼저, 그다음 최근 기록 — 너무 많이 보내지 않게 120개까지 */
export async function aiAsk(question: string, items: Item[], hits: Item[], withDiary: boolean) {
  const pool = items.filter((it) => withDiary || it.section !== 'diary')
  const hitIds = new Set(hits.map((h) => h.id))
  const rest = pool.filter((it) => !hitIds.has(it.id)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const send = [...hits, ...rest].slice(0, 120).map(brief)
  const out = await call<{ answer: string; cite: string[] }>('ask', { question, items: send, today: today() })
  if (!out) return null
  const byId = new Map(pool.map((it) => [it.id, it]))
  return { answer: out.answer, cites: out.cite.map((id) => byId.get(id)).filter((x): x is Item => !!x) }
}

/* ---------- 4F 주간 리캡 ---------- */

export async function aiRecap(items: Item[], week: string, withRecords: boolean, withDiary: boolean) {
  const end = new Date(week + 'T00:00:00')
  end.setDate(end.getDate() + 7)
  const endS = localDate(end)
  const inWeek = (it: Item) => {
    const d = (it.date ?? it.createdAt).slice(0, 10)
    return d >= week && d < endS
  }
  const keep = (it: Item) => it.section === 'thoughts' || (withRecords && (it.section === 'news' || it.section === 'word' || (withDiary && it.section === 'diary')))
  const list = items.filter((it) => keep(it) && inWeek(it)).map(brief)
  const out = await call<{ text: string }>('recap', { week, items: list })
  return out?.text ?? null
}

/* ---------- 3F 슬랭 사전 ---------- */

export type SlangTone = 'friendly' | 'casual' | 'very-casual' | 'rude' | 'offensive'
export type SlangCard = {
  term: string
  meaning: string
  ko: string
  koNote: string
  when: string
  tone: SlangTone
  caution: string
  origin: string
  examples: { slang: string; standard: string; ko: string }[]
  mine: { slang: string; ok: boolean; fix: string; standard: string; ko: string }
  related: string[]
}

export function aiSlang(p: { term: string; context?: string; sentence?: string }) {
  return call<SlangCard>('slang', p)
}

/* ---------- 3F 단어 카드 ---------- */

export async function aiWord(word: string, hint?: string) {
  const out = await call<WordFields>('word', { word, hint })
  return out ? clean(out) : null
}

/* ---------- 2F 강의 계획서 ---------- */

export type Syllabus = { course: string; prof: string; weeks: { week: number; topic: string; before: string }[] }

const toBase64 = (blob: Blob) =>
  new Promise<string>((ok, fail) => {
    const r = new FileReader()
    r.onload = () => ok(String(r.result).split(',')[1] ?? '')
    r.onerror = fail
    r.readAsDataURL(blob)
  })

/** PDF 는 그대로, 글 파일은 글로 — PPT · 한글 파일은 PDF 로 저장해서 넣어 달라고 안내 */
export async function aiSyllabus(file: Blob, name: string, course: string) {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(name)
  if (isPdf && file.size > 20 * 1024 * 1024) return { error: 'PDF 가 너무 커요 (20MB 까지).' }
  if (!isPdf && !file.type.startsWith('text/')) return { error: 'PDF 나 글(txt) 파일만 읽을 수 있어요. PPT · 한글 파일은 PDF 로 저장해서 넣어 주세요.' }
  const body = isPdf ? { pdf: await toBase64(file), course } : { text: (await file.text()).slice(0, 200_000), course }
  const out = await call<Syllabus>('syllabus', body)
  return out ? { plan: out } : null
}

/* ---------- 6F 면접 ---------- */

export async function aiInterview(question: string, answer: string) {
  return call<{ good: string; improve: string; better: string }>('interview', { question, answer })
}

/* ---------- 8F 작업실 이미지 ---------- */

/** 사서(Claude)가 이미지 프롬프트를 써 줌 — ChatGPT 에 붙여 넣거나 바로 만들기에 씀 */
export async function aiImagePrompt(title: string, notes: string, versions: number, prev?: string) {
  return call<{ prompt: string; ko: string }>('prompt', { title, notes, versions, prev })
}

const IMAGE_REASONS: Record<string, string> = {
  login: '로그인하면 바로 만들 수 있어요.',
  'owner-only': '도서관 주인 계정에서만 만들 수 있어요.',
  'no-openai-key': '서버에 OpenAI API 키가 아직 없어요. Supabase Secrets 에 OPENAI_API_KEY 를 넣어 주세요.',
  'openai-bad-key': '서버의 OpenAI API 키가 맞지 않아요.',
  'openai-credit': 'OpenAI 크레딧이 없어요. platform.openai.com → Billing 에서 충전해 주세요.',
  busy: '잠시 바빠요. 조금 뒤 다시 해 보세요.',
  refusal: '이 프롬프트로는 만들 수 없대요. 내용을 바꿔 보세요.',
  missing: 'AI 서버 함수가 아직 올라가 있지 않아요.',
}

/** OpenAI 로 바로 만들기 — 사서 켜짐 상태는 건드리지 않음 (이미지 쪽 실패가 사서를 끄지 않게) */
export async function aiImage(prompt: string, size: string): Promise<{ file: File; prompt: string } | { error: string }> {
  if (!supabase) return { error: '클라우드가 연결되지 않았어요.' }
  const { data: s } = await supabase.auth.getSession()
  if (!s.session) return { error: IMAGE_REASONS.login }
  try {
    const { data, error } = await supabase.functions.invoke('librarian', { body: { task: 'image', prompt, size } })
    if (error) {
      const res = (error as { context?: Response }).context
      let code = 'offline'
      let detail = error.message
      if (res instanceof Response) {
        const body = (await res.json().catch(() => ({}))) as { error?: string; detail?: string }
        code = res.status === 404 && !body.error ? 'missing' : (body.error ?? 'offline')
        detail = body.detail ?? ''
      }
      console.warn('[AI 이미지]', code, detail)
      return { error: IMAGE_REASONS[code] ?? `만들지 못했어요. (${detail.slice(0, 140)})` }
    }
    const { b64, prompt: used } = (data as { result: { b64: string; prompt: string } }).result
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    const file = new File([bytes], `시안-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}.png`, { type: 'image/png' })
    return { file, prompt: used }
  } catch {
    return { error: '연결하지 못했어요.' }
  }
}

/* ---------- 1F 일정 · 할 일 ---------- */

export type PlanOut = {
  reply: string
  events: { title: string; date: string; start: string; end: string; weekly: boolean; until: string; where: string; group: string; kind: string }[]
  tasks: { title: string; due: string; kind: string; group: string; note: string }[]
  courses: { name: string; prof: string; term: string }[]
}

/** 이미지는 긴 변 1600px JPEG 로 줄여서 보냄 (PDF 는 그대로) */
async function shrink(file: File): Promise<{ type: string; data: string }> {
  if (file.type === 'application/pdf') return { type: file.type, data: await toBase64(file) }
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * k)
  c.height = Math.round(bmp.height * k)
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, c.width, c.height)
  g.drawImage(bmp, 0, 0, c.width, c.height)
  return { type: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.85).split(',')[1] ?? '' }
}

export async function aiPlan(text: string, files: File[], items: Item[], mode: 'life' | 'class' = 'life') {
  const t = today()
  const groups = [...new Set(items.filter((it) => it.floor === '1F' && (it.section === 'schedule' || it.section === 'tasks') && it.group).map((it) => it.group!))]
  const existing = items
    .filter((it) => it.floor === '1F' && it.section === 'schedule')
    .slice(0, 80)
    .map((it) => ({ title: it.title, date: it.date, start: it.fields?.start, weekly: it.fields?.weekly === '1', kind: it.fields?.kind }))
  const images = await Promise.all(files.slice(0, 6).map(shrink))
  const out = await call<PlanOut>('plan', { mode, text, images, today: t, weekday: ['일', '월', '화', '수', '목', '금', '토'][new Date(t + 'T00:00:00').getDay()] + '요일', groups, existing })
  return out ? { ...out, courses: out.courses ?? [], events: out.events.map((e) => ({ ...e, kind: e.kind ?? '' })) } : null
}

/* ---------- 3F 단어장 파일 (규칙으로 못 읽을 때) ---------- */

export async function aiWordList(text: string) {
  const out = await call<{ words: { word: string; pos: string; level: string; ko: string; en: string; syn: string; examples: string }[] }>('wordlist', { text })
  if (!out) return null
  return out.words
    .filter((w) => w.word?.trim())
    .map((w) => ({ word: w.word.trim(), ...(w.pos ? { pos: w.pos } : {}), ...(w.level ? { level: w.level } : {}), fields: clean({ ko: w.ko, en: w.en, syn: w.syn, examples: w.examples }) }))
}

/* ---------- 2F 수업 자료 → 예습 · 수업 중 노트 · 복습 ---------- */

export type ClassStage = 'before' | 'during' | 'after'
export type ClassNoteIn = {
  stage: ClassStage
  course: string
  prof?: string
  week: number
  topic?: string
  /** 계획서에서 나온 이 주차 메모 */
  plan?: string
  before?: string
  during?: string
  files: FileMeta[]
}

const PDF_LIMIT = 18 * 1024 * 1024

/** 자료 파일을 사서가 읽을 수 있게 — PDF 는 그대로(너무 크면 글만), 이미지는 줄여서, PPT · 한글은 PDF 로 바꿔 달라고 */
async function materials(files: FileMeta[]) {
  const out: Record<string, string>[] = []
  const skipped: string[] = []
  let pdfBytes = 0
  for (const f of files.slice(0, 8)) {
    const isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name)
    const isImg = f.type.startsWith('image/')
    const isText = f.type.startsWith('text/') || /\.(txt|md|csv)$/i.test(f.name)
    if (!isPdf && !isImg && !isText) {
      skipped.push(f.name)
      continue
    }
    const blob = await getFile(f.id, f.owner)
    if (!blob) {
      skipped.push(`${f.name} (이 기기에 없음)`)
      continue
    }
    if (isPdf) {
      if (pdfBytes + blob.size <= PDF_LIMIT) {
        pdfBytes += blob.size
        out.push({ name: f.name, pdf: await toBase64(blob) })
      } else {
        const { fileLines } = await import('./wordImport')
        out.push({ name: f.name, text: (await fileLines(blob, f)).join('\n').slice(0, 150_000) })
      }
    } else if (isImg) {
      const im = await shrink(new File([blob], f.name, { type: f.type }))
      out.push({ name: f.name, image: im.data, type: im.type })
    } else out.push({ name: f.name, text: (await blob.text()).slice(0, 150_000) })
  }
  return { out, skipped }
}

export async function aiClassNote(p: ClassNoteIn) {
  const { out, skipped } = await materials(p.files)
  const res = await call<{ title: string; body: string; reply: string; terms?: StudyTerm[]; formulas?: StudyFormula[] }>('classnote', {
    stage: p.stage,
    course: p.course,
    prof: p.prof ?? '',
    week: p.week,
    topic: p.topic ?? '',
    plan: p.plan ?? '',
    before: p.before ?? '',
    during: p.during ?? '',
    materials: out,
    skipped,
  })
  return res ? { ...res, skipped } : null
}

/* ---------- 2F 복습 책 (정리 노트 · 용어 · 그림 노트 · Atlas · 퀴즈) ---------- */

export type ReviewTerm = { en: string; ko: string; tag: string; def: string; meaning: string; example: string; tip: string }
export type ReviewFigure = { title: string; source: 'pdf' | 'draw'; file: string; page: number; box: number[]; svg: string; explain: string; caption: string; terms: string[] }
export type AtlasSubject = {
  title: string
  ko: string
  pages: string
  lede: string
  keyTerms: { en: string; ko: string; short: string; notation: string; tip: string }[]
  traps: { label: string; text: string }[]
  pairs: { a: string; b: string; diff: string }[]
  figures: number[]
  quiz: { q: string; a: string }[]
}
/* ---------- 2F 스터디 (예습 용어 · 수업 중 공식 · 복습 챕터별 문제 · 플래시카드) ---------- */

/** 용어 카드: sec 는 교재 절 · 단원 (예 "5.1"), dk 한국어 정의, de 영어 정의, use 의미 · 쓰임, ex 예시, no 표기 */
export type StudyTerm = { en: string; ko: string; sec: string; tag: string; dk: string; de: string; use: string; ex: string; no: string; tip: string }
/** 공식 카드: f 공식, parts 기호마다 뜻, ex 설명(왜 성립), how 쓰는 순서, exs 예제(풀이), pit 흔한 실수 */
export type StudyFormula = { name: string; ko: string; cat: string; f: string; parts: { sym: string; mean: string }[]; ex: string; how: string[]; exs: { q: string; a: string }[]; pit: string }
/** 챕터별 문제: ch 교재 절 · 단원, t 짧은 주제, q 문제(영어 원문), k 핵심 개념, s 풀이 과정, a 답 */
export type StudyProblem = { id: string; ch: string; t: string; q: string; k: string; s: string; a: string }

export function parseList<T>(s?: string): T[] {
  if (!s) return []
  try {
    const v = JSON.parse(s)
    return Array.isArray(v) ? (v as T[]) : []
  } catch {
    return []
  }
}

export type ReviewBook = {
  title: string
  summary: string
  /** fig: 이 칸에 함께 보여 줄 슬라이드 그림 (figures 번호) */
  sections: { heading: string; ko: string; pages: string; points: string[]; explain: string; fig?: number }[]
  terms: ReviewTerm[]
  quiz: { q: string; a: string }[]
  figures: ReviewFigure[]
  atlas: { name: string; lede: string; subjects: AtlasSubject[] }
  /** 이번 주 공식 정리 (수업 중 노트의 공식과 합쳐 보여 줌) */
  formulas?: StudyFormula[]
  /** 챕터별 문제 */
  problems?: StudyProblem[]
}

/** 두 부분을 한꺼번에 (정리 · 용어 · 퀴즈 / 그림 노트 · Atlas) — 하나가 실패해도 나머지는 살림 */
export async function aiReview(p: Omit<ClassNoteIn, 'stage' | 'before'>) {
  const { out, skipped } = await materials(p.files)
  const body = { course: p.course, prof: p.prof ?? '', week: p.week, topic: p.topic ?? '', plan: p.plan ?? '', during: p.during ?? '', materials: out, skipped }
  type Notes = Pick<ReviewBook, 'title' | 'summary' | 'sections' | 'terms' | 'quiz' | 'formulas' | 'problems'> & { reply: string }
  type Figs = Pick<ReviewBook, 'figures' | 'atlas'>
  const [notes, figs] = await Promise.all([call<Notes>('review', body), call<Figs>('reviewfig', body)])
  if (!notes && !figs) return null
  const book: ReviewBook = {
    title: notes?.title ?? '',
    summary: notes?.summary ?? '',
    sections: notes?.sections ?? [],
    terms: notes?.terms ?? [],
    quiz: notes?.quiz ?? [],
    formulas: notes?.formulas ?? [],
    problems: notes?.problems ?? [],
    figures: figs?.figures ?? [],
    atlas: figs?.atlas ?? { name: '', lede: '', subjects: [] },
  }
  const missing = !notes ? '정리 노트 · 용어집을 만들지 못했어요. ' : !figs ? '그림 노트 · Atlas 를 만들지 못했어요. ' : ''
  return { book, reply: `${missing}${notes?.reply ?? ''}`.trim(), skipped }
}

/** 저장된 복습 책 읽기 (없거나 깨졌으면 null) */
export function parseBook(s?: string): ReviewBook | null {
  if (!s) return null
  try {
    const b = JSON.parse(s) as ReviewBook
    return b && Array.isArray(b.terms) && b.atlas ? b : null
  } catch {
    return null
  }
}

/** 복습 책 → 글 (검색 · 원문 편집 · Docs 용) */
export function reviewText(b: ReviewBook) {
  const L: string[] = []
  if (b.summary) L.push('■ 오늘 수업 요약', b.summary, '')
  for (const s of b.sections) {
    L.push(`■ ${s.heading}${s.ko ? ` · ${s.ko}` : ''}${s.pages ? ` [${s.pages}]` : ''}`)
    s.points.forEach((x) => L.push(`- ${x}`))
    if (s.explain) L.push(s.explain)
    L.push('')
  }
  if (b.terms.length) {
    L.push('■ 용어')
    b.terms.forEach((t) => L.push(`- ${t.en} (${t.ko}) — ${t.def}`))
    L.push('')
  }
  if (b.quiz.length) {
    L.push('■ 스스로 확인')
    b.quiz.forEach((q, i) => L.push(`${i + 1}. ${q.q}`, `   → ${q.a}`))
  }
  return L.join('\n').trim()
}

/* ---------- 3F 문장 구성: 내 문장 확인 ---------- */

export type SentenceCheck = {
  usedWord: boolean
  grammarOk: boolean
  grammar: string
  nuanceOk: boolean
  nuance: string
  corrected: string
  better: { sentence: string; why: string }[]
  tip: string
  score: number
}

export async function aiSentence(p: { word: string; sentence: string; meaning?: string; pattern?: string; context?: string }) {
  return call<SentenceCheck>('sentence', p)
}

/* ---------- 6F 프로젝트: 계획 · 이력서 항목 ---------- */

export type ProjectPlan = {
  title: string
  summary: string
  goal: string
  stack: string[]
  phases: { title: string; weeks: number; deliverable: string; steps: string[] }[]
  risks: string[]
  reply: string
}

export async function aiProject(p: { text: string; files: FileMeta[]; deadline?: string; hours?: string }) {
  const { out, skipped } = await materials(p.files)
  const res = await call<ProjectPlan>('project', { text: p.text, files: out, deadline: p.deadline ?? '', hours: p.hours ?? '', today: today() })
  return res ? { ...res, skipped } : null
}

export type ResumeItem = { heading: string; period: string; role: string; bullets: string[]; skills: string[]; missing: string[]; reply: string }

export async function aiResumeItem(project: Record<string, unknown>, lang: 'ko' | 'en', resume?: string) {
  return call<ResumeItem>('resumeitem', { project, lang, resume: resume ?? '' })
}
