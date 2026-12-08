import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { localDate, storeFiles, today } from '../../lib/storage'
import { aiPlan, useAI, type PlanOut } from '../ai'
import { Icon } from '../icons'
import { addDays, fmtDate, useLibrary, type Item, type NewItem } from '../store'
import {
  DOW,
  EVENT_KINDS,
  EXAM_RED,
  TASK_ORANGE,
  dowOf,
  dueLabel,
  eventColor,
  eventsOn,
  fmtTime,
  isAssignment,
  isClassItem,
  isDone,
  isEvent,
  isExam,
  isTask,
  kindOf,
  meetingSummary,
  newEvent,
  newTask,
  taskColor,
  toMin,
} from '../planner'

/*
 * 캘린더 — 층 제목을 누르면 열림
 *   1F (life):  모든 일정 · 할 일 — 하루 · 한 주 · 한 달 · 할 일
 *   2F (class): 수업 · 퀴즈 · 시험 · 과제만 — 오늘 · 한 주 · 한 달 · 과제 · 시험, 강의 계획서를 올리면 사서가 수업 시간 · 시험을 넣어 줌
 * 퀴즈 · 시험은 빨강, 과제는 주황
 */

export type PlannerMode = 'life' | 'class'
type View = 'month' | 'week' | 'day' | 'tasks'
type Draft =
  | { kind: 'event'; id?: string; title: string; date: string; start: string; end: string; weekly: boolean; until: string; where: string; group: string; ev: string; on?: string }
  | { kind: 'task'; id?: string; title: string; due: string; task: string; group: string; note: string }

const HOUR = 52
const VIEWS: Record<PlannerMode, [View, string][]> = {
  life: [
    ['day', '일'],
    ['week', '주'],
    ['month', '월간'],
    ['tasks', '할 일'],
  ],
  class: [
    ['day', '오늘'],
    ['week', '한 주'],
    ['month', '한 달'],
    ['tasks', '과제 · 시험'],
  ],
}

/** 그 주 일요일 */
const weekStartOf = (d: string) => addDays(d, -new Date(d + 'T00:00:00').getDay())

