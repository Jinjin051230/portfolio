import { useEffect, useState } from 'react'
import { aiClassNote, aiReason, aiReview, reviewText, useAI, type ClassStage } from '../ai'
import { classNote, DURING_SKELETON, generalFiles, STAGES, TEMPLATE, weekCount, weekFiles, weekMap, weekTopic } from '../classnotes'
import { Icon } from '../icons'
import { jobKey, patchJob, runJob, useJob, useWantWeek, useWeekJobState, watchJob, withObj, type Draft } from '../jobs'
import { useLibrary, useNav, type Item } from '../store'
import { AttachButton, FileChips } from './shared'
import { NoteReader } from './NoteReader'
import { DraftStudy } from './ClassStudy'
import { bundledPack, formulasText, hasKorean, termsText } from '../study'
import { slideBook } from '../slides'

/*
 * 2F 과목 서가 → 주차별 자료 · 노트
 *   자료(슬라이드 · 읽기 자료)를 주차에 올리면 사서가 계획서에 맞춰
 *   예습 → 수업 중 노트 틀 → (내 필기를 보고) 복습 을 만들어 줌. 저장은 허락받은 뒤.
 */

export function ClassNotes({ course }: { course: Item }) {
  // 알림의 "보기"로 오면 그 주차를 펼침 (key 로 새로 그림)
  const want = useWantWeek(course.id)
  return <WeekNotes key={want?.seq ?? 0} course={course} start={want?.week} />
}

