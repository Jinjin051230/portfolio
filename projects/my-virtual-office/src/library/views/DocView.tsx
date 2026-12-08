import { useMemo, useState } from 'react'
import { today } from '../../lib/storage'
import { Icon } from '../icons'
import { guessField } from '../librarian'
import { fmtDate, useLibrary, useSectionItems, type Item } from '../store'
import { AreaField, Empty, TextField, type ViewProps } from './shared'
import { ResumeDocs } from './ResumeDocs'
import { TEMPLATE } from '../classnotes'
import { ClassMaker } from './ClassNotes'
import { NoteReader } from './NoteReader'
import { ClassStudy } from './ClassStudy'
import { formulasText, hasStudy, readPack, termsText, weekNote } from '../study'
import { parseBook, reviewText } from '../ai'
import { matches, useSelected } from '../util'

/*
 * 문서 창: 2F 수업 전 · 중 · 후 · 3F 써보기 · 4F 생각 노트 · 5F 일기 · 뉴스 생각 · 말씀 묵상 · 6F 이력서 작업실
 * 왼쪽 목록 │ 오른쪽 쓰기. 직접 쓴 것은 바로 저장.
 */

const CLASS = new Set(['before', 'during', 'after'])
const TWO_COL = new Set(['news', 'word'])
const DATED = new Set(['diary', 'news', 'word', 'thoughts'])
const RESUME_TEMPLATE = '이름\n이메일 · 전화 · 포트폴리오 링크\n\n■ 학력\n\n■ 경험\n\n■ 프로젝트\n\n■ 기술\n'


const PLACEHOLDER: Record<string, string> = {
  during: '빠르게 필기하세요. 모르는 것은 줄 앞에 ★ (→ 시험 준비에 모임). 슬라이드 번호는 [p12] 처럼. 내 댓글은 줄 앞에 💬',
  write: '단어를 넣어 내 문장을 써 보세요.',
  thoughts: '형식 없이 떠오르는 대로.',
  diary: '오늘 한 일 · 느낀 점',
  news: '이 뉴스에 대한 내 생각',
  word: '묵상 · 적용',
  resume: '이력서 · 자기소개서 본문',
}