export function Planner({ onClose, mode = 'life' }: { onClose: () => void; mode?: PlannerMode }) {
  const { items, add, update, remove } = useLibrary()
  const t = today()
  const cls = mode === 'class'
  const [view, setView] = useState<View>(cls ? 'week' : 'month')
  const [day, setDay] = useState(t)
  const [draft, setDraft] = useState<Draft | null>(null)

  const shown = useMemo(() => (cls ? items.filter(isClassItem) : items), [items, cls])
  const events = useMemo(() => shown.filter(isEvent), [shown])
  const tasks = useMemo(() => shown.filter(isTask), [shown])
  const groups = useMemo(() => [...new Set(items.filter((it) => isEvent(it) || isTask(it)).map((it) => it.group).filter(Boolean) as string[])].sort(), [items])

  const month = day.slice(0, 7)
  const openDay = (d: string) => (setDay(d), setView('day'))
  const shift = (n: number) => {
    if (view === 'day') setDay(addDays(day, n))
    else if (view === 'week') setDay(addDays(day, 7 * n))
    else {
      const d = new Date(month + '-01T00:00:00')
      d.setMonth(d.getMonth() + n)
      setDay(localDate(d))
    }
  }

  const editItem = (it: Item, on?: string) =>
    setDraft(
      isEvent(it)
        ? { kind: 'event', id: it.id, title: it.title, date: it.date ?? t, start: it.fields?.start ?? '', end: it.fields?.end ?? '', weekly: it.fields?.weekly === '1', until: it.fields?.until ?? '', where: it.fields?.where ?? '', group: it.group ?? '', ev: kindOf(it), on }
        : { kind: 'task', id: it.id, title: it.title, due: it.due ?? '', task: kindOf(it) || '할 일', group: it.group ?? '', note: it.body },
    )
  const blankEvent = (date = view === 'month' ? t : day, start = '', ev = cls ? '수업' : ''): Draft => ({
    kind: 'event',
    title: '',
    date,
    start,
    end: start ? `${String(Math.min(23, Number(start.slice(0, 2)) + 1)).padStart(2, '0')}:${start.slice(3)}` : '',
    weekly: ev === '수업',
    until: '',
    where: '',
    group: '',
    ev,
  })
  const blankTask = (): Draft => ({ kind: 'task', title: '', due: view === 'day' ? day : '', task: '과제', group: '', note: '' })

  const toggle = (it: Item) => update(it.id, { status: isDone(it) ? '할 일' : '완료' })

  // Esc: 편집 칸 먼저 닫고, 그다음 캘린더
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      if (draft) setDraft(null)
      else onClose()
    }
    window.addEventListener('keydown', on, true)
    return () => window.removeEventListener('keydown', on, true)
  }, [draft, onClose])

  const ws = weekStartOf(day)
  const title =
    view === 'day' ? (
      <>
        {fmtDate(day)} <small>({dowOf(day)})</small>
      </>
    ) : view === 'week' ? (
      <>
        {fmtDate(ws)} – {Number(addDays(ws, 6).slice(5, 7)) === Number(ws.slice(5, 7)) ? `${Number(addDays(ws, 6).slice(8))}일` : fmtDate(addDays(ws, 6))}
      </>
    ) : view === 'tasks' ? (
      <>{cls ? '과제 · 시험' : '할 일 · 과제'}</>
    ) : (
      <>
        {Number(month.slice(5))}월 <small>{month.slice(0, 4)}</small>
      </>
    )

  return (
    <div className="lib-window-wrap">
      <section className="lib-window lib-planner" role="dialog" aria-label={cls ? '강의실 캘린더' : '캘린더'}>
        <header className="pl-head">
          <span className="lw-ring small">
            <Icon name={cls ? 'books' : 'calendar'} size={22} />
          </span>
          {view !== 'tasks' && (
            <div className="pl-nav">
              <button className="lw-btn ghost small" onClick={() => shift(-1)} aria-label="이전">
                ‹
              </button>
              <button className="lw-btn ghost small" onClick={() => setDay(t)}>
                오늘
              </button>
              <button className="lw-btn ghost small" onClick={() => shift(1)} aria-label="다음">
                ›
              </button>
            </div>
          )}
          <h1 className="pl-title">{title}</h1>
          <div className="lw-seg">
            {VIEWS[mode].map(([v, label]) => (
              <button key={v} className={view === v ? 'on' : ''} onClick={() => (setView(v), v === 'day' && cls && setDay(t))}>
                {label}
              </button>
            ))}
          </div>
          <button className="lw-close" onClick={onClose} aria-label="닫기">
            <Icon name="close" size={18} />
          </button>
        </header>

        <AskBar
          mode={mode}
          items={items}
          onManual={(text) => setDraft(view === 'tasks' ? { ...blankTask(), title: text } : { ...(blankEvent() as Draft & { kind: 'event' }), title: text })}
          onAdded={(firstDate) => firstDate && view !== 'tasks' && setDay(firstDate)}
        />

        <div className="pl-body">
          {cls ? (
            <ClassSide items={items} events={events} tasks={tasks} onOpen={editItem} onToggle={toggle} onNewTask={() => setDraft(blankTask())} onNewExam={() => setDraft(blankEvent(view === 'month' ? t : day, '', '퀴즈'))} />
          ) : (
            <Side items={shown} tasks={tasks} onOpen={editItem} onToggle={toggle} onDay={openDay} />
          )}
          <main className="pl-main">
            {view === 'month' && <Month month={month} items={shown} tasks={tasks} onDay={openDay} onOpen={(it, d) => editItem(it, d)} />}
            {view === 'week' && <Week start={ws} items={shown} tasks={tasks} onDay={openDay} onOpen={(it, d) => editItem(it, d)} onToggle={toggle} onNew={(d, start) => setDraft(blankEvent(d, start))} />}
            {view === 'day' && <Day day={day} items={shown} tasks={tasks} onOpen={(it) => editItem(it, day)} onToggle={toggle} onNew={(start) => setDraft(blankEvent(day, start))} />}
            {view === 'tasks' && <Tasks mode={mode} items={shown} tasks={tasks} onOpen={editItem} onToggle={toggle} onNew={() => setDraft(blankTask())} />}
            {draft && (
              <Editor
                mode={mode}
                draft={draft}
                groups={groups}
                onChange={setDraft}
                onCancel={() => setDraft(null)}
                onSave={(d) => {
                  if (d.kind === 'event') {
                    const it = newEvent({ ...d, kind: d.ev, title: d.title.trim() || (d.ev ? `${d.group} ${d.ev}`.trim() : '새 일정') })
                    const old = d.id ? items.find((x) => x.id === d.id) : undefined
                    // 이 날만 빼기 목록은 유지
                    const fields = old?.fields?.skip ? { ...it.fields, skip: old.fields.skip } : it.fields
                    if (d.id) update(d.id, { title: it.title, date: it.date, fields, group: it.group })
                    else add(it)
                  } else {
                    const it = newTask({ title: d.title.trim() || '새 할 일', due: d.due, kind: d.task, group: d.group, note: d.note })
                    if (d.id) update(d.id, { title: it.title, due: it.due, fields: it.fields, group: it.group, body: it.body })
                    else add(it)
                  }
                  setDraft(null)
                }}
                onRemove={(id) => (remove(id), setDraft(null))}
                onSkip={(id, on) => {
                  const it = items.find((x) => x.id === id)
                  const skip = [...(it?.fields?.skip?.split(',').filter(Boolean) ?? []), on].join(',')
                  update(id, { fields: { ...it?.fields, skip } })
                  setDraft(null)
                }}
              />
            )}
          </main>
        </div>
      </section>
    </div>
  )
}

/* ---------- 위 칸: 직접 추가 · 사서에게 보내기 ---------- */

