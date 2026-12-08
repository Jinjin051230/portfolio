import { useMemo, useState } from 'react'
import { today } from '../../lib/storage'
import { Icon } from '../icons'
import { aiProject, aiReason, aiResumeItem, useAI, type ProjectPlan, type ResumeItem } from '../ai'
import { fmtDate, useLibrary, useNav, type Item } from '../store'
import { AreaField, AttachButton, Empty, FileChips, TextField, type ViewProps } from './shared'
import { useSelected } from '../util'
import './lab.css'

/*
 * 6F 프로젝트 — 프롬프트 · 계획서를 올리면 사서가 따라갈 수 있는 단계별 계획을 세움 (허락 후 저장)
 * 단계마다 체크하며 진행 → 다 하면(또는 언제든) 이력서 항목으로 정리해 6F 이력서 작업실에 넣음
 * 계획은 fields.plan (JSON), 넣은 이력서는 fields.resumeId
 */

type Step = { t: string; done: boolean }
type Phase = { title: string; weeks: number; deliverable: string; steps: Step[] }
type Plan = { summary: string; goal: string; stack: string[]; phases: Phase[]; risks: string[] }

const readPlan = (it: Item): Plan | null => {
  try {
    return it.fields?.plan ? (JSON.parse(it.fields.plan) as Plan) : null
  } catch {
    return null
  }
}
const toPlan = (p: ProjectPlan): Plan => ({
  summary: p.summary,
  goal: p.goal,
  stack: p.stack,
  risks: p.risks,
  phases: p.phases.map((ph) => ({ title: ph.title, weeks: ph.weeks, deliverable: ph.deliverable, steps: ph.steps.map((t) => ({ t, done: false })) })),
})
const progress = (p: Plan | null) => {
  const all = p?.phases.flatMap((ph) => ph.steps) ?? []
  return { done: all.filter((s) => s.done).length, total: all.length }
}

export function Projects({ floor, section }: ViewProps) {
  const { items, add } = useLibrary()
  const list = useMemo(() => items.filter((it) => it.floor === floor.id && it.section === section.key).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [items, floor.id, section.key])
  const [cur, setSel] = useSelected(list)
  return (
    <div className="lw-split">
      <aside className="lw-side">
        <button className="lw-btn" onClick={() => setSel(add({ floor: floor.id, section: section.key, title: '', body: '', date: today(), fields: {} }).id)}>
          <Icon name="plus" size={15} /> 새 프로젝트
        </button>
        {list.map((it) => {
          const p = progress(readPlan(it))
          return (
            <button key={it.id} className={`lw-side-item ${cur?.id === it.id ? 'on' : ''}`} onClick={() => setSel(it.id)}>
              <b>{it.title || '이름 없는 프로젝트'}</b>
              <small>{p.total ? `${Math.round((p.done / p.total) * 100)}% · ${p.done}/${p.total}단계` : '계획 전'}{it.due ? ` · 마감 ${fmtDate(it.due)}` : ''}</small>
              {p.total > 0 && (
                <span className="pj-mini">
                  <i style={{ width: `${(p.done / p.total) * 100}%` }} />
                </span>
              )}
            </button>
          )
        })}
        {!list.length && <Empty>하고 싶은 프로젝트의 프롬프트나 계획서를 올리면, 사서가 따라갈 수 있는 계획을 세워 줘요.</Empty>}
      </aside>
      {cur ? <Project key={cur.id} it={cur} onGone={() => setSel(null)} /> : <Empty>왼쪽에서 고르거나 새 프로젝트를 만드세요.</Empty>}
    </div>
  )
}

