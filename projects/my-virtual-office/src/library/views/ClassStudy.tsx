import { useMemo } from 'react'
import type { FileMeta } from '../../lib/storage'
import type { ReviewBook, StudyFormula, StudyProblem, StudyTerm } from '../ai'
import { bookTerms, noteFormulas, noteTerms, uniq, useStudy, weekNote } from '../study'
import { useLibrary, type Item } from '../store'
import { NoteReader } from './NoteReader'
import { ReviewBookView } from './ReviewBook'
import { Flashcards, FormulaCards, ProblemDrill, StudyTabs, TermCards, type StudyTab } from './StudyKit'

/*
 * 2F 수업 노트를 스터디 화면으로
 *   예습 = 용어 카드 (+ 플래시카드 · 개요)
 *   수업 중 노트 = 공식 카드 (+ 노트 · 💬 · 플래시카드)
 *   복습 = 공식 정리 · 챕터별 문제 · 플래시카드 (+ 강의 다시 보기 책)
 *   같은 과목 · 주차의 다른 노트에서 용어 · 공식을 모아 씀
 */

type Kit = {
  section: string
  terms: StudyTerm[]
  formulas: StudyFormula[]
  problems: StudyProblem[]
  book: ReviewBook | null
  files: FileMeta[]
  heading: string
  scope: string
  reader?: (name: string, ds: string) => StudyTab
}

const n = (x: number, unit: string) => `${x}${unit}`

function kitTabs({ section, terms, formulas, problems, book, files, heading, scope, reader }: Kit): StudyTab[] {
  const flash: StudyTab = {
    k: 'flash',
    name: '플래시카드',
    ds: '뒤집어서 외우기',
    ct: n(terms.length + formulas.length, '장'),
    render: () => <Flashcards terms={terms} formulas={formulas} scope={scope} />,
  }
  const termTab: StudyTab = {
    k: 'terms',
    name: '용어',
    ds: '정의 · 쓰임 · 예시 · 팁',
    ct: n(terms.length, '개'),
    render: () => <TermCards terms={terms} />,
  }
  const formulaTab: StudyTab = {
    k: 'formulas',
    name: '공식',
    ds: '기호 · 설명 · 예제 · 주의',
    ct: n(formulas.length, '개'),
    render: () => <FormulaCards formulas={formulas} />,
  }
  const some = (ok: unknown, t: StudyTab) => (ok ? [t] : [])
  if (section === 'before') return [termTab, ...some(terms.length || formulas.length, flash), ...(reader ? [reader('개요', '이번 주 한눈에')] : [])]
  if (section === 'during') return [formulaTab, ...(reader ? [reader('노트 · 💬', '슬라이드 순서 필기')] : []), ...some(terms.length || formulas.length, flash)]
  return [
    ...some(formulas.length, { ...formulaTab, name: '공식 정리' }),
    ...some(problems.length, {
      k: 'problems',
      name: '챕터별 문제',
      ds: '한 문제씩 O/X · 틀린 것만',
      ct: n(problems.length, '문제'),
      render: () => <ProblemDrill problems={problems} scope={scope} />,
    }),
    ...some(terms.length, termTab),
    ...some(terms.length || formulas.length, flash),
    ...some(book, {
      k: 'book',
      name: '강의 다시 보기',
      ds: '슬라이드 · 그림 · Atlas · 퀴즈',
      ct: n(book?.sections.length ?? 0, '칸'),
      render: () => (
        <div className="cn-book doc">
          <ReviewBookView book={book!} files={files} heading={heading} />
        </div>
      ),
    }),
  ]
}

