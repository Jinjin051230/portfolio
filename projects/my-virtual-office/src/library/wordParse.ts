/*
 * 단어장 파일 → 단어 목록 (브라우저 · 서버 없이, 규칙으로)
 *   ① 카드 모양: "absorb v. B2" 다음 줄에 "뜻 (KO) …", "Synonyms …", "Usage …", "Example …" 같은 이름표
 *   ② 목록 모양: 한 줄에 한 단어 — "abandon - 버리다", "abandon: 버리다", "abandon\t버리다", "1. abandon 버리다", "abandon"
 * 둘 다 잘 안 되면 화면이 사서(AI)에게 나눠서 부탁함
 */

export interface WordEntry {
  word: string
  pos?: string
  level?: string
  fields: Record<string, string>
}

const POS = String.raw`(?:n|v|adj|adv|prep|pron|conj|det|exclam|num|number|modal v|auxiliary v|phr v|phrasal verb|noun|verb|adjective|adverb|preposition|pronoun|conjunction|determiner|exclamation|indefinite article|definite article|infinitive marker|ordinal number)\.?`
const LEVEL = '(A1|A2|B1|B2|C1|C2)'
// "absorb v. B2" · "abstract adj., n., v. B2" · "acid n. B2 adj. C1" · "abstract adj."(레벨은 다음 줄)
const W = "[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’ .\\-/()]*?[A-Za-zÀ-ÿ)]"
const TAIL = new RegExp(String.raw`^(?:${POS}\s*[,/]?\s*(?:${LEVEL}\s*)?)+$`)
const HEAD_SPLIT = new RegExp(String.raw`^(${W})\s+(${POS}.*)$`)
function matchHead(line: string): { word: string; pos: string; level?: string } | null {
  const m = line.match(HEAD_SPLIT)
  if (!m) return null
  // 단어 부분이 짧고, 뒤가 품사 · 레벨로만 되어 있어야 함 (단어 안에 품사처럼 생긴 말이 있을 수 있어 여러 자리에서 나눠 봄)
  const parts = line.split(' ')
  for (let i = 1; i < parts.length && i <= 5; i++) {
    const word = parts.slice(0, i).join(' ')
    const rest = parts.slice(i).join(' ')
    if (!new RegExp(`^${W}$`).test(word) || !TAIL.test(rest)) continue
    const levels = rest.match(/A1|A2|B1|B2|C1|C2/g) ?? []
    const pos = rest.replace(/\b(A1|A2|B1|B2|C1|C2)\b/g, '').replace(/\s+/g, ' ').trim()
    return { word, pos, ...(levels.length ? { level: [...levels].sort()[0] } : {}) }
  }
  return null
}
const LEVEL_ONLY = new RegExp(`^${LEVEL}$`)

// 이름표 → 카드 칸
const LABELS: [RegExp, string][] = [
  [/^(뜻\s*\(KO\)|뜻|한국어\s*뜻|의미|Korean|Meaning\s*\(KO\))\s*:?\s*/i, 'ko'],
  [/^(영어\s*뜻|Definition|Meaning|English)\s*:?\s*/i, 'en'],
  [/^(Synonyms?|동의어|유의어)\s*:?\s*/i, 'syn'],
  [/^(Antonyms?|반의어)\s*:?\s*/i, 'ant'],
  [/^(Usage|용법|쓰임|쓰는\s*상황)\s*:?\s*/i, 'usage'],
  [/^(Examples?|예문|Example sentences?)\s*:?\s*/i, 'examples'],
  [/^(Pronunciation|발음|IPA)\s*:?\s*/i, 'pron'],
  [/^(Collocations?|Patterns?|문장\s*구성|Pattern)\s*:?\s*/i, 'pattern'],
]

/** 쪽 머리말 · 꼬리말 · 목차 같은 줄 */
const NOISE = [/page\s+\d+\s*\/\s*\d+/i, /^p\.\s*\d+$/i, /^Part\s+\d/i, /^[A-Z]\s+(A1|A2|B1|B2|C1|C2)$/, /^Contents/i, /^[A-Z](\s*·\s*[A-Z])+$/]

const clean = (s: string) => s.replace(/\s+/g, ' ').trim()

