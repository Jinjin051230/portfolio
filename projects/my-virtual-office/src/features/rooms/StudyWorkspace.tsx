import { useState } from 'react'
import type { FormEvent } from 'react'
import { uid, useLocalState } from '../../lib/storage'
import type { FileMeta } from '../../lib/storage'
import { DueChip, FileShelf, ItemList, Progress, Section, progressOf } from './common'
import type { Item } from './common'
import GradeCalculator, { computeGrade, letterOf } from './GradeCalculator'
import type { GradeData } from './GradeCalculator'
import { today } from '../../lib/storage'

/* Study Room: 지금 공부하는 과목 → 실라버스 · 과제 · 공부 계획 · 파일 · 현황 */

interface Subject {
  id: string
  name: string
  code: string
  color: string
  status: string
  syllabus: FileMeta[]
  assignments: Item[]
  plan: Item[]
  files: FileMeta[]
  /** Grade Calculator 데이터 */
  grade?: GradeData
  /** 완료해서 Accomplish 방에 올린 날 */
  completedAt?: string
  finalGrade?: string
}

const COLORS = ['#E89BB5', '#B197FC', '#74C0FC', '#63E6BE', '#FFC078', '#FF8787']

export default function StudyWorkspace({ accent, storageKey, gradeCalc = false }: { accent: string; storageKey: string; gradeCalc?: boolean }) {
  const [subjects, setSubjects] = useLocalState<Subject[]>(storageKey, () => [])
  // Grade Calculator 스위치 — 필요한 사람만 켜서 씀
  const [calcOn, setCalcOn] = useLocalState<boolean>(`${storageKey}-gradecalc`, () => false)
  const [showDone, setShowDone] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')

  const add = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    const s: Subject = {
      id: uid(),
      name: name.trim(),
      code: code.trim(),
      color: COLORS[subjects.length % COLORS.length],
      status: '',
      syllabus: [],
      assignments: [],
      plan: [],
      files: [],
    }
    setSubjects([...subjects, s])
    setOpenId(s.id)
    setName('')
    setCode('')
  }
  const update = (id: string, patch: Partial<Subject>) => setSubjects(subjects.map((s) => (s.id === id ? { ...s, ...patch } : s)))

  const active = subjects.filter((s) => !s.completedAt)
  const done = subjects.filter((s) => s.completedAt)
  const upcoming = active
    .flatMap((s) => s.assignments.filter((a) => !a.done && a.due).map((a) => ({ ...a, subject: s })))
    .sort((a, b) => (a.due ?? '').localeCompare(b.due ?? ''))
    .slice(0, 5)

  const open = subjects.find((s) => s.id === openId)

  return (
    <>
      {upcoming.length > 0 && (
        <Section title="다가오는 과제" hint="모든 과목">
          <ul className="ws-upcoming">
            {upcoming.map((a) => (
              <li key={a.id} style={{ ['--c' as string]: a.subject.color }}>
                <b>{a.subject.code || a.subject.name}</b> {a.text}
                {a.due && <DueChip due={a.due} />}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {gradeCalc && (
        <div className="gc-toggle">
          <div>
            <strong>🧮 Grade Calculator</strong>
            <span>항목별 비중과 점수를 넣으면 예상 성적 · 잃은 퍼센트를 계산해요</span>
          </div>
          <button type="button" role="switch" aria-checked={calcOn} className={`ws-switch${calcOn ? ' on' : ''}`} onClick={() => setCalcOn(!calcOn)}>
            <i />
            {calcOn ? '켜짐' : '꺼짐'}
          </button>
        </div>
      )}

      <Section title="지금 공부하는 과목" hint={`${active.length}개`}>
        <div className="ws-cards">
          {active.map((s) => {
            const g = gradeCalc && calcOn && s.grade ? computeGrade(s.grade).current : null
            const p = progressOf([...s.assignments, ...s.plan])
            return (
              <button key={s.id} className={`ws-card${openId === s.id ? ' on' : ''}`} style={{ ['--c' as string]: s.color }} onClick={() => setOpenId(openId === s.id ? null : s.id)}>
                <span className="ws-card-code">{s.code || '과목'}</span>
                <strong>{s.name}</strong>
                <Progress value={p} color={s.color} />
                <small>
                  과제 {s.assignments.filter((a) => a.done).length}/{s.assignments.length} · 계획 {s.plan.filter((a) => a.done).length}/{s.plan.length}
                  {g !== null && ` · 예상 ${letterOf(g)}`}
                </small>
              </button>
            )
          })}
        </div>
        <form onSubmit={add} className="ws-inline-form">
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="코드 (CS 241)" className="ws-short" />
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="과목 / 공부 주제 이름" />
          <button type="submit" style={{ background: accent }}>
            + 과목
          </button>
        </form>
      </Section>

      {done.length > 0 && (
        <Section title="완료한 과목" hint="Accomplish 방에 올라가 있어요">
          <button className="ws-link-btn" onClick={() => setShowDone(!showDone)}>
            {showDone ? '접기' : `${done.length}개 보기`}
          </button>
          {showDone && (
            <ul className="ws-upcoming">
              {done.map((s) => (
                <li key={s.id} style={{ ['--c' as string]: s.color }}>
                  <button className="ws-plain" onClick={() => setOpenId(s.id)}>
                    🏆 <b>{s.code || s.name}</b> {s.code ? s.name : ''} · {s.completedAt}
                    {s.finalGrade && ` · ${s.finalGrade}`}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}

      {open && (
        <div className="ws-detail" style={{ ['--c' as string]: open.color }}>
          <div className="ws-detail-head">
            <h3>
              {open.code && <span>{open.code}</span>} {open.name}
            </h3>
            {open.completedAt ? (
              <button onClick={() => update(open.id, { completedAt: undefined })}>완료 취소</button>
            ) : (
              <button
                style={{ background: accent, color: '#fff' }}
                onClick={() => {
                  const g = open.grade ? computeGrade(open.grade).current : null
                  update(open.id, { completedAt: today(), finalGrade: open.finalGrade || (g !== null ? letterOf(g) : '') })
                  setOpenId(null)
                }}
              >
                🏆 완료 → Accomplish에 올리기
              </button>
            )}
            <button
              className="ws-danger"
              onClick={() => {
                if (confirm(`'${open.name}' 과목을 삭제할까요?`)) {
                  setSubjects(subjects.filter((s) => s.id !== open.id))
                  setOpenId(null)
                }
              }}
            >
              삭제
            </button>
          </div>
          {gradeCalc && calcOn && (
            <Section title="Grade Calculator" hint="비중 % · 받은 점수 / 만점">
              <GradeCalculator data={open.grade ?? { categories: [] }} onChange={(grade) => update(open.id, { grade })} accent={accent} />
            </Section>
          )}
          {open.completedAt && (
            <Section title="최종 성적" hint={`완료 ${open.completedAt}`}>
              <input className="ws-input" value={open.finalGrade ?? ''} placeholder="예: A" onChange={(e) => update(open.id, { finalGrade: e.target.value })} />
            </Section>
          )}
          <Section title="현황">
            <textarea className="ws-textarea" rows={2} value={open.status} placeholder="지금 어디까지 했는지, 어려운 점" onChange={(e) => update(open.id, { status: e.target.value })} />
          </Section>
          <Section title="Syllabus">
            <FileShelf files={open.syllabus} onChange={(f) => update(open.id, { syllabus: f })} label="실라버스 업로드" />
          </Section>
          <Section title="과제" hint="마감일 순">
            <ItemList items={open.assignments} onChange={(a) => update(open.id, { assignments: a })} placeholder="과제 이름" withDue />
          </Section>
          <Section title="공부 계획">
            <ItemList items={open.plan} onChange={(a) => update(open.id, { plan: a })} placeholder="예: 3주차 강의 복습" withDue />
          </Section>
          <Section title="자료 · 노트 파일">
            <FileShelf files={open.files} onChange={(f) => update(open.id, { files: f })} />
          </Section>
        </div>
      )}
    </>
  )
}