function AskBar({ mode, items, onManual, onAdded }: { mode: PlannerMode; items: Item[]; onManual: (text: string) => void; onAdded: (firstDate?: string) => void }) {
  const ai = useAI()
  const { addMany, update } = useLibrary()
  const [text, setText] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [plan, setPlan] = useState<(PlanOut & { pick: Set<string> }) | null>(null)
  const [msg, setMsg] = useState('')
  const pickRef = useRef<HTMLInputElement>(null)
  const previews = useMemo(() => files.map((f) => (f.type.startsWith('image/') ? URL.createObjectURL(f) : '')), [files])
  useEffect(() => () => previews.forEach((u) => u && URL.revokeObjectURL(u)), [previews])
  const cls = mode === 'class'

  const addFiles = (list: FileList | File[]) => setFiles((fs) => [...fs, ...Array.from(list).filter((f) => f.type.startsWith('image/') || f.type === 'application/pdf')].slice(0, 6))

  const send = async () => {
    if (!text.trim() && !files.length) return
    if (!ai.on) {
      setMsg('AI 사서가 꺼져 있어서 직접 추가 칸을 열었어요.')
      onManual(text.trim())
      setText('')
      return
    }
    if (files.some((f) => f.size > 20 * 1024 * 1024)) return setMsg('파일이 너무 커요 (20MB 까지).')
    setBusy(true)
    setMsg('')
    const out = await aiPlan(text.trim(), files, items, mode)
    setBusy(false)
    if (!out) return setMsg('사서에게 보내지 못했어요. 직접 추가해 주세요.')
    if (!out.events.length && !out.tasks.length && !out.courses.length) return setMsg(out.reply || '추가할 일정을 찾지 못했어요.')
    setPlan({ ...out, pick: new Set([...out.events.map((_, i) => `e${i}`), ...out.tasks.map((_, i) => `t${i}`), ...out.courses.map((_, i) => `c${i}`)]) })
  }

  const accept = async () => {
    if (!plan) return
    const evs = plan.events.filter((_, i) => plan.pick.has(`e${i}`))
    const tks = plan.tasks.filter((_, i) => plan.pick.has(`t${i}`))
    const crs = plan.courses.filter((_, i) => plan.pick.has(`c${i}`))
    const news: NewItem[] = [...evs.map((e) => newEvent({ ...e, date: e.date || today() })), ...tks.map((k) => newTask(k))]
    // 강의 계획서: 2F 과목 서가에도 과목을 만들고 올린 파일을 붙여 둠 (이미 있으면 파일만 더함)
    if (crs.length) {
      const docs = files.length ? await storeFiles(files) : []
      for (const c of crs) {
        const have = items.find((it) => it.floor === '2F' && it.section === 'courses' && it.title.trim().toLowerCase() === c.name.trim().toLowerCase())
        if (have) update(have.id, { files: [...(have.files ?? []), ...docs.filter((d) => !have.files?.some((f) => f.name === d.name && f.size === d.size))], fields: { ...have.fields, ...(!have.fields?.prof && c.prof ? { prof: c.prof } : {}), ...(!have.fields?.term && c.term ? { term: c.term } : {}) } })
        else news.push({ floor: '2F', section: 'courses', title: c.name, body: '', fields: { ...(c.prof ? { prof: c.prof } : {}), ...(c.term ? { term: c.term } : {}) }, ...(docs.length ? { files: docs } : {}) })
      }
    }
    addMany(news)
    setMsg(`${evs.length ? `일정 ${evs.length}개 ` : ''}${tks.length ? `${cls ? '과제' : '할 일'} ${tks.length}개 ` : ''}${crs.length ? `과목 ${crs.length}개 ` : ''}추가했어요.`)
    onAdded(evs.map((e) => e.date).filter(Boolean).sort()[0])
    setPlan(null)
    setText('')
    setFiles([])
  }

  const flip = (k: string) => plan && setPlan({ ...plan, pick: new Set(plan.pick.has(k) ? [...plan.pick].filter((x) => x !== k) : [...plan.pick, k]) })

  return (
    <div className="pl-ask">
      <form
        className="pl-ask-row"
        onSubmit={(e) => (e.preventDefault(), void send())}
        onPaste={(e) => {
          if (e.clipboardData.files.length) {
            e.preventDefault()
            addFiles(e.clipboardData.files)
          }
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => (e.preventDefault(), addFiles(e.dataTransfer.files))}
      >
        <Icon name="librarian" size={18} />
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            !ai.on
              ? '일정이나 할 일을 적고 Enter (직접 추가)'
              : cls
                ? '강의 계획서(PDF · 캡처)를 올리거나 "CS 332 퀴즈 3 12/10 수업 시간" "HW4 나옴, 12/12 마감"'
                : '사서에게: "다음 주 화 3시 팀플, 금요일까지 CS 332 과제" · 캡처를 붙여 넣어도 돼요'
          }
        />
        <button type="button" className="lw-btn ghost small" onClick={() => pickRef.current?.click()} title={cls ? '강의 계획서 · 공지 캡처 올리기' : '이미지 · PDF 붙이기'}>
          <Icon name="paperclip" size={15} /> {cls && <span className="pl-hide-sm">계획서</span>}
        </button>
        <input ref={pickRef} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => (e.target.files && addFiles(e.target.files), (e.target.value = ''))} />
        <button className="lw-btn small" disabled={busy || (!text.trim() && !files.length)}>
          {busy ? '사서가 읽는 중…' : ai.on ? '사서에게 보내기' : '추가'}
        </button>
        <button type="button" className="lw-btn ghost small" onClick={() => onManual('')} title="직접 추가">
          <Icon name="plus" size={15} />
        </button>
      </form>
      {!!files.length && (
        <div className="pl-files">
          {files.map((f, i) => (
            <span key={i} className="pl-file">
              {previews[i] ? <img src={previews[i]} alt="" /> : <Icon name="doc" size={16} />}
              <small>{f.name}</small>
              <button type="button" onClick={() => setFiles((fs) => fs.filter((_, j) => j !== i))} aria-label="빼기">
                <Icon name="close" size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
      {!ai.on && ai.reason && <small className="lw-note">{ai.reason}</small>}
      {msg && <small className="lw-note">{msg}</small>}
      {plan && (
        <div className="lw-proposal recap pl-plan">
          <small className="lw-why">사서 제안 — {plan.reply}</small>
          <ul>
            {plan.courses.map((c, i) => (
              <li key={`c${i}`}>
                <label>
                  <input type="checkbox" checked={plan.pick.has(`c${i}`)} onChange={() => flip(`c${i}`)} />
                  <span className="pl-kind">과목</span>
                  <b>{c.name}</b>
                  <small>
                    {c.prof}
                    {c.term ? ` · ${c.term}` : ''} · 2F 과목 서가에 계획서와 함께
                  </small>
                </label>
              </li>
            ))}
            {plan.events.map((e, i) => (
              <li key={`e${i}`}>
                <label>
                  <input type="checkbox" checked={plan.pick.has(`e${i}`)} onChange={() => flip(`e${i}`)} />
                  {e.kind ? <KindBadge kind={e.kind} /> : <i style={{ background: '#C9A24A' }} />}
                  <b>{e.title}</b>
                  <small>
                    {e.date ? `${fmtDate(e.date)}(${dowOf(e.date)})` : '날짜 없음'} {e.start ? fmtTime(e.start) : '하루 종일'}
                    {e.end ? `–${fmtTime(e.end)}` : ''}
                    {e.weekly ? ` · 매주${e.until ? ` ${fmtDate(e.until)}까지` : ''}` : ''}
                    {e.where ? ` · ${e.where}` : ''}
                  </small>
                </label>
              </li>
            ))}
            {plan.tasks.map((k, i) => (
              <li key={`t${i}`}>
                <label>
                  <input type="checkbox" checked={plan.pick.has(`t${i}`)} onChange={() => flip(`t${i}`)} />
                  <KindBadge kind={k.kind === '과제' ? '과제' : '할 일'} />
                  <b>{k.title}</b>
                  <small>
                    {k.due ? `${fmtDate(k.due)}까지` : '마감 없음'}
                    {k.group ? ` · ${k.group}` : ''}
                  </small>
                </label>
              </li>
            ))}
          </ul>
          <div className="lw-actions">
            <button className="lw-btn" disabled={!plan.pick.size} onClick={() => void accept()}>
              {plan.pick.size}개 추가
            </button>
            <button className="lw-btn ghost" onClick={() => setPlan(null)}>
              버리기
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function KindBadge({ kind }: { kind: string }) {
  const c = kind === '퀴즈' || kind === '시험' ? EXAM_RED : kind === '과제' ? TASK_ORANGE : undefined
  return (
    <span className="pl-kind" style={c ? { background: c, color: '#fff' } : undefined}>
      {kind}
    </span>
  )
}

/* ---------- 왼쪽: 1F 오늘 ---------- */

function Side({ items, tasks, onOpen, onToggle, onDay }: { items: Item[]; tasks: Item[]; onOpen: (it: Item, on?: string) => void; onToggle: (it: Item) => void; onDay: (d: string) => void }) {
  const t = today()
  const todays = eventsOn(items, t)
  const open = tasks.filter((k) => !isDone(k))
  const todo = open.filter((k) => !k.due || k.due <= t).sort((a, b) => (a.due ?? '9').localeCompare(b.due ?? '9'))
  const soon = open.filter((k) => k.due && k.due > t && k.due <= addDays(t, 14)).sort((a, b) => a.due!.localeCompare(b.due!))
  return (
    <aside className="pl-side">
      <button className="pl-today" onClick={() => onDay(t)}>
        <b>오늘</b> {fmtDate(t)} ({dowOf(t)})
      </button>
      <h3 className="lw-h3">오늘 일정 {todays.length}</h3>
      {todays.length ? (
        <ul className="pl-list">
          {todays.map((e) => (
            <li key={e.id}>
              <EventChip it={e} onClick={() => onOpen(e, t)} />
            </li>
          ))}
        </ul>
      ) : (
        <small className="lw-note">오늘 일정이 없어요.</small>
      )}
      <h3 className="lw-h3">오늘 할 일 {todo.length}</h3>
      <TaskList list={todo} onOpen={onOpen} onToggle={onToggle} empty="오늘 할 일을 다 했어요." />
      <h3 className="lw-h3">다가오는 과제 · 할 일</h3>
      <TaskList list={soon} onOpen={onOpen} onToggle={onToggle} empty="2주 안에 마감이 없어요." />
    </aside>
  )
}

/* ---------- 왼쪽: 2F 수업 · 시험 · 과제 ---------- */

function ClassSide({ items, events, tasks, onOpen, onToggle, onNewTask, onNewExam }: { items: Item[]; events: Item[]; tasks: Item[]; onOpen: (it: Item, on?: string) => void; onToggle: (it: Item) => void; onNewTask: () => void; onNewExam: () => void }) {
  const t = today()
  const classes = events.filter((e) => kindOf(e) === '수업' && (!e.fields?.until || e.fields.until >= t || e.date === t))
  const courses = [...new Set(classes.map((e) => e.group || e.title))].sort()
  const exams = events.filter((e) => isExam(e) && e.date && e.date >= t).sort((a, b) => a.date!.localeCompare(b.date!) || (a.fields?.start ?? '').localeCompare(b.fields?.start ?? ''))
  const hw = tasks.filter((k) => isAssignment(k) && !isDone(k)).sort((a, b) => (a.due ?? '9').localeCompare(b.due ?? '9'))
  const profOf = (name: string) => items.find((it) => it.floor === '2F' && it.section === 'courses' && it.title.toLowerCase().startsWith(name.toLowerCase()))?.fields?.prof
  return (
    <aside className="pl-side">
      <h3 className="lw-h3">내 수업 {courses.length}</h3>
      {courses.length ? (
        <ul className="pl-courses">
          {courses.map((c) => {
            const evs = classes.filter((e) => (e.group || e.title) === c)
            const where = [...new Set(evs.map((e) => e.fields?.where).filter(Boolean))].join(', ')
            const prof = profOf(c)
            return (
              <li key={c} style={{ '--c': eventColor(evs[0]) } as CSSProperties}>
                <button onClick={() => onOpen(evs[0], t)}>
                  <b>{c}</b>
                  <small>{meetingSummary(evs)}</small>
                  {(where || prof) && (
                    <small>
                      {where}
                      {where && prof ? ' · ' : ''}
                      {prof}
                    </small>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <small className="lw-note">위 칸에 강의 계획서를 올리면 사서가 수업 이름 · 시간 · 장소를 넣어 줘요. 직접 넣으려면 +.</small>
      )}
      <h3 className="lw-h3 red">
        다가오는 퀴즈 · 시험 {exams.length}
        <button className="lw-link inline" onClick={onNewExam}>
          + 넣기
        </button>
      </h3>
      {exams.length ? (
        <ul className="pl-list">
          {exams.slice(0, 8).map((e) => (
            <li key={e.id}>
              <button className="pl-exam-row" onClick={() => onOpen(e, e.date)}>
                <KindBadge kind={kindOf(e)} />
                <b>{e.title}</b>
                <small>
                  {fmtDate(e.date)}({dowOf(e.date!)}) {fmtTime(e.fields?.start)} · {dueLabel(e.date).replace(' 마감', '')}
                </small>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <small className="lw-note">공지가 나오면 "+ 넣기"나 위 칸으로 넣어요.</small>
      )}
      <h3 className="lw-h3 orange">
        과제 {hw.length}
        <button className="lw-link inline" onClick={onNewTask}>
          + 넣기
        </button>
      </h3>
      <TaskList list={hw} onOpen={onOpen} onToggle={onToggle} empty="과제가 나오면(release) 여기에 넣어요." />
    </aside>
  )
}

function EventChip({ it, onClick, short }: { it: Item; onClick: () => void; short?: boolean }) {
  const exam = isExam(it)
  return (
    <button className={`pl-ev ${exam ? 'exam' : ''}`} style={{ '--c': eventColor(it) } as CSSProperties} onClick={(e) => (e.stopPropagation(), onClick())} title={it.fields?.where ? `${it.title} · ${it.fields.where}` : it.title}>
      {exam && <span className="pl-ev-tag">{kindOf(it)}</span>}
      <span className="pl-ev-time">{it.fields?.start ? fmtTime(it.fields.start) : '종일'}</span> <b>{it.title}</b>
      {!short && it.fields?.where && <small> · {it.fields.where}</small>}
    </button>
  )
}

function TaskList({ list, onOpen, onToggle, empty }: { list: Item[]; onOpen: (it: Item) => void; onToggle: (it: Item) => void; empty: string }) {
  if (!list.length) return empty ? <small className="lw-note">{empty}</small> : null
  return (
    <ul className="pl-list">
      {list.map((k) => (
        <li key={k.id} className={`pl-task ${isDone(k) ? 'done' : ''} ${isAssignment(k) ? 'hw' : ''}`}>
          <button className={`lw-tick ${isDone(k) ? 'on' : ''}`} onClick={() => onToggle(k)} aria-label={isDone(k) ? '안 한 걸로' : '했어요'}>
            <Icon name="check" size={13} />
          </button>
          <button className="pl-task-main" onClick={() => onOpen(k)}>
            <b>{k.title}</b>
            <small>
              {isAssignment(k) && <KindBadge kind="과제" />}
              {k.group && <span style={{ color: taskColor(k) === TASK_ORANGE ? undefined : taskColor(k) }}>{k.group}</span>}
              {k.due && <span className={k.due < today() && !isDone(k) ? 'late' : ''}>{dueLabel(k.due)}</span>}
            </small>
          </button>
        </li>
      ))}
    </ul>
  )
}

/* ---------- 한 달 ---------- */

function Month({ month, items, tasks, onDay, onOpen }: { month: string; items: Item[]; tasks: Item[]; onDay: (d: string) => void; onOpen: (it: Item, d: string) => void }) {
  const t = today()
  const first = new Date(month + '-01T00:00:00')
  const start = addDays(month + '-01', -first.getDay())
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i))
  const rows = cells[35].slice(0, 7) === month ? 6 : 5
  return (
    <div className="pl-month" style={{ gridTemplateRows: `auto repeat(${rows}, 1fr)` }}>
      {DOW.map((d, i) => (
        <span key={d} className={`pl-dow ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}`}>
          {d}
        </span>
      ))}
      {cells.slice(0, rows * 7).map((d, i) => {
        // 퀴즈 · 시험을 맨 위에
        const evs = eventsOn(items, d).sort((a, b) => Number(isExam(b)) - Number(isExam(a)))
        const due = tasks.filter((k) => k.due === d && !isDone(k))
        const all: ReactNode[] = [
          ...evs.map((e) => <EventChip key={e.id} it={e} short onClick={() => onOpen(e, d)} />),
          ...due.map((k) => <DueChip key={k.id} it={k} onClick={() => onOpen(k, d)} />),
        ]
        return (
          <div key={d} className={`pl-cell ${d.slice(0, 7) !== month ? 'out' : ''} ${d === t ? 'today' : ''}`} onClick={() => onDay(d)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onDay(d)}>
            <span className={`pl-num ${i % 7 === 0 ? 'sun' : i % 7 === 6 ? 'sat' : ''}`}>{d.endsWith('-01') ? `${Number(d.slice(5, 7))}월 1` : Number(d.slice(8))}</span>
            {all.slice(0, 3)}
            {all.length > 3 && <small className="pl-more">+{all.length - 3}개 더</small>}
          </div>
        )
      })}
    </div>
  )
}

function DueChip({ it, onClick }: { it: Item; onClick: () => void }) {
  return (
    <button className={`pl-due ${isAssignment(it) ? 'hw' : ''}`} onClick={(e) => (e.stopPropagation(), onClick())} title={`${it.title} 마감`}>
      {isAssignment(it) ? '📝' : '◻'} {it.title}
    </button>
  )
}

/* ---------- 시간표 (하루 · 한 주 공통) ---------- */

type Laid = { e: Item; s: number; en: number; lane: number; lanes: number }
function layout(timed: Item[]): Laid[] {
  const list = timed.map((e) => {
    const s = toMin(e.fields?.start)
    const en = toMin(e.fields?.end)
    return { e, s, en: Number.isNaN(en) || en <= s ? s + 60 : en, lane: 0, lanes: 1 }
  })
  list.sort((a, b) => a.s - b.s)
  const ends: number[] = []
  for (const x of list) {
    const free = ends.findIndex((end) => end <= x.s)
    x.lane = free === -1 ? ends.length : free
    ends[x.lane] = x.en
  }
  for (const x of list) x.lanes = Math.max(...list.filter((y) => y.s < x.en && x.s < y.en).map((y) => y.lane)) + 1
  return list
}
const isTimed = (e: Item) => !Number.isNaN(toMin(e.fields?.start))
function hourRange(evs: Item[]) {
  const mins = evs.filter(isTimed).flatMap((e) => [toMin(e.fields?.start), toMin(e.fields?.end)].filter((x) => !Number.isNaN(x)))
  return { from: Math.min(8, ...mins.map((m) => Math.floor(m / 60))), to: Math.max(22, ...mins.map((m) => Math.ceil(m / 60))) }
}
function useScrollToNow(ref: React.RefObject<HTMLDivElement | null>, key: string, hasToday: boolean, first: number, from: number) {
  useEffect(() => {
    const now = new Date()
    const target = hasToday ? now.getHours() * 60 + now.getMinutes() - 90 : Number.isFinite(first) ? first - 30 : 9 * 60
    ref.current?.scrollTo({ top: Math.max(0, ((target - from * 60) / 60) * HOUR) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
}

function Block({ x, from, onOpen, left, width }: { x: Laid; from: number; onOpen: () => void; left: string; width: string }) {
  const { e, s, en } = x
  return (
    <button
      className={`pl-block ${isExam(e) ? 'exam' : ''}`}
      style={{ '--c': eventColor(e), top: ((s - from * 60) / 60) * HOUR, height: Math.max(22, ((en - s) / 60) * HOUR - 2), left, width } as CSSProperties}
      onClick={(ev) => (ev.stopPropagation(), onOpen())}
    >
      <b>
        {isExam(e) && <span className="pl-ev-tag">{kindOf(e)}</span>}
        {e.title}
      </b>
      <small>
        {fmtTime(e.fields?.start)}
        {e.fields?.end ? ` – ${fmtTime(e.fields.end)}` : ''}
      </small>
      {e.fields?.where && <small>{e.fields.where}</small>}
    </button>
  )
}

function Hours({ from, to, onPick }: { from: number; to: number; onPick?: (start: string) => void }) {
  return (
    <>
      {Array.from({ length: to - from }, (_, i) => (
        <div key={i} className="pl-hour" style={{ top: i * HOUR, height: HOUR }} onClick={() => onPick?.(`${String(from + i).padStart(2, '0')}:00`)}>
          <span>{fmtTime(`${from + i}:00`).replace(':00', '시')}</span>
        </div>
      ))}
    </>
  )
}

function Day({ day, items, tasks, onOpen, onToggle, onNew }: { day: string; items: Item[]; tasks: Item[]; onOpen: (it: Item) => void; onToggle: (it: Item) => void; onNew: (start: string) => void }) {
  const evs = eventsOn(items, day)
  const timed = evs.filter(isTimed)
  const allDay = evs.filter((e) => !isTimed(e))
  const due = tasks.filter((k) => k.due === day)
  const { from, to } = hourRange(evs)
  const laid = layout(timed)
  const scroller = useRef<HTMLDivElement>(null)
  const now = new Date()
  const nowMin = day === today() ? now.getHours() * 60 + now.getMinutes() : NaN
  useScrollToNow(scroller, day, day === today(), laid.length ? laid[0].s : NaN, from)

  return (
    <div className="pl-day">
      {(!!allDay.length || !!due.length) && (
        <div className="pl-allday">
          <small>하루 종일 · 마감</small>
          {allDay.map((e) => (
            <EventChip key={e.id} it={e} onClick={() => onOpen(e)} />
          ))}
          {due.map((k) => (
            <span key={k.id} className={`pl-due-row ${isDone(k) ? 'done' : ''} ${isAssignment(k) ? 'hw' : ''}`}>
              <button className={`lw-tick ${isDone(k) ? 'on' : ''}`} onClick={() => onToggle(k)} aria-label="했어요">
                <Icon name="check" size={12} />
              </button>
              <button onClick={() => onOpen(k)}>
                {isAssignment(k) ? '과제 · ' : ''}
                {k.title}
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="pl-grid" ref={scroller}>
        <div className="pl-grid-in" style={{ height: (to - from) * HOUR }}>
          <Hours from={from} to={to} onPick={onNew} />
          {laid.map((x) => (
            <Block key={x.e.id} x={x} from={from} onOpen={() => onOpen(x.e)} left={`calc(64px + (100% - 70px) * ${x.lane / x.lanes})`} width={`calc((100% - 70px) / ${x.lanes} - 4px)`} />
          ))}
          {!Number.isNaN(nowMin) && nowMin >= from * 60 && nowMin <= to * 60 && <div className="pl-now" style={{ top: ((nowMin - from * 60) / 60) * HOUR }} />}
        </div>
      </div>
      {!evs.length && !due.length && <small className="lw-note pl-empty-day">이 날은 비어 있어요. 시간 칸을 누르면 그 시각에 일정을 추가해요.</small>}
    </div>
  )
}

function Week({ start, items, tasks, onDay, onOpen, onToggle, onNew }: { start: string; items: Item[]; tasks: Item[]; onDay: (d: string) => void; onOpen: (it: Item, d: string) => void; onToggle: (it: Item) => void; onNew: (d: string, start: string) => void }) {
  const t = today()
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  const per = days.map((d) => ({ d, evs: eventsOn(items, d), due: tasks.filter((k) => k.due === d) }))
  const { from, to } = hourRange(per.flatMap((p) => p.evs))
  const scroller = useRef<HTMLDivElement>(null)
  const firstMin = Math.min(...per.flatMap((p) => p.evs.filter(isTimed).map((e) => toMin(e.fields?.start))))
  useScrollToNow(scroller, start, days.includes(t), firstMin, from)
  const now = new Date()
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const tops = per.some((p) => p.due.length || p.evs.some((e) => !isTimed(e)))

  return (
    <div className="pl-week">
      <div className="pl-week-head">
        <span />
        {per.map(({ d }, i) => (
          <button key={d} className={`pl-week-day ${d === t ? 'today' : ''} ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}`} onClick={() => onDay(d)}>
            <small>{DOW[i]}</small>
            <b>{Number(d.slice(8))}</b>
          </button>
        ))}
      </div>
      {tops && (
        <div className="pl-week-top">
          <small>종일 · 마감</small>
          {per.map(({ d, evs, due }) => (
            <div key={d}>
              {evs
                .filter((e) => !isTimed(e))
                .map((e) => (
                  <EventChip key={e.id} it={e} short onClick={() => onOpen(e, d)} />
                ))}
              {due.map((k) => (
                <span key={k.id} className={`pl-due-row ${isDone(k) ? 'done' : ''} ${isAssignment(k) ? 'hw' : ''}`}>
                  <button className={`lw-tick ${isDone(k) ? 'on' : ''}`} onClick={() => onToggle(k)} aria-label="했어요">
                    <Icon name="check" size={11} />
                  </button>
                  <button onClick={() => onOpen(k, d)}>{k.title}</button>
                </span>
              ))}
            </div>
          ))}
        </div>
      )}
      <div className="pl-grid" ref={scroller}>
        <div className="pl-grid-in" style={{ height: (to - from) * HOUR }}>
          <Hours from={from} to={to} />
          <div className="pl-week-cols">
            {per.map(({ d, evs }) => {
              const laid = layout(evs.filter(isTimed))
              return (
                <div
                  key={d}
                  className={`pl-week-col ${d === t ? 'today' : ''}`}
                  onClick={(e) => {
                    const r = (e.currentTarget as HTMLDivElement).getBoundingClientRect()
                    const h = from + Math.floor((e.clientY - r.top) / HOUR)
                    onNew(d, `${String(Math.min(23, h)).padStart(2, '0')}:00`)
                  }}
                >
                  {laid.map((x) => (
                    <Block key={x.e.id} x={x} from={from} onOpen={() => onOpen(x.e, d)} left={`calc(100% * ${x.lane / x.lanes} + 1px)`} width={`calc(100% / ${x.lanes} - 3px)`} />
                  ))}
                  {d === t && nowMin >= from * 60 && nowMin <= to * 60 && <div className="pl-now in-col" style={{ top: ((nowMin - from * 60) / 60) * HOUR }} />}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

/* ---------- 할 일 · 과제 · 시험 목록 ---------- */

function Tasks({ mode, items, tasks, onOpen, onToggle, onNew }: { mode: PlannerMode; items: Item[]; tasks: Item[]; onOpen: (it: Item, on?: string) => void; onToggle: (it: Item) => void; onNew: () => void }) {
  const t = today()
  const week = addDays(t, 7)
  const open = tasks.filter((k) => !isDone(k)).sort((a, b) => (a.due ?? '9').localeCompare(b.due ?? '9'))
  const done = tasks.filter(isDone).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 15)
  const exams = mode === 'class' ? items.filter((e) => isExam(e) && e.date && e.date >= t).sort((a, b) => a.date!.localeCompare(b.date!)) : []
  const groups: [string, Item[]][] = [
    ['지난 마감', open.filter((k) => k.due && k.due < t)],
    ['오늘', open.filter((k) => k.due === t)],
    ['이번 주', open.filter((k) => k.due && k.due > t && k.due <= week)],
    ['나중', open.filter((k) => k.due && k.due > week)],
    ['마감 없음', open.filter((k) => !k.due)],
  ]
  return (
    <div className="pl-tasks lw-scroll">
      <button className="lw-btn ghost" onClick={onNew}>
        <Icon name="plus" size={15} /> {mode === 'class' ? '과제 넣기' : '할 일 · 과제 추가'}
      </button>
      {!!exams.length && (
        <section>
          <h3 className="lw-h3 red">다가오는 퀴즈 · 시험 {exams.length}</h3>
          <ul className="pl-list">
            {exams.map((e) => (
              <li key={e.id}>
                <button className="pl-exam-row" onClick={() => onOpen(e, e.date)}>
                  <KindBadge kind={kindOf(e)} />
                  <b>{e.title}</b>
                  <small>
                    {fmtDate(e.date)}({dowOf(e.date!)}) {fmtTime(e.fields?.start)}
                    {e.fields?.where ? ` · ${e.fields.where}` : ''} · {dueLabel(e.date).replace(' 마감', '')}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!open.length && <small className="lw-note">{mode === 'class' ? '남은 과제가 없어요.' : '남은 할 일이 없어요.'}</small>}
      {groups.map(([name, list]) =>
        list.length ? (
          <section key={name}>
            <h3 className="lw-h3">
              {name} {list.length}
            </h3>
            <TaskList list={list} onOpen={onOpen} onToggle={onToggle} empty="" />
          </section>
        ) : null,
      )}
      {!!done.length && (
        <details>
          <summary className="lw-h3">완료 {done.length}</summary>
          <TaskList list={done} onOpen={onOpen} onToggle={onToggle} empty="" />
        </details>
      )}
    </div>
  )
}

/* ---------- 직접 추가 · 고치기 ---------- */

function Editor({ mode, draft, groups, onChange, onCancel, onSave, onRemove, onSkip }: { mode: PlannerMode; draft: Draft; groups: string[]; onChange: (d: Draft) => void; onCancel: () => void; onSave: (d: Draft) => void; onRemove: (id: string) => void; onSkip: (id: string, on: string) => void }) {
  const d = draft
  const set = (patch: Partial<Draft>) => onChange({ ...d, ...patch } as Draft)
  const cls = mode === 'class'
  const toEvent = (ev: string): Draft => ({ kind: 'event', title: d.title, date: (d.kind === 'task' && d.due) || (d.kind === 'event' ? d.date : '') || today(), start: d.kind === 'event' ? d.start : '', end: d.kind === 'event' ? d.end : '', weekly: ev === '수업', until: d.kind === 'event' ? d.until : '', where: d.kind === 'event' ? d.where : '', group: d.group, ev })
  // 고르는 칸: 2F 는 수업 · 퀴즈 · 시험 · 과제, 1F 는 일정 · 할 일
  const picks: [string, () => void, boolean][] = cls
    ? [
        ['수업', () => onChange(d.kind === 'event' ? { ...d, ev: '수업', weekly: true } : toEvent('수업')), d.kind === 'event' && d.ev === '수업'],
        ['퀴즈', () => onChange(d.kind === 'event' ? { ...d, ev: '퀴즈', weekly: false } : toEvent('퀴즈')), d.kind === 'event' && d.ev === '퀴즈'],
        ['시험', () => onChange(d.kind === 'event' ? { ...d, ev: '시험', weekly: false } : toEvent('시험')), d.kind === 'event' && d.ev === '시험'],
        ['과제', () => d.kind !== 'task' && onChange({ kind: 'task', title: d.title, due: d.date, task: '과제', group: d.group, note: '' }), d.kind === 'task'],
      ]
    : [
        ['일정', () => d.kind !== 'event' && onChange(toEvent('')), d.kind === 'event'],
        ['할 일 · 과제', () => d.kind !== 'task' && onChange({ kind: 'task', title: d.title, due: d.date, task: '과제', group: d.group, note: '' }), d.kind === 'task'],
      ]
  const red = d.kind === 'event' && (d.ev === '퀴즈' || d.ev === '시험')
  return (
    <form className={`pl-editor ${red ? 'exam' : d.kind === 'task' && d.task === '과제' ? 'hw' : ''}`} onSubmit={(e) => (e.preventDefault(), onSave(d))}>
      {!d.id && (
        <div className="lw-seg">
          {picks.map(([label, fn, on]) => (
            <button type="button" key={label} className={on ? 'on' : ''} onClick={fn}>
              {label}
            </button>
          ))}
        </div>
      )}
      <label className="lw-field">
        <span>{d.kind === 'event' ? (d.ev === '수업' ? '수업 이름' : d.ev ? `${d.ev} 이름` : '일정') : d.task === '과제' ? '과제' : '할 일'}</span>
        <input
          autoFocus
          value={d.title}
          onChange={(e) => set({ title: e.target.value })}
          placeholder={d.kind === 'event' ? (d.ev === '수업' ? 'CS 332' : d.ev ? `CS 332 ${d.ev === '시험' ? '중간고사' : '퀴즈 3'}` : '팀플 회의') : 'CS 332 HW4'}
        />
      </label>
      {d.kind === 'event' ? (
        <>
          {!cls && (
            <div className="lw-field">
              <span>종류</span>
              <div className="lw-seg small">
                {['', ...EVENT_KINDS].map((k) => (
                  <button type="button" key={k || 'none'} className={d.ev === k ? 'on' : ''} onClick={() => set({ ev: k })}>
                    {k || '일반'}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="pl-row">
            <label className="lw-field">
              <span>{d.weekly ? '첫 수업 날' : '날짜'}</span>
              <input type="date" value={d.date} onChange={(e) => set({ date: e.target.value })} />
            </label>
            <label className="lw-field">
              <span>시작</span>
              <input type="time" value={d.start} onChange={(e) => set({ start: e.target.value })} />
            </label>
            <label className="lw-field">
              <span>끝</span>
              <input type="time" value={d.end} onChange={(e) => set({ end: e.target.value })} />
            </label>
          </div>
          <div className="pl-row">
            <label className="pl-check">
              <input type="checkbox" checked={d.weekly} onChange={(e) => set({ weekly: e.target.checked })} /> 매주 {dowOf(d.date)}요일 반복
            </label>
            {d.weekly && (
              <label className="lw-field">
                <span>언제까지 (학기 끝)</span>
                <input type="date" value={d.until} onChange={(e) => set({ until: e.target.value })} />
              </label>
            )}
          </div>
          {d.weekly && !d.id && <small className="lw-note">다른 요일에도 수업이 있으면 저장한 뒤 그 요일로 하나 더 넣어요.</small>}
          <div className="pl-row">
            <label className="lw-field">
              <span>장소 (강의실)</span>
              <input value={d.where} onChange={(e) => set({ where: e.target.value })} placeholder="SCI 210" />
            </label>
            <GroupField value={d.group} groups={groups} onChange={(g) => set({ group: g })} />
          </div>
        </>
      ) : (
        <>
          <div className="pl-row">
            <label className="lw-field">
              <span>마감</span>
              <input type="date" value={d.due} onChange={(e) => set({ due: e.target.value })} />
            </label>
            {!cls && (
              <div className="lw-field">
                <span>종류</span>
                <div className="lw-seg small">
                  {['과제', '할 일'].map((k) => (
                    <button type="button" key={k} className={d.task === k ? 'on' : ''} onClick={() => set({ task: k })}>
                      {k}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <GroupField value={d.group} groups={groups} onChange={(g) => set({ group: g })} />
          </div>
          <label className="lw-field">
            <span>메모 (링크 · 제출 방법)</span>
            <textarea rows={2} value={d.note} onChange={(e) => set({ note: e.target.value })} />
          </label>
        </>
      )}
      <div className="lw-actions">
        <button className="lw-btn">{d.id ? '저장' : '추가'}</button>
        <button type="button" className="lw-btn ghost" onClick={onCancel}>
          취소
        </button>
        {d.id && d.kind === 'event' && d.weekly && d.on && d.on !== d.date && (
          <button type="button" className="lw-link" onClick={() => onSkip(d.id!, d.on!)}>
            {fmtDate(d.on)}만 빼기 (휴강)
          </button>
        )}
        {d.id && (
          <button type="button" className="lw-link danger" onClick={() => onRemove(d.id!)}>
            <Icon name="trash" size={14} /> {d.kind === 'event' && d.weekly ? '반복 전체 지우기' : '지우기'}
          </button>
        )}
      </div>
    </form>
  )
}

function GroupField({ value, groups, onChange }: { value: string; groups: string[]; onChange: (v: string) => void }) {
  return (
    <label className="lw-field">
      <span>과목 · 묶음</span>
      <input list="pl-groups" value={value} onChange={(e) => onChange(e.target.value)} placeholder="CS 332" />
      <datalist id="pl-groups">
        {groups.map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>
    </label>
  )
}
