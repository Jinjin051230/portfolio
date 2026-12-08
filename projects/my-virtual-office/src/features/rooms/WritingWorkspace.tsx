import { useState } from 'react'
import type { FormEvent } from 'react'
import { today, uid, useLocalState } from '../../lib/storage'
import type { FileMeta } from '../../lib/storage'
import { DueChip, FileShelf, Section } from './common'

/* Writing Studio: 에세이 제목 하나 → Draft 1, 2, 3… → Final 업로드 + 현재 진행 · 무엇을 썼는지 기록 */

const STAGES = ['아이디어', '개요', '초안', '수정', '최종', '제출'] as const

interface Version {
  id: string
  kind: 'draft' | 'final'
  label: string
  note: string
  date: string
  files: FileMeta[]
}

interface Essay {
  id: string
  title: string
  course: string
  due: string
  stage: number
  status: string
  wordGoal: number | ''
  versions: Version[]
  log: { id: string; date: string; text: string }[]
}

export default function WritingWorkspace({ accent }: { accent: string }) {
  const [essays, setEssays] = useLocalState<Essay[]>('mvo-writing', () => [])
  const [openId, setOpenId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [logText, setLogText] = useState('')
  const [versionNote, setVersionNote] = useState('')

  const add = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    const essay: Essay = { id: uid(), title: title.trim(), course: '', due: '', stage: 0, status: '', wordGoal: '', versions: [], log: [] }
    setEssays([essay, ...essays])
    setOpenId(essay.id)
    setTitle('')
  }
  const update = (id: string, p: Partial<Essay>) => setEssays(essays.map((x) => (x.id === id ? { ...x, ...p } : x)))
  const open = essays.find((e) => e.id === openId)

  const addVersion = (essay: Essay, kind: Version['kind']) => {
    const drafts = essay.versions.filter((v) => v.kind === 'draft').length
    const v: Version = { id: uid(), kind, label: kind === 'final' ? 'Final' : `Draft ${drafts + 1}`, note: versionNote.trim(), date: today(), files: [] }
    update(essay.id, {
      versions: [...essay.versions, v],
      stage: kind === 'final' ? Math.max(essay.stage, 4) : Math.max(essay.stage, drafts === 0 ? 2 : 3),
    })
    setVersionNote('')
  }
  const updateVersion = (essay: Essay, vid: string, p: Partial<Version>) => update(essay.id, { versions: essay.versions.map((v) => (v.id === vid ? { ...v, ...p } : v)) })

  return (
    <>
      <Section title="에세이 · 글" hint={`${essays.length}개`}>
        <div className="ws-cards">
          {essays.map((e) => {
            const last = e.versions[e.versions.length - 1]
            return (
              <button key={e.id} className={`ws-card${openId === e.id ? ' on' : ''}`} style={{ ['--c' as string]: accent }} onClick={() => setOpenId(openId === e.id ? null : e.id)}>
                <span className="ws-card-code">{STAGES[e.stage]}</span>
                <strong>{e.title}</strong>
                <small>
                  {last ? `최근: ${last.label}` : '아직 버전 없음'}
                  {e.due && ` · 마감 ${e.due.slice(5)}`}
                </small>
              </button>
            )
          })}
        </div>
        <form onSubmit={add} className="ws-inline-form">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="에세이 제목 (예: Why Data Science – Personal Statement)" />
          <button type="submit" style={{ background: accent }}>
            + 에세이
          </button>
        </form>
      </Section>

      {open && (
        <div className="ws-detail" style={{ ['--c' as string]: accent }}>
          <div className="ws-detail-head">
            <input className="ws-title-input" value={open.title} onChange={(e) => update(open.id, { title: e.target.value })} aria-label="에세이 제목" />
            <button
              className="ws-danger"
              onClick={() => {
                if (confirm(`'${open.title}'을(를) 삭제할까요?`)) {
                  setEssays(essays.filter((x) => x.id !== open.id))
                  setOpenId(null)
                }
              }}
            >
              삭제
            </button>
          </div>

          <div className="ws-stages">
            {STAGES.map((s, i) => (
              <button key={s} className={i <= open.stage ? 'on' : ''} onClick={() => update(open.id, { stage: i })}>
                {s}
              </button>
            ))}
          </div>

          <div className="ws-inline-form" style={{ marginTop: 0, marginBottom: 14 }}>
            <input value={open.course} placeholder="과목 · 용도 (예: ENGL 102, 인턴 지원)" onChange={(e) => update(open.id, { course: e.target.value })} />
            <input type="date" className="ws-date" value={open.due} onChange={(e) => update(open.id, { due: e.target.value })} title="마감일" />
            {open.due && <DueChip due={open.due} done={open.stage >= 5} />}
          </div>

          <Section title="현재 진행 상황">
            <textarea className="ws-textarea" rows={2} value={open.status} placeholder="지금 어디까지 썼는지, 막힌 부분" onChange={(e) => update(open.id, { status: e.target.value })} />
          </Section>

          <Section title="버전" hint="Draft → Final">
            <ol className="ws-versions">
              {open.versions.map((v) => (
                <li key={v.id} className={v.kind}>
                  <div className="ws-version-head">
                    <span className="ws-kind">{v.label}</span>
                    <time>{v.date}</time>
                    <button className="ws-x" aria-label="버전 삭제" onClick={() => update(open.id, { versions: open.versions.filter((x) => x.id !== v.id) })}>
                      ×
                    </button>
                  </div>
                  <textarea className="ws-textarea" rows={2} value={v.note} placeholder="이 버전에서 바꾼 것 · 받은 피드백" onChange={(e) => updateVersion(open, v.id, { note: e.target.value })} />
                  <FileShelf files={v.files} onChange={(files) => updateVersion(open, v.id, { files })} label={`${v.label} 파일 올리기`} />
                </li>
              ))}
            </ol>
            {open.versions.length === 0 && <p className="ws-empty">아직 올린 버전이 없어요. 첫 Draft를 추가해 보세요.</p>}
            <div className="ws-inline-form">
              <input value={versionNote} onChange={(e) => setVersionNote(e.target.value)} placeholder="버전 메모 (선택)" />
              <button type="button" onClick={() => addVersion(open, 'draft')}>
                + Draft
              </button>
              <button type="button" style={{ background: accent, color: '#fff' }} onClick={() => addVersion(open, 'final')}>
                + Final
              </button>
            </div>
          </Section>

          <Section title="뭐 썼었는지 · 작업 기록">
            <ul className="ws-log">
              {open.log.map((l) => (
                <li key={l.id}>
                  <time>{l.date.slice(5)}</time> {l.text}
                </li>
              ))}
            </ul>
            <form
              className="ws-inline-form"
              onSubmit={(e) => {
                e.preventDefault()
                if (!logText.trim()) return
                update(open.id, { log: [{ id: uid(), date: today(), text: logText.trim() }, ...open.log] })
                setLogText('')
              }}
            >
              <input value={logText} onChange={(e) => setLogText(e.target.value)} placeholder="예: 서론 다시 씀, 2문단 예시 추가 (+350단어)" />
              <button type="submit">기록</button>
            </form>
          </Section>
        </div>
      )}
    </>
  )
}
