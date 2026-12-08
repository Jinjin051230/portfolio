import { useMemo, useState } from 'react'
import { placeLabel } from '../floors'
import { Icon } from '../icons'
import { fmtDate, useLibrary, useNav, useSectionItems, type Item } from '../store'
import { AreaField, AttachButton, Empty, FileChips, TextField, type ViewProps } from './shared'
import { matches, useSelected } from '../util'
import { getFile } from '../../lib/storage'
import { aiSyllabus, useAI, type Syllabus } from '../ai'
import { ClassNotes } from './ClassNotes'
import { generalFiles } from '../classnotes'

/*
 * 목록 창: 1F 최근 항목 · 2F 과목 서가 · 4F 분야별 서가 · 6F 직무 탐색 · 7F 생활 정보 · 7F 해결 기록철
 * 섹션마다 추가 칸만 다름
 */

type FieldDef = { key: string; label: string; type?: string; area?: boolean }

const EXTRA: Record<string, { title: string; fields: FieldDef[]; source?: string; due?: string; group?: string; files?: boolean }> = {
  courses: { title: '과목 이름', group: undefined, fields: [{ key: 'prof', label: '교수님' }, { key: 'term', label: '학기' }, { key: 'weeks', label: '주차 수', type: 'number' }], files: true },
  jobs: { title: '직무', group: '회사', fields: [], source: '공고 원문', due: '마감일' },
  info: { title: '이름 (기기 · 서비스)', group: '종류', fields: [{ key: 'note', label: '메모' }], due: '갱신일' },
  solved: { title: '문제', fields: [{ key: 'symptom', label: '증상', area: true }, { key: 'cause', label: '원인', area: true }, { key: 'steps', label: '해결 단계', area: true }] },
}

export function ListView(p: ViewProps) {
  if (p.section.key === 'recent') return <Recent />
  if (p.section.key === 'fields') return <Fields />
  return <EditableList {...p} />
}

