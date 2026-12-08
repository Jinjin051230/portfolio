import { useMemo } from 'react'
import { today } from '../../lib/storage'
import { placeLabel } from '../floors'
import { Icon } from '../icons'
import { addDays, fmtDate, isDue, useLibrary, useNav, type Item } from '../store'
import { eventsOn, fmtTime, isDone } from '../planner'
import { Empty } from './shared'

/** 1F 오늘 할 일 · 복습 — 다른 층의 기록에서 오늘 할 것을 모아 보여줌 */
export function Checklist() {
  const { items, review } = useLibrary()
  const { go } = useNav()
  const t = today()
  const week = addDays(t, 7)

  const groups = useMemo(() => {
    const reviews = items.filter(isDue)
    const deadlines = items.filter((it) => it.due && it.due >= t && it.due <= week && it.status !== '결과' && !isDone(it)).sort((a, b) => a.due!.localeCompare(b.due!))
    const trouble = items.filter((it) => it.section === 'trouble' && it.status !== '해결')
    const wroteDiary = items.some((it) => it.section === 'diary' && it.date === t)
    const events = eventsOn(items, t)
    return { reviews, deadlines, trouble, wroteDiary, events }
  }, [items, t, week])

  const Row = ({ it, sub, onCheck }: { it: Item; sub: string; onCheck?: () => void }) => (
    <li className="lw-check-row">
      {onCheck ? (
        <button className="lw-tick" onClick={onCheck} aria-label="했어요">
          <Icon name="check" size={14} />
        </button>
      ) : (
        <span className="lw-tick off" />
      )}
      <button className="lw-check-main" onClick={() => go(it.floor, it.section === 'words' ? 'memorize' : it.section, it.id)}>
        <b>{it.title}</b>
        <small>{sub}</small>
      </button>
    </li>
  )

  const nothing = !groups.reviews.length && !groups.deadlines.length && !groups.trouble.length && groups.wroteDiary
  return (
    <div className="lw-scroll">
      {nothing && <Empty>오늘 할 일을 다 했어요. 🎉</Empty>}
      {!!groups.events.length && (
        <>
          <h3 className="lw-h3">오늘 일정 {groups.events.length}</h3>
          <ul className="lw-checklist">
            {groups.events.map((it) => (
              <Row key={it.id} it={it} sub={`${it.fields?.start ? fmtTime(it.fields.start) : '하루 종일'}${it.fields?.where ? ` · ${it.fields.where}` : ''}`} />
            ))}
          </ul>
        </>
      )}
      {!groups.wroteDiary && (
        <ul className="lw-checklist">
          <li className="lw-check-row">
            <span className="lw-tick off" />
            <button className="lw-check-main" onClick={() => go('5F', 'diary')}>
              <b>오늘 일기 쓰기</b>
              <small>5F 기록 보관실 › 일기</small>
            </button>
          </li>
        </ul>
      )}
      {!!groups.reviews.length && (
        <>
          <h3 className="lw-h3">오늘 복습 {groups.reviews.length}</h3>
          <ul className="lw-checklist">
            {groups.reviews.map((it) => (
              <Row key={it.id} it={it} sub={`${placeLabel(it.floor, it.section)}${it.review?.level ? ` · 지난번 ${it.review.level}` : ''}`} onCheck={() => review(it.id, '앎')} />
            ))}
          </ul>
        </>
      )}
      {!!groups.deadlines.length && (
        <>
          <h3 className="lw-h3">일주일 안 마감 {groups.deadlines.length}</h3>
          <ul className="lw-checklist">
            {groups.deadlines.map((it) => (
              <Row key={it.id} it={it} sub={`${fmtDate(it.due)} 마감 · ${placeLabel(it.floor, it.section)}`} />
            ))}
          </ul>
        </>
      )}
      {!!groups.trouble.length && (
        <>
          <h3 className="lw-h3">해결 중인 문제 {groups.trouble.length}</h3>
          <ul className="lw-checklist">
            {groups.trouble.map((it) => (
              <Row key={it.id} it={it} sub={`7F 문제 해결 노트 · ${it.status ?? ''}`} />
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