export function DocView({ floor, section }: ViewProps) {
  const { items, add, update, remove } = useLibrary()
  const list = useSectionItems(floor.id, section.key)
  const [cur, setSel] = useSelected(list)
  const [q, setQ] = useState('')
  const k = section.key
  const courses = useMemo(() => items.filter((it) => it.section === 'courses').map((c) => c.title).filter(Boolean), [items])
  const [course, setCourse] = useState<string>('')
  const shown = list.filter((it) => matches(it, q) && (!CLASS.has(k) || !course || it.group === course))

  const create = () => {
    const base = { floor: floor.id, section: k, title: '', body: TEMPLATE[k] ?? (k === 'resume' ? RESUME_TEMPLATE : '') }
    const extra: Partial<Item> = {}
    if (DATED.has(k)) extra.date = today()
    if (k === 'diary') extra.title = `${fmtDate(today())} 일기`
    if (CLASS.has(k)) {
      extra.group = course || courses[0] || ''
      const weeks = list.filter((it) => it.group === extra.group).map((it) => it.week ?? 0)
      extra.week = (weeks.length ? Math.max(...weeks) : 0) + 1
      extra.title = `${extra.group || '과목'} ${extra.week}주차`
    }
    setSel(add({ ...base, ...extra }).id)
  }

  return (
    <div className="lw-split">
      <aside className="lw-side">
        <button className="lw-btn" onClick={create}>
          <Icon name="plus" size={15} /> 새로 쓰기
        </button>
        {CLASS.has(k) && (
          <select className="lw-select" value={course} onChange={(e) => setCourse(e.target.value)}>
            <option value="">모든 과목</option>
            {courses.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        )}
        <input className="lw-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="찾기" />
        {shown.map((it) => (
          <button key={it.id} className={`lw-side-item ${cur?.id === it.id ? 'on' : ''}`} onClick={() => setSel(it.id)}>
            <b>{it.title || '제목 없음'}</b>
            <small>
              {it.group && !CLASS.has(k) ? `${it.group} · ` : ''}
              {fmtDate(it.date ?? it.updatedAt)}
            </small>
          </button>
        ))}
        {!list.length && <Empty>{CLASS.has(k) && !courses.length ? '먼저 2F 과목 서가에 과목을 만들면 과목별로 묶여요.' : '아직 비어 있어요.'}</Empty>}
      </aside>
      {cur ? <Editor key={cur.id} it={cur} courses={courses} onUpdate={(p) => update(cur.id, p)} onRemove={() => (remove(cur.id), setSel(null))} /> : <Empty>왼쪽에서 고르거나 새로 쓰세요.</Empty>}
    </div>
  )
}

function Editor({ it, courses, onUpdate, onRemove }: { it: Item; courses: string[]; onUpdate: (p: Partial<Item>) => void; onRemove: () => void }) {
  const { items, review } = useLibrary()
  const k = it.section
  const suggested = k === 'thoughts' ? guessField(`${it.title} ${it.body}`) : null
  const [showVersions, setShowVersions] = useState(false)
  // 2F 노트: 칸(■)이 있으면 읽기 · 댓글 화면부터
  const [mode, setMode] = useState<'read' | 'edit'>(() => (CLASS.has(k) && (it.body.includes('■') || !!it.fields?.review || !!it.fields?.terms || !!it.fields?.formulas) ? 'read' : 'edit'))
  const book = useMemo(() => (k === 'after' ? parseBook(it.fields?.review) : null), [k, it.fields?.review])
  const course = items.find((c) => c.floor === '2F' && c.section === 'courses' && c.title.trim() === it.group?.trim())
  const study = CLASS.has(k) && hasStudy(it, book)
  const bookFiles = [...(it.files ?? []), ...(course?.files ?? []).filter((f) => !it.files?.some((x) => x.id === f.id))]
  const todaySaved = k === 'diary' ? items.filter((x) => x.createdAt.slice(0, 10) === (it.date ?? today()) && x.section !== 'diary') : []

  return (
    <div className="lw-editor lw-scroll">
      <div className="lw-editor-top">
        <TextField label="제목" value={it.title} onChange={(v) => onUpdate({ title: v })} />
        {DATED.has(k) && <TextField label="날짜" type="date" value={it.date ?? ''} onChange={(v) => onUpdate({ date: v })} />}
        {CLASS.has(k) && (
          <>
            <label className="lw-field">
              <span>과목</span>
              <input list="lw-courses" value={it.group ?? ''} onChange={(e) => onUpdate({ group: e.target.value })} />
              <datalist id="lw-courses">
                {courses.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>
            <TextField label="주차" type="number" value={String(it.week ?? '')} onChange={(v) => onUpdate({ week: Number(v) || undefined })} />
          </>
        )}
        {k === 'thoughts' && (
          <label className="lw-field">
            <span>분야</span>
            <input value={it.group ?? ''} onChange={(e) => onUpdate({ group: e.target.value })} placeholder="기술 · AI, 신앙, 진로 …" />
          </label>
        )}
      </div>
      {suggested && suggested !== it.group && suggested !== '기타' && (
        <div className="lw-suggest">
          사서 제안: 분야를 <b>{suggested}</b>(으)로? <button className="lw-btn small" onClick={() => onUpdate({ group: suggested })}>적용</button>
        </div>
      )}
      {k === 'resume' && <ResumeDocs it={it} />}
      {TWO_COL.has(k) ? (
        <div className="lw-two">
          <AreaField label={k === 'news' ? '뉴스 원문' : '말씀 본문'} value={it.source ?? ''} onChange={(v) => onUpdate({ source: v })} placeholder="붙여넣기" rows={14} />
          <AreaField label="내 생각" value={it.body} onChange={(v) => onUpdate({ body: v })} placeholder={PLACEHOLDER[k]} rows={14} />
        </div>
      ) : (
        <>
          {CLASS.has(k) && (
            <div className="nr-mode">
              <div className="lw-seg small">
                <button className={mode === 'read' ? 'on' : ''} onClick={() => setMode('read')}>
                  {study ? '스터디' : k === 'before' ? '개요 보기' : '노트 · 💬 댓글'}
                </button>
                <button className={mode === 'edit' ? 'on' : ''} onClick={() => setMode('edit')}>
                  원문 편집
                </button>
              </div>
            </div>
          )}
          {study && mode === 'read' ? (
            <ClassStudy it={it} book={book} files={bookFiles} onBody={(v) => onUpdate({ body: v })} />
          ) : CLASS.has(k) && mode === 'read' ? (
            <NoteReader body={it.body} onChange={(v) => onUpdate({ body: v })} stars={k !== 'before'} />
          ) : (
            <AreaField value={it.body} onChange={(v) => onUpdate({ body: v })} placeholder={PLACEHOLDER[k]} rows={16} />
          )}
        </>
      )}
      {k === 'during' && <AfterFromDuring it={it} />}
      {k === 'after' && !book && <AfterFromDuring it={it} empty />}
      {CLASS.has(k) && <StudyImport it={it} />}
      {k === 'diary' && !!todaySaved.length && (
        <div className="lw-suggest col">
          <span>이날 도서관에 남긴 것 — 눌러서 일기에 넣기</span>
          <div className="lw-chips">
            {todaySaved.slice(0, 8).map((x) => (
              <button key={x.id} className="lw-chip" onClick={() => onUpdate({ body: `${it.body}${it.body ? '\n' : ''}· ${x.title}` })}>
                + {x.title}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="lw-actions">
        {k === 'resume' && (
          <>
            <button className="lw-btn" onClick={() => onUpdate({ versions: [...(it.versions ?? []), { at: new Date().toISOString(), body: it.body }] })}>
              버전 저장 ({it.versions?.length ?? 0})
            </button>
            {!!it.versions?.length && (
              <button className="lw-btn ghost" onClick={() => setShowVersions((v) => !v)}>
                버전 보기
              </button>
            )}
          </>
        )}
        {(CLASS.has(k) || k === 'write') && (
          <button className="lw-btn ghost" onClick={() => review(it.id, '모름')} title="1F 오늘 복습에 올라가요">
            {it.review ? `복습 예정 ${fmtDate(it.review.next)}` : '복습에 올리기'}
          </button>
        )}
        <span className="lw-saved">자동 저장됨</span>
        <button className="lw-link danger" onClick={onRemove}>
          <Icon name="trash" size={14} /> 지우기
        </button>
      </div>
      {showVersions && (
        <ol className="lw-versions">
          {[...(it.versions ?? [])].reverse().map((v) => (
            <li key={v.at}>
              <small>{new Date(v.at).toLocaleString()}</small>
              <pre>{v.body}</pre>
              <button className="lw-btn small ghost" onClick={() => onUpdate({ body: v.body })}>
                이 버전으로 되돌리기
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

/** 수업 중 노트 → 이 노트와 그 주 자료로 복습 만들기 · 비어 있는 복습 → 강의 자료로 다시 만들기 */
function AfterFromDuring({ it, empty }: { it: Item; empty?: boolean }) {
  const { items } = useLibrary()
  const course = items.find((c) => c.floor === '2F' && c.section === 'courses' && c.title.trim() === it.group?.trim())
  if (!course || !it.week) return <p className="lw-note">과목과 주차를 정하면 {empty ? '강의 자료로 이 복습을 채울' : '이 노트로 복습을 만들'} 수 있어요.</p>
  return (
    <>
      {empty && <p className="lw-note">이 복습은 아직 틀만 있어요. 아래 "다시 만들기"를 누르면 사서가 그 주 강의 자료(PPT)를 슬라이드 순서대로 다시 구성해요. 내용은 영어 원문, 부가 설명은 한국어로 쓰고, 용어는 영어 그대로 둬요.</p>}
      <ClassMaker course={course} week={it.week} stages={['after']} />
    </>
  )
}

/**
 * Claude(채팅)가 만들어 준 스터디 파일(.json)을 그 주 노트에 넣기
 *   { terms, formulas, book } → 예습(용어) · 수업 중 노트(공식) · 복습(문제 · 강의 다시 보기)
 *   복습 책 파일 하나만 있어도 됨 — 바꾸기 전에 무엇을 넣는지 한 번 물어봄
 */
function StudyImport({ it }: { it: Item }) {
  const { items, add, update } = useLibrary()
  const [msg, setMsg] = useState('')
  const pick = async (f: File | undefined) => {
    if (!f) return
    let raw: unknown
    try {
      raw = JSON.parse(await f.text())
    } catch {
      return setMsg('파일을 읽지 못했어요 (.json 이어야 해요).')
    }
    const pack = readPack(raw)
    if (!pack) return setMsg('스터디 파일이 아니에요 (terms · formulas · book 중 하나가 있어야 해요).')
    const { book, terms, formulas } = pack
    const group = it.group?.trim()
    const week = it.week
    const own = (s: string) => (s === it.section ? it : weekNote(items, group, week, s))
    if (!group || !week) {
      const mine = it.section === 'before' ? terms.length : it.section === 'during' ? formulas.length : book
      if (!mine) return setMsg('과목과 주차를 먼저 정하면 그 주의 예습 · 수업 중 노트 · 복습에 나눠 넣을 수 있어요.')
    }
    const plan = [terms.length && `예습 ← 용어 ${terms.length}`, formulas.length && `수업 중 노트 ← 공식 ${formulas.length}`, book && `복습 ← 문제 ${book.problems?.length ?? 0} · 슬라이드 ${book.sections.length}칸`].filter(Boolean)
    if (!window.confirm(`“${f.name}”을 ${group ?? ''} ${week ?? ''}주차 노트에 넣을까요?\n\n${plan.join('\n')}\n\n(없는 노트는 새로 만들고, 있는 노트는 이 내용으로 바꿔요)`)) return
    const put = (section: string, title: string, body: string, fields: Record<string, string>) => {
      const had = own(section)
      if (had) update(had.id, { fields: { ...had.fields, ...fields }, ...(section === 'after' || !had.body.trim() ? { body, title: had.title || title } : {}) })
      else if (group && week) add({ floor: '2F', section, group, week, title, body, fields: { gen: '1', ...fields } })
    }
    if (terms.length) put('before', `${group} ${week}주차 · 예습`, termsText(terms), { terms: JSON.stringify(terms) })
    if (formulas.length) put('during', `${group} ${week}주차 · 수업 중 노트`, formulasText(formulas), { formulas: JSON.stringify(formulas) })
    if (book) {
      const had = own('after')
      const fields = { review: JSON.stringify(book) }
      if (had) update(had.id, { title: book.title || had.title, body: reviewText(book), fields: { ...had.fields, gen: '1', ...fields } })
      else if (group && week) add({ floor: '2F', section: 'after', group, week, title: book.title || `${group} ${week}주차 · 복습`, body: reviewText(book), fields: { gen: '1', ...fields } })
    }
    setMsg(`넣었어요 — ${plan.join(' · ')}.`)
  }
  return (
    <div className="lw-suggest">
      <label className="lw-btn small ghost">
        스터디 파일 불러오기 (.json)
        <input type="file" accept=".json,application/json" hidden onChange={(e) => void pick(e.target.files?.[0]).finally(() => (e.target.value = ''))} />
      </label>
      <small>{msg || 'Claude 채팅에서 만든 주차 스터디 파일 — 용어 · 공식 · 문제를 예습 · 수업 중 노트 · 복습에 나눠 넣어요.'}</small>
    </div>
  )
}