function Recent() {
  const { items } = useLibrary()
  const { go } = useNav()
  const [q, setQ] = useState('')
  const list = useMemo(() => [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).filter((it) => matches(it, q)).slice(0, 60), [items, q])
  return (
    <div className="lw-scroll">
      <input className="lw-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="최근 항목에서 찾기" />
      {!list.length && <Empty>아직 저장한 것이 없어요. 빠른 입력함에 무엇이든 넣어 보세요.</Empty>}
      <ul className="lw-cards">
        {list.map((it) => (
          <li key={it.id}>
            <button className="lw-card" onClick={() => go(it.floor, it.section, it.id)}>
              <b>{it.title}</b>
              <small>{placeLabel(it.floor, it.section)}</small>
              <small>{fmtDate(it.updatedAt)}</small>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** 4F 분야별 서가 — 생각 노트를 분야(아치 하나)별로 */
function Fields() {
  const { items, update } = useLibrary()
  const { go } = useNav()
  const thoughts = items.filter((it) => it.section === 'thoughts')
  const byField = thoughts.reduce<Record<string, Item[]>>((acc, it) => ((acc[it.group ?? '기타'] ??= []).push(it), acc), {})
  const [renaming, setRenaming] = useState<string | null>(null)
  const [name, setName] = useState('')
  if (!thoughts.length) return <Empty>4F 생각 노트에 쓰면 사서가 분야를 나눠 여기 서가에 꽂아요.</Empty>
  return (
    <div className="lw-columns">
      {Object.entries(byField).map(([field, list]) => (
        <section key={field} className="lw-column">
          <header>
            {renaming === field ? (
              <form onSubmit={(e) => {
                e.preventDefault()
                if (name.trim()) list.forEach((it) => update(it.id, { group: name.trim() }))
                setRenaming(null)
              }}>
                <input autoFocus value={name} onChange={(e) => setName(e.target.value)} onBlur={() => setRenaming(null)} />
              </form>
            ) : (
              <b onDoubleClick={() => (setRenaming(field), setName(field))} title="두 번 눌러 이름 바꾸기 (같은 이름이면 합쳐짐)">
                {field}
              </b>
            )}
            <span className="lw-count">{list.length}</span>
          </header>
          {list.map((it) => (
            <button key={it.id} className="lw-card" onClick={() => go('4F', 'thoughts', it.id)}>
              <b>{it.title}</b>
              <small>{fmtDate(it.date ?? it.createdAt)}</small>
            </button>
          ))}
        </section>
      ))}
    </div>
  )
}

function EditableList({ floor, section }: ViewProps) {
  const { add, update, remove } = useLibrary()
  const list = useSectionItems(floor.id, section.key)
  const [cur, setSel] = useSelected(list)
  const [q, setQ] = useState('')
  const ex = EXTRA[section.key] ?? { title: '제목', fields: [] }
  const shown = list.filter((it) => matches(it, q))

  if (cur) {
    const f = (k: string) => cur.fields?.[k] ?? ''
    const setF = (k: string, v: string) => update(cur.id, { fields: { ...cur.fields, [k]: v } })
    return (
      <div className="lw-scroll lw-editor">
        <button className="lw-link" onClick={() => setSel(null)}>
          <Icon name="back" size={14} /> 목록
        </button>
        <TextField label={ex.title} value={cur.title} onChange={(v) => update(cur.id, { title: v })} />
        {ex.group && <TextField label={ex.group} value={cur.group ?? ''} onChange={(v) => update(cur.id, { group: v })} />}
        {ex.due && <TextField label={ex.due} type="date" value={cur.due ?? ''} onChange={(v) => update(cur.id, { due: v })} />}
        {ex.fields.map((d) =>
          d.area ? <AreaField key={d.key} label={d.label} rows={3} value={f(d.key)} onChange={(v) => setF(d.key, v)} /> : <TextField key={d.key} label={d.label} type={d.type} value={f(d.key)} onChange={(v) => setF(d.key, v)} />,
        )}
        {ex.source && <AreaField label={ex.source} rows={5} value={cur.source ?? ''} onChange={(v) => update(cur.id, { source: v })} placeholder="붙여넣기" />}
        <AreaField label={section.key === 'jobs' ? '요구 역량 · 우대 사항 정리' : '메모'} value={cur.body} onChange={(v) => update(cur.id, { body: v })} />
        {(ex.files || cur.files?.length) && (
          <div className="lw-row-files">
            <FileChips files={section.key === 'courses' ? generalFiles(cur) : cur.files} onRemove={(id) => update(cur.id, { files: cur.files?.filter((x) => x.id !== id) })} />
            <AttachButton label={section.key === 'courses' ? '강의 계획서 · 교재 · PPT' : '파일'} onFiles={(fs) => update(cur.id, { files: [...(cur.files ?? []), ...fs] })} />
          </div>
        )}
        {section.key === 'courses' && <SyllabusReader course={cur} />}
        {section.key === 'courses' && <ClassNotes course={cur} />}
        <button className="lw-link danger" onClick={() => (remove(cur.id), setSel(null))}>
          <Icon name="trash" size={14} /> 지우기
        </button>
      </div>
    )
  }

  return (
    <div className="lw-scroll">
      <div className="lw-toolbar">
        <input className="lw-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="찾기" />
        <button className="lw-btn" onClick={() => setSel(add({ floor: floor.id, section: section.key, title: '', body: '' }).id)}>
          <Icon name="plus" size={15} /> 새 항목
        </button>
      </div>
      {!shown.length && <Empty>{list.length ? '찾는 항목이 없어요.' : '아직 비어 있어요. 새 항목을 만들거나 1F 빠른 입력함에 넣어 보세요.'}</Empty>}
      <ul className="lw-cards">
        {shown.map((it) => (
          <li key={it.id}>
            <button className="lw-card" onClick={() => setSel(it.id)}>
              <b>{it.title || '제목 없음'}</b>
              {it.group && <small>{it.group}</small>}
              {it.due && <small>{ex.due} {fmtDate(it.due)}</small>}
              {!!it.files?.length && <small>파일 {it.files.length}개</small>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** 2F 과목 — 강의 계획서를 사서가 읽고 주차별 "수업 전" 노트를 제안 (허락 후 저장) */
function SyllabusReader({ course }: { course: Item }) {
  const ai = useAI()
  const { items, addMany, update } = useLibrary()
  const [state, setState] = useState<{ id: string; plan: Syllabus } | { wait: true } | { error: string } | null>(null)
  // 주차에 올린 자료는 빼고, 계획서처럼 보이는 파일을 앞으로
  const docs = generalFiles(course)
    .filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name) || f.type.startsWith('text/'))
    .sort((a, b) => Number(/syllab|계획/i.test(b.name)) - Number(/syllab|계획/i.test(a.name)) || a.name.localeCompare(b.name, 'ko', { numeric: true }))
  const [pick, setPick] = useState('')
  const name = course.title.trim()
  const have = new Set(items.filter((it) => it.floor === '2F' && it.section === 'before' && it.group === name).map((it) => it.week))

  const read = async (fileId: string) => {
    const meta = docs.find((d) => d.id === fileId)!
    setState({ wait: true })
    const blob = await getFile(meta.id, meta.owner)
    if (!blob) return setState({ error: '파일을 이 기기에서 찾지 못했어요.' })
    const out = await aiSyllabus(blob, meta.name, name)
    if (!out) return setState(null)
    setState('error' in out ? { error: out.error! } : { id: course.id, plan: out.plan })
  }

  if (!ai.on) return <p className="lw-note">수업 전 · 중 · 후 창에서 이 과목과 주차를 골라 공부해요. (AI 사서가 켜지면 강의 계획서에서 주차를 뽑아 드려요)</p>
  if (state && 'plan' in state && state.id === course.id) {
    const weeks = state.plan.weeks.filter((w) => !have.has(w.week))
    return (
      <div className="lw-proposal recap">
        <small className="lw-why">
          사서 제안 — {state.plan.course || name} 계획서에서 {state.plan.weeks.length}주를 찾았어요. 2F 수업 전에 주차별로 이렇게 만들겠습니다{have.size ? ` (이미 있는 주차 ${state.plan.weeks.length - weeks.length}개는 빼고)` : ''}. 만들까요?
        </small>
        <ul className="lw-plan">
          {weeks.map((w) => (
            <li key={w.week}>
              <b>{w.week}주차</b> {w.topic}
              {w.before && <small>{w.before}</small>}
            </li>
          ))}
        </ul>
        <div className="lw-actions">
          <button
            className="lw-btn"
            disabled={!weeks.length || !name}
            onClick={() => {
              addMany(weeks.map((w) => ({ floor: '2F', section: 'before', group: name, week: w.week, title: `${name} ${w.week}주차 · ${w.topic}`, body: w.before })))
              const fx = course.fields ?? {}
              update(course.id, { fields: { ...fx, ...(!fx.prof && state.plan.prof ? { prof: state.plan.prof } : {}), ...(!fx.weeks ? { weeks: String(state.plan.weeks.length) } : {}) } })
              setState(null)
            }}
          >
            만들기 ({weeks.length})
          </button>
          <button className="lw-btn ghost" onClick={() => setState(null)}>
            버리기
          </button>
        </div>
        {!name && <small className="lw-why">먼저 과목 이름을 적어 주세요.</small>}
      </div>
    )
  }
  const waiting = !!state && 'wait' in state
  const chosen = docs.find((d) => d.id === pick) ?? docs[0]
  return (
    <div className="lw-syl">
      <p className="lw-note">
        {state && 'error' in state ? state.error : docs.length ? '사서가 강의 계획서를 읽고 주차별 "수업 전" 개요를 만들어 드려요.' : '강의 계획서(PDF)를 붙이면 사서가 주차별로 나눠 드려요.'}
      </p>
      {docs.length > 0 && docs.length <= 3 && (
        <div className="lw-syl-row">
          {docs.map((d) => (
            <button key={d.id} className="lw-btn small" disabled={waiting} onClick={() => read(d.id)} title={d.name}>
              <span className="lw-ellipsis">{waiting ? '읽는 중…' : `${d.name} 읽기`}</span>
            </button>
          ))}
        </div>
      )}
      {docs.length > 3 && chosen && (
        <div className="lw-syl-row">
          <select className="lw-select" value={chosen.id} onChange={(e) => setPick(e.target.value)} aria-label="강의 계획서 파일 고르기">
            {docs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <button className="lw-btn small" disabled={waiting} onClick={() => read(chosen.id)}>
            {waiting ? '읽는 중…' : '계획서로 읽기'}
          </button>
        </div>
      )}
    </div>
  )
}
