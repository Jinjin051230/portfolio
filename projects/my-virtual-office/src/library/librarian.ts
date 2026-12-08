import type { FileMeta } from '../lib/storage'
import { localDate, today } from '../lib/storage'
import { floorById, sectionOf } from './floors'
import type { Item, NewItem } from './store'

/*
 * 사서 — 기본 모드 (AI 연결 전)
 * 규칙(낱말)으로 어디에 둘지 제안하고, 도서관을 낱말로 찾는다.
 * AI 사서(서버 함수)가 연결되면 같은 함수 이름 그대로 결과만 더 똑똑해진다.
 */

export interface Proposal {
  id: string
  item: NewItem
  /** 사서가 확신하는 정도 (낮으면 물어봄) */
  sure: boolean
  /** 다른 후보 */
  alt?: { floor: string; section: string }[]
  why: string
}

type Rule = { floor: string; section: string; words: (string | RegExp)[] }

const RULES: Rule[] = [
  { floor: '5F', section: 'word', words: ['말씀', '하나님', '주님', '예수', '성경', '묵상', '기도', '아멘', /[가-힣]+\s?\d+:\d+/] },
  { floor: '5F', section: 'news', words: ['뉴스', '기사', '보도', '속보', '발표', '정부', '대통령', '경제지표'] },
  { floor: '5F', section: 'diary', words: ['오늘', '하루', '일기', '했다', '했어', '갔다', '먹었'] },
  { floor: '6F', section: 'jobs', words: ['채용', '공고', '모집', '자격 요건', '자격요건', '우대', '직무', '신입'] },
  { floor: '6F', section: 'interview', words: ['면접', '예상 질문', '답변'] },
  { floor: '6F', section: 'projects', words: ['프로젝트', '사이드 프로젝트', '토이 프로젝트', '구현 계획', 'project proposal'] },
  { floor: '6F', section: 'resume', words: ['이력서', '자기소개서', '자소서', '포트폴리오'] },
  { floor: '6F', section: 'applications', words: ['지원했', '서류 제출', '합격', '불합격', '발표일'] },
  { floor: '2F', section: 'after', words: ['수업', '강의', '교수님', '과제', '시험', '주차', 'lecture', 'chapter', '알고리즘', '자료구조', '복습', '중간고사', '기말'] },
  { floor: '7F', section: 'trouble', words: ['안 돼', '안돼', '안 되', '오류', '에러', 'error', '고장', '결제', '설정', '로그인', '업데이트', '먹통', '재부팅', '연결이'] },
  { floor: '8F', section: 'ideas', words: ['그림', '디자인', '아이콘', '표지', '로고', '만들고 싶', '일러스트', '포스터', '스케치'] },
  { floor: '4F', section: 'thoughts', words: ['생각', '궁금', '아이디어', '고민', '느낌', '왜 ', '것 같다'] },
]

export const THOUGHT_FIELDS: Record<string, string[]> = {
  '기술 · AI': ['ai', '인공지능', '코딩', '개발', '프로그램', '컴퓨터', '데이터', '기술', '앱', '로봇'],
  신앙: ['하나님', '신앙', '교회', '기도', '말씀', '예배', '은혜'],
  진로: ['진로', '취업', '직무', '커리어', '회사', '일하'],
  경제: ['경제', '돈', '투자', '주식', '금리', '소비'],
  공부: ['공부', '수업', '시험', '영어', '학습', '책'],
  관계: ['친구', '가족', '관계', '사람', '대화'],
  생활: ['건강', '운동', '습관', '잠', '음식', '여행'],
}

export function guessField(text: string) {
  const t = text.toLowerCase()
  let best = '기타'
  let score = 0
  for (const [field, words] of Object.entries(THOUGHT_FIELDS)) {
    const s = words.filter((w) => t.includes(w)).length
    if (s > score) {
      best = field
      score = s
    }
  }
  return best
}

const pid = () => Math.random().toString(36).slice(2, 9)
const titleOf = (text: string) => {
  const first = text.trim().split('\n')[0].trim()
  return first.length > 32 ? first.slice(0, 32) + '…' : first || '제목 없음'
}

function score(text: string) {
  const t = text.toLowerCase()
  return RULES.map((r) => ({
    r,
    s: r.words.reduce<number>((n, w) => n + (typeof w === 'string' ? (t.includes(w.toLowerCase()) ? 1 : 0) : w.test(text) ? 2 : 0), 0),
  })).sort((a, b) => b.s - a.s)
}