/** 위쪽 기록 (연속 정답 · 최고 기록 · 정답률 · 외운 카드) */
function StudyHead({ problems, cards, scope }: { problems: StudyProblem[]; cards: string[]; scope: string }) {
  const st = useStudy()
  const ids = problems.map((p) => `${scope}:${p.id}`)
  const done = ids.filter((id) => id in st.rec)
  const ok = done.filter((id) => st.rec[id] === 1).length
  let run = 0
  let best = 0
  for (const id of ids) {
    if (st.rec[id] === 1) best = Math.max(best, ++run)
    else if (id in st.rec) run = 0
  }
  const known = cards.filter((c) => st.known.includes(`${scope}:${c}`)).length
  const stats = [
    ...(problems.length
      ? [
          { v: `${run}`, l: '연속 정답', c: 'c1' },
          { v: `${best}`, l: '최고 기록', c: 'c2' },
          {
            v: done.length ? `${Math.round((ok / done.length) * 100)}%` : '–',
            l: `정답률 · ${done.length}/${problems.length}문제`,
            c: 'c3',
          },
        ]
      : []),
    ...(cards.length ? [{ v: `${known}`, l: `외운 카드 · ${cards.length}장`, c: 'c5' }] : []),
  ]
  if (!stats.length) return null
  return (
    <div className="sk sk-stats">
      {stats.map((s) => (
        <div key={s.l} className={`sk-stat ${s.c}`}>
          <b>{s.v}</b>
          <span>{s.l}</span>
        </div>
      ))}
    </div>
  )
}

const cardIds = (terms: StudyTerm[], formulas: StudyFormula[]) => [...terms.map((t) => `t:${t.en}`), ...formulas.map((f) => `f:${f.name}`)]

export function ClassStudy({ it, book, files, onBody }: { it: Item; book: ReviewBook | null; files: FileMeta[]; onBody: (body: string) => void }) {
  const { items } = useLibrary()
  const scope = `${it.group?.trim() ?? ''}:${it.week ?? 0}`
  const before = it.section === 'before' ? it : weekNote(items, it.group, it.week, 'before')
  const during = it.section === 'during' ? it : weekNote(items, it.group, it.week, 'during')
  const own = it.section === 'after' ? it : undefined
  const terms = useMemo(() => uniq([...noteTerms(before), ...noteTerms(own), ...bookTerms(book)], (t) => t.en), [before, own, book])
  const formulas = useMemo(() => uniq([...noteFormulas(during), ...noteFormulas(own), ...(book?.formulas ?? [])], (f) => f.name), [during, own, book])
  const problems = book?.problems ?? []
  const reader = (name: string, ds: string): StudyTab => ({
    k: 'note',
    name,
    ds,
    ct: '💬 댓글 · ★',
    render: () => <NoteReader body={it.body} onChange={onBody} stars={it.section !== 'before'} />,
  })
  const tabs = kitTabs({
    section: it.section ?? 'after',
    terms,
    formulas,
    problems,
    book,
    files,
    heading: it.title,
    scope,
    reader,
  })
  return (
    <>
      <StudyHead problems={problems} cards={cardIds(terms, formulas)} scope={scope} />
      <StudyTabs key={it.id} tabs={tabs} />
    </>
  )
}

/** 저장 전 초안을 스터디 화면 그대로 미리 보기 (기록은 남기지 않는 칸) */
export function DraftStudy({
  stage,
  title,
  book,
  terms,
  formulas,
  files,
}: {
  stage: string
  title: string
  book?: ReviewBook | null
  terms?: StudyTerm[]
  formulas?: StudyFormula[]
  files: FileMeta[]
}) {
  const b = book ?? null
  const ts = uniq([...(terms ?? []), ...bookTerms(b)], (t) => t.en)
  const fs = uniq([...(formulas ?? []), ...(b?.formulas ?? [])], (f) => f.name)
  const tabs = kitTabs({
    section: stage,
    terms: ts,
    formulas: fs,
    problems: b?.problems ?? [],
    book: b,
    files,
    heading: title,
    scope: `draft:${title}`,
  })
  return <StudyTabs key={`${stage}:${title}`} tabs={tabs} />
}
