import { useMemo, useState } from 'react'
import { today } from '../../lib/storage'
import { Icon } from '../icons'
import { addDays, fmtDate, useLibrary, useSectionItems, type Item } from '../store'
import { AreaField, Empty, TextField, type ViewProps } from './shared'
import { useSelected } from '../util'

/*
 * 보드: 2F 시험 준비 · 6F 지원 현황 · 7F 문제 해결 노트
 * 칸 사이로 카드를 끌어 옮기면 상태가 바뀜 (휴대폰은 카드 안에서 단계 고르기)
 */

const COLUMNS: Record<string, { cols: string[]; icon: string[] }> = {
  applications: { cols: ['서류', '면접', '결과'], icon: ['doc', 'user', 'star'] },
  exam: { cols: ['준비할 것', '공부 중', '끝냄'], icon: ['target', 'pen', 'check'] },
  trouble: { cols: ['확인 중', '시도 중', '해결'], icon: ['search', 'wrench', 'check'] },
}

export function Board({ floor, section }: ViewProps) {
  const { items, add, addMany, update, remove } = useLibrary()
  const list = useSectionItems(floor.id, section.key)
  const [cur, setSel] = useSelected(list)
  const [dragId, setDragId] = useState<string | null>(null)
  const [solvedAsk, setSolvedAsk] = useState<string | null>(null)
  const cfg = COLUMNS[section.key] ?? COLUMNS.exam
  const t = today()
  const isApps = section.key === 'applications'

  // 가장 가까운 앞으로의 일정 → 빛나는 카드
  const next = useMemo(() => list.filter((it) => it.date && it.date >= t && it.status !== cfg.cols[2]).sort((a, b) => a.date!.localeCompare(b.date!))[0]?.id, [list, t, cfg.cols])
  const urgent = isApps ? list.filter((it) => it.due && it.due >= t && it.due <= addDays(t, 3) && it.status !== '결과') : []

  const moveTo = (it: Item, col: string) => {
    if (it.status === col) return
    update(it.id, { status: col })
    if (section.key === 'trouble' && col === '해결') setSolvedAsk(it.id)
  }

  // 2F 수업 노트의 ★ 줄 모아오기
  const starLines = useMemo(() => {
    if (section.key !== 'exam') return []
    const have = new Set(list.map((it) => it.title))
    return items
      .filter((it) => it.floor === '2F' && (it.section === 'during' || it.section === 'after'))
      .flatMap((it) => it.body.split('\n').filter((l) => l.trim().startsWith('★')).map((l) => ({ line: l.trim().replace(/^★\s*/, ''), from: it })))
      .filter((x) => x.line && !have.has(x.line))
  }, [items, list, section.key])

  if (cur) {
    const f = (k: string) => cur.fields?.[k] ?? ''
    const setF = (k: string, v: string) => update(cur.id, { fields: { ...cur.fields, [k]: v } })
    return (
      <div className="lw-scroll lw-editor">
        <button className="lw-link" onClick={() => setSel(null)}>
          <Icon name="back" size={14} /> 보드
        </button>
        {isApps && <TextField label="회사" value={cur.group ?? ''} onChange={(v) => update(cur.id, { group: v })} />}
        <TextField label={isApps ? '직무' : section.key === 'trouble' ? '문제' : '할 것'} value={cur.title} onChange={(v) => update(cur.id, { title: v })} />
        <label className="lw-field">
          <span>단계</span>
          <select value={cur.status ?? cfg.cols[0]} onChange={(e) => moveTo(cur, e.target.value)}>
            {cfg.cols.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        {isApps && (
          <>
            <TextField label="상태 메모 (예: 서류 제출 완료 · 면접 예정 · 최종 합격)" value={f('badge')} onChange={(v) => setF('badge', v)} />
            <TextField label="일정 날짜" type="date" value={cur.date ?? ''} onChange={(v) => update(cur.id, { date: v })} />
            <TextField label="마감일" type="date" value={cur.due ?? ''} onChange={(v) => update(cur.id, { due: v })} />
          </>
        )}
        {section.key === 'exam' && <TextField label="시험 날짜" type="date" value={cur.date ?? ''} onChange={(v) => update(cur.id, { date: v })} />}
        {section.key === 'trouble' && (
          <>
            <TextField label="기기 · 서비스" value={cur.group ?? ''} onChange={(v) => update(cur.id, { group: v })} />
            <AreaField label="증상" rows={3} value={f('symptom')} onChange={(v) => setF('symptom', v)} />
            <AreaField label="확인할 순서 · 해 본 것" rows={4} value={cur.body} onChange={(v) => update(cur.id, { body: v })} />
            <AreaField label="원인" rows={2} value={f('cause')} onChange={(v) => setF('cause', v)} />
          </>
        )}
        {section.key !== 'trouble' && <AreaField label="메모" value={cur.body} onChange={(v) => update(cur.id, { body: v })} />}
        <button className="lw-link danger" onClick={() => (remove(cur.id), setSel(null))}>
          <Icon name="trash" size={14} /> 지우기
        </button>
      </div>
    )
  }

  const solved = list.find((it) => it.id === solvedAsk)
  return (
    <div className="lw-board-wrap">
      {solved && (
        <div className="lw-suggest">
          "{solved.title}" 해결! 해결 기록철로 옮길까요?
          <button
            className="lw-btn small"
            onClick={() => {
              update(solved.id, { section: 'solved', fields: { ...solved.fields, steps: solved.body } })
              setSolvedAsk(null)
            }}
          >
            옮기기
          </button>
          <button className="lw-btn small ghost" onClick={() => setSolvedAsk(null)}>
            여기 두기
          </button>
        </div>
      )}
      {!!starLines.length && (
        <div className="lw-suggest">
          수업 노트에 ★ 표시한 줄이 {starLines.length}개 있어요.
          <button className="lw-btn small" onClick={() => addMany(starLines.map((s) => ({ floor: floor.id, section: section.key, title: s.line, body: `${s.from.title}에서`, status: '준비할 것', group: s.from.group })))}>
            모아오기
          </button>
        </div>
      )}
      <div className="lw-board">
        {[...cfg.cols, ...(isApps ? ['마감 임박'] : [])].map((col, ci) => {
          const auto = col === '마감 임박'
          const cards = auto ? urgent : list.filter((it) => (it.status ?? cfg.cols[0]) === col)
          return (
            <section
              key={col}
              className={`lw-column ${auto ? 'auto' : ''}`}
              onDragOver={(e) => !auto && e.preventDefault()}
              onDrop={() => {
                const it = list.find((x) => x.id === dragId)
                if (it && !auto) moveTo(it, col)
                setDragId(null)
              }}
            >
              <header>
                <Icon name={auto ? 'clock' : cfg.icon[ci]} size={18} />
                <b>{col}</b>
                <span className={`lw-count ${auto && cards.length ? 'hot' : ''}`}>{cards.length}건</span>
              </header>
              {cards.map((it) => (
                <button
                  key={it.id}
                  draggable={!auto}
                  onDragStart={() => setDragId(it.id)}
                  className={`lw-card board ${it.id === next ? 'glow' : ''}`}
                  onClick={() => setSel(it.id)}
                >
                  <b>{isApps ? it.group || '회사' : it.title}</b>
                  <small>{isApps ? it.title : it.group}</small>
                  <span className="lw-card-foot">
                    {(it.fields?.badge || (auto && '마감')) && <em className={`lw-badge ${badgeTone(it, auto)}`}>{auto ? `마감 D-${dday(it.due!)}` : it.fields?.badge}</em>}
                    {(it.date || it.due) && (
                      <small>
                        <Icon name="calendar" size={12} /> {fmtDate(auto ? it.due : it.date ?? it.due)}
                      </small>
                    )}
                  </span>
                </button>
              ))}
              {!auto && (
                <button className="lw-add" onClick={() => setSel(add({ floor: floor.id, section: section.key, title: '', body: '', status: col }).id)}>
                  <Icon name="plus" size={14} /> 새 카드
                </button>
              )}
              {auto && !cards.length && <Empty>3일 안 마감 없음</Empty>}
            </section>
          )
        })}
      </div>
    </div>
  )
}

const dday = (d: string) => Math.round((new Date(d + 'T00:00:00').getTime() - new Date(today() + 'T00:00:00').getTime()) / 86400000)
function badgeTone(it: Item, auto: boolean) {
  if (auto) return 'red'
  const b = it.fields?.badge ?? ''
  if (/합격|완료|해결|끝/.test(b)) return 'green'
  if (/예정|대기/.test(b)) return 'hl'
  if (/불합격|마감/.test(b)) return 'red'
  return ''
}