/** "allocate: 할당하다" / "allocate - 할당하다" / "allocate" */
const WORD_LINE = /^([A-Za-z][A-Za-z\-' ]{0,30}?)\s*(?:[:\-–=]\s*(.+))?$/

function asWordList(text: string): NewItem[] | null {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean)
  if (!lines.length || lines.length > 40) return null
  const parsed = lines.map((l) => l.match(WORD_LINE))
  if (parsed.some((m) => !m)) return null
  // 영어 문장 한 줄은 단어가 아님
  if (parsed.some((m) => m![1].trim().split(' ').length > 3)) return null
  return parsed.map((m) => ({
    floor: '3F',
    section: 'words',
    title: m![1].trim(),
    body: '',
    fields: { ko: (m![2] ?? '').trim() },
    review: { next: today(), step: 0 },
  }))
}

export function itemFor(floor: string, section: string, text: string): NewItem {
  const base: NewItem = { floor, section, title: titleOf(text), body: text.trim() }
  if (floor === '5F') return { ...base, date: today(), ...(section === 'diary' ? {} : { source: text.trim(), body: '' }) }
  if (section === 'thoughts') return { ...base, group: guessField(text), date: today() }
  if (section === 'jobs') return { ...base, source: text.trim(), body: '' }
  if (section === 'trouble') return { ...base, status: '확인 중' }
  if (section === 'applications') return { ...base, status: '서류' }
  if (section === 'ideas') return { ...base, pos: { x: 80 + Math.random() * 300, y: 60 + Math.random() * 200 } }
  return base
}

function proposeText(text: string): Proposal[] {
  const words = asWordList(text)
  if (words) {
    return words.map((item) => ({ id: pid(), item, sure: true, why: '영어 단어 목록이라 단어장에 카드로' }))
  }
  const ranked = score(text)
  const [a, b] = ranked
  const target = a.s > 0 ? a.r : RULES.find((r) => r.section === 'thoughts')!
  const sure = a.s > 0 && (!b || a.s - b.s >= 1)
  const alt = ranked.filter((x) => x.s > 0 && x.r !== target).slice(0, 2).map((x) => ({ floor: x.r.floor, section: x.r.section }))
  if (!sure && target.section !== 'thoughts') alt.push({ floor: '4F', section: 'thoughts' })
  const why =
    a.s > 0
      ? `"${target.words.filter((w) => typeof w === 'string' && text.toLowerCase().includes(w.toLowerCase())).slice(0, 3).join('", "') || '형식'}" 이 보여서`
      : '딱 맞는 곳이 없어서 일단 생각 노트에'
  return [{ id: pid(), item: itemFor(target.floor, target.section, text), sure, alt, why }]
}

/** 글을 받아서 어디에 둘지 제안 — 문단마다 다르면 나눠서 제안 */
export function propose(text: string, files: FileMeta[] = []): Proposal[] {
  const out: Proposal[] = []
  const clean = text.trim()
  if (clean) {
    const paras = clean.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
    if (paras.length > 1) {
      const each = paras.map(proposeText)
      const targets = new Set(each.flat().map((p) => `${p.item.floor}:${p.item.section}`))
      if (targets.size > 1) out.push(...each.flat())
      else out.push(...proposeText(clean))
    } else out.push(...proposeText(clean))
  }
  for (const f of files) {
    const isDoc = /pdf|presentation|powerpoint|word|msword|officedocument/.test(f.type) || /\.(pdf|pptx?|docx?|hwp)$/i.test(f.name)
    const isImage = f.type.startsWith('image/')
    const [floor, section] = isDoc ? ['2F', 'courses'] : isImage ? ['8F', 'ideas'] : ['4F', 'thoughts']
    out.push({
      id: pid(),
      item: { floor, section, title: f.name, body: '', files: [f], ...(isDoc ? { fields: { kind: '강의 자료' } } : {}), ...(section === 'ideas' ? { pos: { x: 120, y: 120 } } : {}) },
      sure: isDoc || isImage,
      alt: isDoc ? [{ floor: '6F', section: 'resume' }] : [{ floor: '8F', section: 'gallery' }],
      why: isDoc ? '강의 계획서 · 교재 · PPT 같은 문서라서 과목 서가에' : isImage ? '이미지라서 아이디어 보드에' : '파일 종류를 몰라서',
    })
  }
  return out
}

/* ---------- 찾기 ---------- */

const STOP = new Set(['어디', '있어', '있지', '거', '것', '정리한', '정리', '뭐라고', '내가', '요즘', '지난달', '지난주', '했지', '했던', '에서', '관련', '찾아', '줘', '알려'])
const PARTICLE = /(은|는|이|가|을|를|에|에서|의|도|로|으로|와|과|랑|한|했던|했지|이야|야)$/

export function tokens(q: string) {
  return q
    .toLowerCase()
    .split(/[\s,.?!·/]+/)
    .map((w) => (w.length > 2 ? w.replace(PARTICLE, '') : w))
    .filter((w) => w.length >= 2 && !STOP.has(w))
}

const haystack = (it: Item) => [it.title, it.body, it.source, it.group, ...(it.tags ?? []), ...Object.values(it.fields ?? {})].join(' ').toLowerCase()

export interface Found {
  item: Item
  score: number
}

export function search(items: Item[], query: string, withDiary: boolean): Found[] {
  const ts = tokens(query)
  if (!ts.length) return []
  return items
    .filter((it) => withDiary || it.section !== 'diary')
    .map((item) => {
      const h = haystack(item)
      const title = item.title.toLowerCase()
      const s = ts.reduce((n, t) => n + (h.includes(t) ? 1 : 0) + (title.includes(t) ? 1 : 0), 0)
      return { item, score: s }
    })
    .filter((f) => f.score > 0)
    .sort((a, b) => b.score - a.score || b.item.updatedAt.localeCompare(a.item.updatedAt))
    .slice(0, 6)
}

export function answerText(found: Found[]) {
  if (!found.length) return '도서관에서 찾지 못했습니다. 다른 낱말로 물어봐 주세요.'
  const top = found[0].item
  const s = sectionOf(top.floor, top.section)
  return `${floorById(top.floor).id} ${floorById(top.floor).name} ${s?.name ?? ''}에서 찾았어요.${found.length > 1 ? ` 비슷한 곳이 ${found.length - 1}곳 더 있어요.` : ''}`
}

/* ---------- 주간 리캡 ---------- */

/** 그 주 월요일 (YYYY-MM-DD) */
export function weekStart(d: string) {
  const t = new Date(d + 'T00:00:00')
  const day = (t.getDay() + 6) % 7
  t.setDate(t.getDate() - day)
  return localDate(t)
}

export function makeRecap(items: Item[], week: string, withRecords: boolean, withDiary: boolean) {
  const end = new Date(week + 'T00:00:00')
  end.setDate(end.getDate() + 7)
  const endS = localDate(end)
  const inWeek = (it: Item) => {
    const d = (it.date ?? it.createdAt).slice(0, 10)
    return d >= week && d < endS
  }
  const thoughts = items.filter((it) => it.section === 'thoughts' && inWeek(it))
  const records = withRecords ? items.filter((it) => (it.section === 'news' || it.section === 'word' || (withDiary && it.section === 'diary')) && inWeek(it)) : []
  const byField: Record<string, Item[]> = {}
  for (const t of thoughts) (byField[t.group ?? '기타'] ??= []).push(t)
  const words: Record<string, number> = {}
  for (const it of [...thoughts, ...records]) for (const w of new Set(tokens(`${it.title} ${it.body}`))) words[w] = (words[w] ?? 0) + 1
  const repeated = Object.entries(words).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([w]) => w)
  const questions = [...thoughts, ...records].flatMap((it) => (it.body.match(/[^.!?\n]*\?/g) ?? []).map((q) => q.trim())).filter(Boolean).slice(0, 5)

  const lines: string[] = []
  lines.push(`이번 주 생각 ${thoughts.length}개${records.length ? ` · 기록 ${records.length}개` : ''}`)
  lines.push('')
  for (const [field, list] of Object.entries(byField).sort((a, b) => b[1].length - a[1].length)) {
    lines.push(`■ ${field} (${list.length})`)
    for (const it of list.slice(0, 5)) lines.push(`  · ${it.title}`)
  }
  if (repeated.length) lines.push('', `자주 돌아온 낱말: ${repeated.join(', ')}`)
  if (questions.length) lines.push('', '아직 답이 없는 질문 → 다음 주로', ...questions.map((q) => `  ? ${q}`))
  if (!thoughts.length && !records.length) lines.push('이번 주에는 아직 생각 기록이 없어요.')
  return { text: lines.join('\n'), count: thoughts.length + records.length }
}