function Project({ it, onGone }: { it: Item; onGone: () => void }) {
  const { update, remove } = useLibrary()
  const ai = useAI()
  const plan = readPlan(it)
  const f = it.fields ?? {}
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<(ProjectPlan & { skipped: string[] }) | null>(null)
  const [msg, setMsg] = useState('')
  const setPlan = (p: Plan) => update(it.id, { fields: { ...it.fields, plan: JSON.stringify(p) } })
  const p = progress(plan)

  const ask = async () => {
    setBusy(true)
    setMsg('')
    const out = await aiProject({ text: it.source ?? '', files: it.files ?? [], deadline: it.due, hours: f.hours })
    setBusy(false)
    if (!out) return setMsg(`계획을 세우지 못했어요 — ${aiReason()}`)
    setDraft(out)
  }
  const accept = () => {
    if (!draft) return
    const next = toPlan(draft)
    update(it.id, { title: it.title.trim() || draft.title, fields: { ...it.fields, plan: JSON.stringify(next) } })
    setDraft(null)
  }

  return (
    <div className="lw-editor lw-scroll pj">
      <div className="lw-editor-top">
        <TextField label="프로젝트 이름" value={it.title} onChange={(v) => update(it.id, { title: v })} placeholder="예: 시간표 추천 웹앱" />
        <TextField label="마감 (선택)" type="date" value={it.due ?? ''} onChange={(v) => update(it.id, { due: v })} />
        <TextField label="일주일에 쓸 시간 (선택)" value={f.hours ?? ''} onChange={(v) => update(it.id, { fields: { ...it.fields, hours: v } })} placeholder="예: 6시간" />
      </div>

      <details className="pj-src" open={!plan}>
        <summary>프롬프트 · 계획서 {it.files?.length ? `· 파일 ${it.files.length}개` : ''}</summary>
        <AreaField value={it.source ?? ''} onChange={(v) => update(it.id, { source: v })} rows={7} placeholder="과제 프롬프트 · 프로젝트 설명 · 계획서를 붙여 넣거나 파일(PDF · 이미지 · txt)을 붙이세요." />
        <div className="lw-row-files">
          <FileChips files={it.files} onRemove={(id) => update(it.id, { files: it.files?.filter((x) => x.id !== id) })} />
          <AttachButton label="계획서 · 프롬프트 파일" onFiles={(fs) => update(it.id, { files: [...(it.files ?? []), ...fs] })} />
        </div>
        <div className="lw-actions">
          {ai.on ? (
            <button className="lw-btn" disabled={busy || (!it.source?.trim() && !it.files?.length)} onClick={ask}>
              <Icon name="librarian" size={15} /> {busy ? '사서가 계획 세우는 중…' : plan ? '계획 다시 세우기' : '사서에게 계획 세우기'}
            </button>
          ) : (
            <small className="lw-note">{aiReason()} — 아래에서 직접 단계를 만들 수도 있어요.</small>
          )}
          {!plan && (
            <button className="lw-btn ghost" onClick={() => setPlan({ summary: '', goal: '', stack: [], risks: [], phases: [{ title: '1단계', weeks: 1, deliverable: '', steps: [] }] })}>
              직접 계획 세우기
            </button>
          )}
          {msg && <small className="lw-note">{msg}</small>}
        </div>
      </details>

      {draft && <PlanDraft d={draft} replacing={!!plan} onAccept={accept} onDrop={() => setDraft(null)} />}

      {plan && (
        <>
          <div className="pj-head">
            {plan.summary && <p>{plan.summary}</p>}
            {plan.goal && (
              <p>
                <b>끝나면</b> {plan.goal}
              </p>
            )}
            {!!plan.stack.length && (
              <div className="lw-chips">
                {plan.stack.map((s) => (
                  <span key={s} className="pj-tag">
                    {s}
                  </span>
                ))}
              </div>
            )}
            <div className="pj-bar" aria-label={`진행 ${p.done}/${p.total}`}>
              <i style={{ width: p.total ? `${(p.done / p.total) * 100}%` : 0 }} />
              <span>
                {p.done}/{p.total} 단계 · {p.total ? Math.round((p.done / p.total) * 100) : 0}%
              </span>
            </div>
          </div>
          <PhaseList plan={plan} onChange={setPlan} />
          {!!plan.risks.length && (
            <div className="pj-risks">
              <b>막히기 쉬운 곳</b>
              <ul>
                {plan.risks.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      <AreaField label="한 일 · 배운 것 · 숫자 메모 (이력서 항목의 근거가 돼요)" value={it.body} onChange={(v) => update(it.id, { body: v })} rows={5} placeholder="예: 사용자 12명 테스트, 로딩 3초 → 0.8초, 배포 링크 …" />

      <ToResume it={it} plan={plan} />

      <div className="lw-actions">
        <span className="lw-saved">자동 저장됨</span>
        <button className="lw-link danger" onClick={() => (remove(it.id), onGone())}>
          <Icon name="trash" size={14} /> 지우기
        </button>
      </div>
    </div>
  )
}

function PlanDraft({ d, replacing, onAccept, onDrop }: { d: ProjectPlan & { skipped: string[] }; replacing: boolean; onAccept: () => void; onDrop: () => void }) {
  return (
    <div className="lw-proposal recap pj-draft">
      <small className="lw-why">
        사서 제안 — {d.reply}
        {replacing && ' (지금 계획과 체크 표시는 이 계획으로 바뀌어요)'}
        {d.skipped.length > 0 && ` · 읽지 못한 파일: ${d.skipped.join(', ')} (PDF 로 바꿔 넣어 주세요)`}
      </small>
      <b className="pj-draft-t">{d.title}</b>
      <p>{d.summary}</p>
      <ol className="pj-phases">
        {d.phases.map((ph, i) => (
          <li key={i}>
            <b>
              {ph.title} <small>· {ph.weeks}주 · 결과물: {ph.deliverable}</small>
            </b>
            <ul>
              {ph.steps.map((s, j) => (
                <li key={j}>{s}</li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <div className="lw-actions">
        <button className="lw-btn" onClick={onAccept}>
          이 계획으로 시작
        </button>
        <button className="lw-btn ghost" onClick={onDrop}>
          버리기
        </button>
      </div>
    </div>
  )
}

function PhaseList({ plan, onChange }: { plan: Plan; onChange: (p: Plan) => void }) {
  const [adding, setAdding] = useState<Record<number, string>>({})
  const setPhase = (i: number, ph: Phase) => onChange({ ...plan, phases: plan.phases.map((x, j) => (j === i ? ph : x)) })
  return (
    <ol className="pj-phases live">
      {plan.phases.map((ph, i) => {
        const done = ph.steps.length > 0 && ph.steps.every((s) => s.done)
        return (
          <li key={i} className={done ? 'done' : ''}>
            <div className="pj-ph-h">
              <input className="pj-ph-title" value={ph.title} onChange={(e) => setPhase(i, { ...ph, title: e.target.value })} aria-label="단계 이름" />
              <small>
                {ph.weeks ? `${ph.weeks}주` : ''} {ph.deliverable && `· 결과물: ${ph.deliverable}`}
              </small>
              {done && <span className="pj-done">완료</span>}
            </div>
            <ul>
              {ph.steps.map((s, j) => (
                <li key={j}>
                  <label className="pj-step">
                    <input type="checkbox" checked={s.done} onChange={() => setPhase(i, { ...ph, steps: ph.steps.map((x, k) => (k === j ? { ...x, done: !x.done } : x)) })} />
                    <span>{s.t}</span>
                  </label>
                  <button className="pj-x" aria-label="단계 빼기" onClick={() => setPhase(i, { ...ph, steps: ph.steps.filter((_, k) => k !== j) })}>
                    ×
                  </button>
                </li>
              ))}
              <li>
                <form
                  className="pj-add"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const t = (adding[i] ?? '').trim()
                    if (!t) return
                    setPhase(i, { ...ph, steps: [...ph.steps, { t, done: false }] })
                    setAdding({ ...adding, [i]: '' })
                  }}
                >
                  <input value={adding[i] ?? ''} onChange={(e) => setAdding({ ...adding, [i]: e.target.value })} placeholder="+ 할 일 추가 (Enter)" />
                </form>
              </li>
            </ul>
          </li>
        )
      })}
      <li className="pj-add-phase">
        <button className="lw-btn ghost small" onClick={() => onChange({ ...plan, phases: [...plan.phases, { title: `${plan.phases.length + 1}단계`, weeks: 1, deliverable: '', steps: [] }] })}>
          <Icon name="plus" size={13} /> 단계 추가
        </button>
      </li>
    </ol>
  )
}

/** 프로젝트 → 이력서 항목 → 6F 이력서 작업실 */
function ToResume({ it, plan }: { it: Item; plan: Plan | null }) {
  const { items, add, update } = useLibrary()
  const { go } = useNav()
  const ai = useAI()
  const resumes = useMemo(() => items.filter((x) => x.floor === '6F' && x.section === 'resume'), [items])
  const [target, setTarget] = useState(() => it.fields?.resumeId && resumes.some((r) => r.id === it.fields?.resumeId) ? it.fields.resumeId : resumes[0]?.id ?? 'new')
  const [lang, setLang] = useState<'ko' | 'en'>('ko')
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<ResumeItem | null>(null)
  const [msg, setMsg] = useState('')
  const linked = resumes.find((r) => r.id === it.fields?.resumeId)

  const record = () => ({
    title: it.title,
    deadline: it.due ?? '',
    started: it.date ?? it.createdAt.slice(0, 10),
    prompt: (it.source ?? '').slice(0, 4000),
    summary: plan?.summary ?? '',
    goal: plan?.goal ?? '',
    stack: plan?.stack ?? [],
    phases: plan?.phases.map((ph) => ({ title: ph.title, deliverable: ph.deliverable, done: ph.steps.filter((s) => s.done).map((s) => s.t), notDone: ph.steps.filter((s) => !s.done).map((s) => s.t) })) ?? [],
    notes: it.body,
  })

  const make = async () => {
    setMsg('')
    const resume = resumes.find((r) => r.id === target)
    if (ai.on) {
      setBusy(true)
      const out = await aiResumeItem(record(), lang, resume?.body)
      setBusy(false)
      if (out) return setDraft(out)
      setMsg(`사서가 정리하지 못해 기본 틀로 만들었어요 — ${aiReason()}`)
    }
    // 기본 틀: 끝낸 단계의 결과물로
    const done = plan?.phases.filter((ph) => ph.steps.length && ph.steps.every((s) => s.done)) ?? []
    setDraft({
      heading: it.title || '프로젝트',
      period: '',
      role: lang === 'en' ? 'Solo project' : '개인 프로젝트',
      bullets: done.length ? done.map((ph) => `${ph.deliverable || ph.title} [결과 · 숫자]`) : ['[무엇을] [어떻게] 만들어 [결과]를 냈다'],
      skills: plan?.stack ?? [],
      missing: [],
      reply: '',
    })
  }

  const text = (d: ResumeItem) => {
    const head = [d.heading, d.role, d.period].filter(Boolean).join(' | ')
    const skills = d.skills.length ? `${lang === 'en' ? 'Skills' : '기술'}: ${d.skills.join(', ')}` : ''
    return [head, ...d.bullets.map((b) => `- ${b}`), skills].filter(Boolean).join('\n')
  }

  const insert = () => {
    if (!draft) return
    const block = text(draft)
    let rid = target
    if (target === 'new') {
      const r = add({ floor: '6F', section: 'resume', title: lang === 'en' ? 'Resume' : '이력서', body: `${lang === 'en' ? '■ Projects' : '■ 프로젝트'}\n${block}\n` })
      rid = r.id
    } else {
      const r = resumes.find((x) => x.id === target)
      if (!r) return
      update(r.id, { body: addToProjects(r.body, block, lang) })
    }
    update(it.id, { fields: { ...it.fields, resumeId: rid } })
    setTarget(rid)
    setDraft(null)
    setMsg('이력서에 넣었어요.')
  }

  return (
    <div className="pj-resume">
      <div className="pj-resume-h">
        <b>
          <Icon name="doc" size={15} /> 이력서에 넣기
        </b>
        {linked && (
          <button className="lw-link" onClick={() => go('6F', 'resume', linked.id)}>
            {linked.title || '이력서'} 열기 ›
          </button>
        )}
      </div>
      <div className="lw-actions">
        <select className="lw-select" value={target} onChange={(e) => setTarget(e.target.value)} aria-label="넣을 이력서">
          {resumes.map((r) => (
            <option key={r.id} value={r.id}>
              {r.title || '제목 없는 이력서'}
            </option>
          ))}
          <option value="new">+ 새 이력서 만들기</option>
        </select>
        <div className="lw-seg small">
          <button className={lang === 'ko' ? 'on' : ''} onClick={() => setLang('ko')}>
            한국어
          </button>
          <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>
            English
          </button>
        </div>
        <button className="lw-btn" disabled={busy} onClick={make}>
          <Icon name="librarian" size={15} /> {busy ? '정리하는 중…' : '이력서 항목 만들기'}
        </button>
      </div>
      {msg && <small className="lw-note">{msg}</small>}
      {draft && (
        <div className="lw-proposal recap">
          <small className="lw-why">{draft.reply || '이렇게 넣겠습니다.'} 고칠 곳은 고친 뒤 넣으세요. [ ] 칸은 직접 채워 주세요.</small>
          <TextField label="제목" value={draft.heading} onChange={(v) => setDraft({ ...draft, heading: v })} />
          <div className="lw-editor-top">
            <TextField label="역할" value={draft.role} onChange={(v) => setDraft({ ...draft, role: v })} />
            <TextField label="기간" value={draft.period} onChange={(v) => setDraft({ ...draft, period: v })} placeholder="2026.09 – 2026.12" />
          </div>
          <AreaField label="내용 (한 줄에 하나)" rows={Math.max(4, draft.bullets.length + 1)} value={draft.bullets.join('\n')} onChange={(v) => setDraft({ ...draft, bullets: v.split('\n') })} />
          <TextField label="기술" value={draft.skills.join(', ')} onChange={(v) => setDraft({ ...draft, skills: v.split(/,\s*/) })} />
          {!!draft.missing.length && <small className="lw-note">더 채우면 좋은 것: {draft.missing.join(' · ')}</small>}
          <div className="lw-actions">
            <button className="lw-btn" onClick={insert}>
              {target === 'new' ? '새 이력서에 넣기' : '이력서에 넣기'}
            </button>
            <button className="lw-btn ghost" onClick={() => setDraft(null)}>
              버리기
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** 이력서 본문의 "■ 프로젝트" 칸 끝에 넣음 (없으면 칸을 만들어 맨 끝에) */
function addToProjects(body: string, block: string, lang: 'ko' | 'en') {
  const lines = body.split('\n')
  const at = lines.findIndex((l) => /^■\s*(프로젝트|projects?)\b/i.test(l.trim()))
  if (at < 0) return `${body.trimEnd()}${body.trim() ? '\n\n' : ''}${lang === 'en' ? '■ Projects' : '■ 프로젝트'}\n${block}\n`
  let end = lines.findIndex((l, i) => i > at && /^■/.test(l.trim()))
  if (end < 0) end = lines.length
  while (end > at + 1 && !lines[end - 1].trim()) end--
  return [...lines.slice(0, end), ...(end > at + 1 ? [''] : []), block, ...lines.slice(end)].join('\n')
}
