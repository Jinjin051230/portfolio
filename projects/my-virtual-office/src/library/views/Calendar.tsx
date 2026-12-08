import { useMemo, useState } from 'react'
import { today } from '../../lib/storage'
import { Icon } from '../icons'
import { makeRecap, weekStart } from '../librarian'
import { aiRecap } from '../ai'
import { slangRecapLines } from '../slang'
import { addDays, fmtDate, useLibrary, useNav, useSectionItems } from '../store'
import { Empty, type ViewProps } from './shared'
import { sectionName, useSelected } from '../util'

/** 달력 · 타임라인: 4F 주간 리캡 · 5F 날짜별 보관함 */
export function CalendarView(p: ViewProps) {
  return p.section.key === 'recap' ? <Recap {...p} /> : <Archive />
}

const RECORD = new Set(['diary', 'news', 'word'])
const DOT: Record<string, string> = { diary: '#C79A5B', news: '#A9C5F2', word: '#F4D58D' }

function Archive() {
  const { items } = useLibrary()
  const { go } = useNav()
  const [month, setMonth] = useState(() => today().slice(0, 7))
  const [day, setDay] = useState<string | null>(today())
  const records = useMemo(() => items.filter((it) => RECORD.has(it.section)), [items])
  const byDay = useMemo(() => records.reduce<Record<string, typeof records>>((acc, it) => ((acc[it.date ?? it.createdAt.slice(0, 10)] ??= []).push(it), acc), {}), [records])

  const first = new Date(month + '-01T00:00:00')
  const pad = (first.getDay() + 6) % 7
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const cells = [...Array(pad).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)]
  const shift = (n: number) => {
    const d = new Date(first)
    d.setMonth(d.getMonth() + n)
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }

  return (
    <div className="lw-split cal">
      <div className="lw-cal">
        <div className="lw-cal-head">
          <button className="lw-btn ghost small" onClick={() => shift(-1)}>‹</button>
          <b>{first.getFullYear()}년 {first.getMonth() + 1}월</b>
          <button className="lw-btn ghost small" onClick={() => shift(1)}>›</button>
        </div>
        <div className="lw-cal-grid">
          {['월', '화', '수', '목', '금', '토', '일'].map((d) => (
            <span key={d} className="lw-cal-dow">{d}</span>
          ))}
          {cells.map((c, i) =>
            c ? (
              <button key={c} className={`lw-cal-day ${c === day ? 'on' : ''} ${c === today() ? 'today' : ''}`} onClick={() => setDay(c)}>
                {Number(c.slice(8))}
                <span className="lw-dots">
                  {[...new Set((byDay[c] ?? []).map((x) => x.section))].map((s) => (
                    <i key={s} style={{ background: DOT[s] }} />
                  ))}
                </span>
              </button>
            ) : (
              <span key={`p${i}`} />
            ),
          )}
        </div>
        <div className="lw-legend">
          {Object.entries(DOT).map(([s, c]) => (
            <span key={s}>
              <i style={{ background: c }} /> {sectionName('5F', s)}
            </span>
          ))}
        </div>
      </div>
      <div className="lw-scroll">
        <h3 className="lw-h3">{day ? fmtDate(day) : '날짜를 고르세요'}</h3>
        {day && !(byDay[day] ?? []).length && <Empty>이날 기록이 없어요.</Empty>}
        {(byDay[day ?? ''] ?? []).map((it) => (
          <button key={it.id} className="lw-card wide" onClick={() => go('5F', it.section, it.id)}>
            <small>{sectionName('5F', it.section)}</small>
            <b>{it.title}</b>
            <span className="lw-clip">{it.body || it.source}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function Recap({ floor, section }: ViewProps) {
  const { items, add, remove, settings } = useLibrary()
  const recaps = useSectionItems(floor.id, section.key)
  const [cur, setSel] = useSelected(recaps)
  const [withRecords, setWithRecords] = useState(true)
  const [draft, setDraft] = useState<{ week: string; text: string; ai: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const thisWeek = weekStart(today())
  const [week, setWeek] = useState(thisWeek)

  const make = async () => {
    setBusy(true)
    const smart = await aiRecap(items, week, withRecords, settings.diaryForLibrarian)
    setBusy(false)
    // 3F 슬랭 사전에 그 주 저장한 슬랭은 리캡 끝에 그대로 (사서가 바꾸지 않게)
    const slang = slangRecapLines(items, week).join('\n')
    const text = smart ?? makeRecap(items, week, withRecords, settings.diaryForLibrarian).text
    setDraft({ week, text: slang ? `${text.trimEnd()}\n${slang}` : text, ai: !!smart })
  }

  return (
    <div className="lw-split">
      <aside className="lw-side">
        <label className="lw-field">
          <span>어느 주</span>
          <input type="date" value={week} onChange={(e) => setWeek(weekStart(e.target.value || today()))} />
        </label>
        <small className="lw-note">{fmtDate(week)} ~ {fmtDate(addDays(week, 6))}</small>
        <label className="lw-toggle">
          <input type="checkbox" checked={withRecords} onChange={(e) => setWithRecords(e.target.checked)} /> 뉴스 · 말씀 생각도 넣기
        </label>
        <button className="lw-btn" onClick={make} disabled={busy}>
          <Icon name="calendar" size={15} /> {busy ? '사서가 정리하는 중…' : '이 주 리캡 만들기'}
        </button>
        <h3 className="lw-h3">지난 리캡</h3>
        {recaps.map((r) => (
          <button key={r.id} className={`lw-side-item ${cur?.id === r.id ? 'on' : ''}`} onClick={() => (setSel(r.id), setDraft(null))}>
            <b>{r.title}</b>
          </button>
        ))}
        {!recaps.length && <Empty>매주 한 번, 그 주의 생각을 분야별로 정리해요.</Empty>}
      </aside>
      <div className="lw-scroll">
        {draft ? (
          <div className="lw-proposal recap">
            <small className="lw-why">{draft.ai ? '사서 제안 — 이번 주 생각을 정리했어요. 마음에 들면 저장하세요.' : '사서 제안 (기본 모드) — 분야별로 모으고 자주 나온 낱말 · 질문을 뽑았어요.'}</small>
            <pre className="lw-pre">{draft.text}</pre>
            <div className="lw-actions">
              <button
                className="lw-btn"
                onClick={() => {
                  const it = add({ floor: floor.id, section: section.key, title: `${fmtDate(draft.week)} 주간 리캡`, body: draft.text, date: draft.week })
                  setDraft(null)
                  setSel(it.id)
                }}
              >
                저장
              </button>
              <button className="lw-btn ghost" onClick={() => setDraft(null)}>
                버리기
              </button>
            </div>
          </div>
        ) : cur ? (
          <>
            <h3 className="lw-h3">{cur.title}</h3>
            <pre className="lw-pre">{cur.body}</pre>
            <button className="lw-link danger" onClick={() => (remove(cur.id), setSel(null))}>
              지우기
            </button>
          </>
        ) : (
          <Empty>왼쪽에서 "이 주 리캡 만들기"를 눌러 보세요.</Empty>
        )}
      </div>
    </div>
  )
}