function parseCards(lines: string[]): WordEntry[] {
  const out: WordEntry[] = []
  let cur: WordEntry | null = null
  let field: string | null = null
  let pendingLevel = false
  const push = () => {
    if (cur && Object.keys(cur.fields).length) out.push(cur)
  }
  for (const raw of lines) {
    const line = clean(raw)
    if (!line || NOISE.some((r) => r.test(line))) continue
    if (cur && pendingLevel && LEVEL_ONLY.test(line)) {
      cur.level = line
      pendingLevel = false
      continue
    }
    const h = matchHead(line)
    if (h) {
      push()
      cur = { word: h.word, pos: h.pos, ...(h.level ? { level: h.level } : {}), fields: {} }
      field = null
      pendingLevel = !h.level
      continue
    }
    if (!cur) continue
    pendingLevel = false
    const lab = LABELS.find(([r]) => r.test(line))
    if (lab) {
      field = lab[1]
      const rest = line.replace(lab[0], '').trim()
      if (rest && rest !== '—' && rest !== '-') cur.fields[field] = cur.fields[field] ? `${cur.fields[field]}\n${rest}` : rest
      continue
    }
    if (field && line !== '—') cur.fields[field] = cur.fields[field] ? `${cur.fields[field]}${field === 'ko' || field === 'examples' ? '\n' : ' '}${line}` : line
  }
  push()
  return out
}

// "abandon - 버리다" · "abandon: 버리다" · "abandon\t버리다" · "1. abandon 버리다" · "abandon (v) 버리다" · "abandon"
// 뜻이 영어 밖의 글자(한글 등)로 시작하면 구분 기호 없이도 나눔
const LIST = /^(?:\d+[.)]\s*)?([A-Za-z][A-Za-z'’-]*(?: [A-Za-z'’-]+){0,3}?)\s*(?:\(([a-z.]+)\))?\s*(?:[-–—:\t|,=]\s*|\s+(?=[^\p{ASCII}]))(.*)$/u
const WORD_ONLY = /^(?:\d+[.)]\s*)?([A-Za-z][A-Za-z'’-]*(?: [A-Za-z'’-]+){0,2})$/

function parseList(lines: string[]): WordEntry[] {
  const out: WordEntry[] = []
  for (const raw of lines) {
    const line = clean(raw.replace(/\t/g, ' \t '))
    if (!line || NOISE.some((r) => r.test(line))) continue
    const m = raw.trim().match(LIST) ?? line.match(LIST)
    if (m && m[3]?.trim()) {
      const meaning = m[3].trim()
      // 뜻에 한글이 있으면 한국어 뜻, 아니면 영어 뜻
      out.push({ word: clean(m[1]), ...(m[2] ? { pos: m[2] } : {}), fields: { [/[가-힣]/.test(meaning) ? 'ko' : 'en']: meaning } })
      continue
    }
    const w = line.match(WORD_ONLY)
    if (w) out.push({ word: clean(w[1]), fields: {} })
  }
  return out
}

/** 같은 단어는 하나로 (칸은 합침) */
function dedupe(list: WordEntry[]) {
  const map = new Map<string, WordEntry>()
  for (const e of list) {
    const k = e.word.toLowerCase()
    const had = map.get(k)
    if (!had) map.set(k, { ...e, fields: { ...e.fields } })
    else {
      for (const [f, v] of Object.entries(e.fields)) if (!had.fields[f]) had.fields[f] = v
      had.pos ??= e.pos
      had.level ??= e.level
    }
  }
  return [...map.values()]
}

/** 줄 목록에서 단어 찾기 — 카드 모양이 충분히 나오면 그걸, 아니면 목록 모양 */
export function parseWords(lines: string[]): { words: WordEntry[]; how: 'cards' | 'list' } {
  const cards = dedupe(parseCards(lines))
  if (cards.length >= 5) return { words: cards, how: 'cards' }
  const list = dedupe(parseList(lines))
  // 목록 모양은 글 대부분이 단어 줄일 때만 (보통 글을 단어장으로 착각하지 않게)
  const nonEmpty = lines.filter((l) => l.trim()).length
  if (list.length >= 5 && list.length >= nonEmpty * 0.5) return { words: list, how: 'list' }
  return { words: cards.length >= list.length ? cards : [], how: 'cards' }
}