function WeekNotes({ course, start }: { course: Item; start?: number }) {
  const { items, update } = useLibrary()
  const jobState = useWeekJobState(course.id)
  const name = course.title.trim()
  const n = weekCount(items, course)
  const map = weekMap(course)
  const has = (w: number) => Object.values(map).includes(w) || STAGES.some((s) => classNote(items, name, w, s.key))
  const [week, setWeek] = useState(() => {
    if (start) return start
    let last = 0
    for (let w = 1; w <= n; w++) if (has(w)) last = w
    return last || 1
  })
  const files = weekFiles(course, week)
  const loose = generalFiles(course)
  const topic = weekTopic(items, name, week)

  const setMap = (next: Record<string, number>) =>
    update(course.id, {
      fields: { ...course.fields, materials: JSON.stringify(next) },
    })
  const assign = (id: string, w: number | null) => {
    const next = { ...map }
    if (w) next[id] = w
    else delete next[id]
    setMap(next)
  }

  if (!name) return <p className="lw-note">과목 이름을 먼저 적으면 주차별 자료 · 노트를 만들 수 있어요.</p>

  return (
    <section className="cn">
      <header className="cn-head">
        <b>주차별 자료 · 노트</b>
        <small>자료를 주차에 올리면 사서가 예습 개요 → 자료를 그대로 옮긴 수업 노트(💬 댓글 칸) → 복습을 만들어요</small>
      </header>
      <div className="cn-weeks" role="tablist">
        {Array.from({ length: n }, (_, i) => i + 1).map((w) => (
          <button key={w} role="tab" aria-selected={w === week} className={`cn-week ${w === week ? 'on' : ''} ${has(w) ? 'has' : ''} ${jobState(w)}`} onClick={() => setWeek(w)}>
            {w}
          </button>
        ))}
      </div>

      <div className="cn-body">
        <h4>
          {week}주차{topic && <span> · {topic}</span>}
        </h4>
        <div className="cn-files">
          <span className="cn-label">이 주차 자료</span>
          {files.length ? <FileChips files={files} onRemove={(id) => assign(id, null)} /> : <small className="cn-empty">아직 없어요 — 슬라이드 · 읽기 자료(PDF · 이미지)를 올려 주세요</small>}
          <div className="cn-files-actions">
            <AttachButton
              label="이 주차 자료 올리기"
              accept="application/pdf,image/*,text/*,.pdf,.txt,.md,.ppt,.pptx"
              onFiles={(fs) => {
                const next = { ...map }
                fs.forEach((f) => (next[f.id] = week))
                update(course.id, {
                  files: [...(course.files ?? []), ...fs],
                  fields: { ...course.fields, materials: JSON.stringify(next) },
                })
              }}
            />
            {!!loose.length && (
              <select className="lw-select" value="" onChange={(e) => e.target.value && assign(e.target.value, week)} aria-label="서가 파일을 이 주차로">
                <option value="">서가 파일을 이 주차로…</option>
                {loose.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
        <ClassMaker key={`${course.id}:${week}`} course={course} week={week} stages={['before', 'during', 'after']} />
      </div>
    </section>
  )
}

/** 단계 버튼 + 사서가 만든 노트 미리보기 (저장 / 버리기). 2F 수업 중 노트 창에서도 "복습 만들기"로 씀 */
export function ClassMaker({ course, week, stages }: { course: Item; week: number; stages: ClassStage[] }) {
  const ai = useAI()
  const { items, add, update } = useLibrary()
  const { go } = useNav()
  const name = course.title.trim()
  // 만드는 일은 창 밖(jobs)에서 — 창을 닫아도 계속, 초안은 저장 · 버릴 때까지 보관
  const key = jobKey(course.id, week)
  const meta = { courseId: course.id, course: name, week }
  const job = useJob(key)
  useEffect(() => watchJob(key), [key])
  const busy = job?.busy ?? []
  const drafts = job?.drafts ?? []
  const tab = job?.tab ?? null
  const msg = job?.msg ?? ''
  const setTab = (t: ClassStage) => patchJob(key, meta, () => ({ tab: t }))
  const note = (s: ClassStage) => classNote(items, name, week, s)
  const topic = weekTopic(items, name, week)
  const files = weekFiles(course, week)
  // 주차 자료가 없으면 계획서 · 교재(주차 없는 파일)를 근거로
  const srcFiles = files.length ? files : generalFiles(course).slice(0, 2)
  const during = note('during')
  const wrote = !!during && during.body.trim().length > 0 && during.body.trim() !== DURING_SKELETON.trim() && during.body.trim() !== during.fields?.skeleton?.trim()
  // 한번에 만들 때: 필기한 수업 중 노트는 덮어쓰지 않음
  const allStages = stages.filter((s) => !(s === 'during' && wrote))
  const draft = drafts.find((d) => d.stage === tab) ?? drafts[0] ?? null
  const setDraft = (d: Draft) =>
    patchJob(key, meta, (j) => ({
      drafts: j.drafts.map((x) => (x.stage === d.stage ? d : x)),
    }))
  const drop = (stage: ClassStage) =>
    patchJob(key, meta, (j) => ({
      drafts: j.drafts.filter((x) => x.stage !== stage),
    }))

  const label = (s: ClassStage) => STAGES.find((x) => x.key === s)!
  const titleFor = (s: ClassStage) => `${name} ${week}주차 · ${label(s).name}${topic ? ` · ${topic}` : ''}`

  /** 한 단계 노트 초안 (실패하면 이유와 함께 null) */
  const build = async (stage: ClassStage): Promise<Draft | string> => {
    // 앱에 준비된 주차 스터디 파일(한국어 설명 · 용어 · 공식 · 문제)이 있으면 그것으로
    const prepared = async (why: string): Promise<Draft | null> => {
      const p = await bundledPack(name, week)
      if (!p) return null
      const from = `${why} 대신 미리 준비해 둔 ${week}주차 스터디로 채웠어요`
      if (stage === 'before' && p.terms.length)
        return {
          stage,
          title: titleFor(stage),
          body: termsText(p.terms),
          reply: `${from} — 용어 ${p.terms.length}개 (한국어 정의 · 쓰임 · 예시).`,
          skipped: [],
          terms: p.terms,
        }
      if (stage === 'during' && p.formulas.length)
        return {
          stage,
          title: titleFor(stage),
          body: formulasText(p.formulas),
          reply: `${from} — 공식 ${p.formulas.length}개 (한국어 설명 · 예제).`,
          skipped: [],
          formulas: p.formulas,
        }
      if (stage === 'after' && p.book)
        return {
          stage,
          title: p.book.title || titleFor(stage),
          body: reviewText(p.book),
          reply: `${from} — 공식 ${p.formulas.length} · 문제 ${p.book.problems?.length ?? 0} · 슬라이드 ${p.book.sections.length}칸 (한국어 설명 포함).`,
          skipped: [],
          book: p.book,
          terms: p.terms,
          formulas: p.formulas,
        }
      return null
    }
    // 복습은 강의 자료를 다시 구성하는 것 — 사서도 준비된 파일도 없으면 이 주차 슬라이드를 그대로 옮김 (다른 주차 자료는 쓰지 않음)
    const plain = async (why: string): Promise<Draft | string> => {
      const ready = await prepared(why)
      if (ready) return ready
      if (!files.length) return `${why} 그리고 ${week}주차에 연결된 강의 PDF 가 없어요 — 과목 서가에서 이 주차에 슬라이드를 넣어 주세요. (다른 주차 자료로 만들지 않아요)`
      const r = await slideBook(files, titleFor('after'))
      if (!r) return `${why} ${week}주차 강의 PDF 를 읽지 못해 복습을 만들 수 없어요.`
      return {
        stage: 'after',
        title: r.book.title,
        body: reviewText(r.book),
        reply: `${why} AI 없이는 한국어 설명을 쓸 수 없어서, ${week}주차 슬라이드 ${r.book.sections.length}장을 원문 그대로만 옮겼어요. 한국어 설명 · 공식 · 문제는 사서가 켜지면 "다시 만들기"로 채우거나, 주차 스터디 파일을 불러와 주세요.`,
        skipped: r.skipped,
        book: r.book,
      }
    }
    if (!ai.on && stage === 'after') return plain(`AI 사서가 꺼져 있어요 (${ai.reason}).`)
    if (!ai.on) {
      const ready = await prepared(`AI 사서가 꺼져 있어요 (${ai.reason}).`)
      if (ready) return ready
      // 사서가 꺼져 있으면 틀만
      const body = stage === 'during' ? DURING_SKELETON : TEMPLATE[stage]
      return {
        stage,
        title: titleFor(stage),
        body,
        reply: `AI 사서가 꺼져 있어 빈 틀만 만들었어요. ${ai.reason}`,
        skipped: [],
      }
    }
    const before = note('before')
    const plan = before ? (before.fields?.plan ?? (before.fields?.gen ? '' : before.body)) : ''
    if (stage === 'after') {
      // 복습 책: 자료 내용을 정리 (수업 중 노트가 있으면 함께)
      const r = await aiReview({
        course: name,
        prof: course.fields?.prof,
        week,
        topic,
        plan,
        during: wrote ? during?.body : '',
        files: srcFiles,
      })
      if (!r) return plain(`사서가 만들지 못했어요 (${aiReason()}).`)
      return {
        stage,
        title: r.book.title || titleFor(stage),
        body: reviewText(r.book),
        reply: r.reply,
        skipped: r.skipped,
        book: r.book,
      }
    }
    const out = await aiClassNote({
      stage,
      course: name,
      prof: course.fields?.prof,
      week,
      topic,
      plan,
      before: stage !== 'before' && before?.fields?.gen ? before.body : '',
      files: srcFiles,
    })
    if (!out) return aiReason()
    return {
      stage,
      title: out.title || titleFor(stage),
      body: out.body,
      reply: out.reply,
      skipped: out.skipped,
      terms: out.terms ?? [],
      formulas: out.formulas ?? [],
    }
  }

  const run = (list: ClassStage[]) => runJob(key, meta, list, build, stages, (s) => label(s).name)

  /** 초안 하나 저장 → 노트 id */
  const store = (d: Draft) => {
    const { stage, title, body, book } = d
    const had = note(stage)
    const extra: Record<string, string> = {
      ...(book ? { review: JSON.stringify(book) } : {}),
      ...(d.terms?.length ? { terms: JSON.stringify(d.terms) } : {}),
      ...(d.formulas?.length ? { formulas: JSON.stringify(d.formulas) } : {}),
    }
    if (stage === 'before' && had) {
      // 계획서가 만든 예습 메모는 아래에 남김
      const plan = had.fields?.plan ?? (had.fields?.gen ? '' : had.body.trim())
      update(had.id, {
        title,
        body: plan ? `${body}\n\n■ 계획서 메모\n${plan}` : body,
        fields: {
          ...had.fields,
          gen: '1',
          ...extra,
          ...(plan ? { plan } : {}),
          ...(topic ? { topic } : {}),
        },
        files: mergeFiles(had.files, srcFiles),
      })
      return had.id
    }
    if (had) {
      update(had.id, {
        title,
        body,
        fields: {
          ...had.fields,
          gen: '1',
          ...extra,
          ...(stage === 'during' ? { skeleton: body } : {}),
        },
        files: mergeFiles(had.files, srcFiles),
      })
      return had.id
    }
    return add({
      floor: '2F',
      section: stage,
      group: name,
      week,
      title,
      body,
      fields: {
        gen: '1',
        ...extra,
        ...(stage === 'during' ? { skeleton: body } : {}),
        ...(topic ? { topic } : {}),
      },
      ...(srcFiles.length ? { files: srcFiles } : {}),
    }).id
  }

  const save = (d: Draft) => {
    const id = store(d)
    const only = drafts.length === 1
    patchJob(key, meta, (j) => {
      const rest = j.drafts.filter((x) => x.stage !== d.stage)
      return {
        drafts: rest,
        tab: rest[0]?.stage ?? null,
        msg: `${withObj(label(d.stage).name)} 저장했어요.`,
      }
    })
    // 하나만 만들었을 때는 바로 그 노트로
    if (only) go('2F', d.stage, id)
  }
  const saveAll = () => {
    drafts.forEach(store)
    patchJob(key, meta, () => ({
      drafts: [],
      tab: null,
      msg: `${withObj(drafts.map((d) => label(d.stage).name).join(' · '))} 모두 저장했어요.`,
    }))
  }

  const making = (s: ClassStage) => busy.includes(s)
  const busyText = (s: ClassStage) => (s === 'before' ? '사서가 읽는 중…' : '자료를 정리하는 중… (1~3분)')

  return (
    <div className="cn-maker">
      {stages.length > 1 && (
        <div className="cn-all">
          <button className="lw-btn" disabled={!!busy.length || !allStages.length} onClick={() => run(allStages)}>
            {busy.length > 1 ? `한번에 만드는 중… (${busy.map((s) => label(s).name).join(' · ')})` : `${allStages.map((s) => label(s).name).join(' · ')} 한번에 만들기`}
          </button>
          <small>
            세 노트를 동시에 만들어요 (1~3분). 창을 닫거나 다른 층에 가도 계속 만들고, 다 되면 알려 드려요.
            {wrote && ' 필기한 수업 중 노트는 덮어쓰지 않아요.'}
          </small>
        </div>
      )}
      <div className="cn-stages">
        {stages.map((s) => {
          const it = note(s)
          return (
            <div key={s} className={`cn-stage ${it ? 'done' : ''}`}>
              <b>{label(s).name}</b>
              {it ? (
                <div className="cn-stage-actions">
                  <button className="lw-btn small" onClick={() => go('2F', s, it.id)}>
                    열기
                  </button>
                  {(s !== 'during' || !wrote) && (
                    <button className="lw-btn small ghost" disabled={!!busy.length} onClick={() => run([s])}>
                      {making(s) ? busyText(s) : '다시 만들기'}
                    </button>
                  )}
                </div>
              ) : (
                <button className="lw-btn small" disabled={!!busy.length} onClick={() => run([s])}>
                  {making(s) ? busyText(s) : label(s).make}
                </button>
              )}
              {s === 'after' && !it && <small>{wrote ? '강의 자료를 슬라이드 순서대로 다시 구성 + 내 필기 반영' : '강의 자료(PPT)를 슬라이드 순서대로 다시 구성해요'}</small>}
              {s === 'before' && it && !it.fields?.gen && <small>계획서 메모만 있어요 — 자료로 채우려면 다시 만들기</small>}
            </div>
          )
        })}
      </div>
      {msg && <p className="lw-note">{msg}</p>}
      {draft && (
        <div className="lw-proposal recap cn-draft">
          {drafts.length > 1 && (
            <div className="cn-dtabs" role="tablist">
              {drafts.map((d) => (
                <button key={d.stage} role="tab" aria-selected={d.stage === draft.stage} className={d.stage === draft.stage ? 'on' : ''} onClick={() => setTab(d.stage)}>
                  {label(d.stage).name}
                </button>
              ))}
              <button className="lw-btn small" onClick={saveAll}>
                <Icon name="check" size={14} /> 모두 저장 ({drafts.length})
              </button>
            </div>
          )}
          <small className="lw-why">
            사서 제안 — {draft.reply}{' '}
            {note(draft.stage) && draft.stage === 'before' ? '(지금 있는 예습 노트를 바꾸고, 계획서 메모는 아래에 남겨요)' : note(draft.stage) ? '(지금 있는 노트를 바꿔요)' : ''}
          </small>
          {!!(draft.terms?.length || draft.formulas?.length) && (
            <small className="lw-why">함께 저장: {[draft.terms?.length && `용어 카드 ${draft.terms.length}개`, draft.formulas?.length && `공식 카드 ${draft.formulas.length}개`, draft.book?.problems?.length && `문제 ${draft.book.problems.length}개`].filter(Boolean).join(' · ')} — 저장하면 노트가 스터디 화면으로 열려요.</small>
          )}
          {!!draft.skipped.length && <small className="lw-why warn">읽지 못한 자료: {draft.skipped.join(', ')} — PPT · 한글 파일은 PDF로 저장해서 올려 주세요.</small>}
          <label className="lw-field">
            <span>제목</span>
            <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </label>
          {draft.book && !hasKorean(draft.book) && <small className="lw-why warn">이 초안은 슬라이드 원문(영어)만 있어요 — 한국어 설명이 없어요.</small>}
          {draft.book || draft.terms?.length || draft.formulas?.length ? (
            <div className="cn-study-draft">
              <DraftStudy stage={draft.stage} title={draft.title} book={draft.book} terms={draft.terms} formulas={draft.formulas} files={srcFiles} />
            </div>
          ) : (
            <div className="cn-preview lw-scroll">
              <NoteReader body={draft.body} onChange={(body) => setDraft({ ...draft, body })} stars={draft.stage !== 'before'} />
            </div>
          )}
          {!draft.book && !draft.terms?.length && !draft.formulas?.length && (
            <details className="cn-raw">
              <summary>원문 고치기</summary>
              <textarea rows={12} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
            </details>
          )}
          <div className="lw-actions">
            <button className="lw-btn" onClick={() => save(draft)}>
              <Icon name="check" size={15} /> {drafts.length > 1 ? `${label(draft.stage).name} 저장` : '저장'}
            </button>
            <button className="lw-btn ghost" onClick={() => drop(draft.stage)}>
              버리기
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function mergeFiles<T extends { id: string }>(a: T[] | undefined, b: T[]) {
  const ids = new Set((a ?? []).map((f) => f.id))
  const out = [...(a ?? []), ...b.filter((f) => !ids.has(f.id))]
  return out.length ? out : undefined
}
