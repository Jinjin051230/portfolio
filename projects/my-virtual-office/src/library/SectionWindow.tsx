import type { ReactNode } from 'react'
import type { Floor, Section } from './floors'
import { Icon } from './icons'
import { useNav } from './store'
import { Chat } from './views/Chat'
import { Checklist } from './views/Checklist'
import { ListView } from './views/ListView'
import { DocView } from './views/DocView'
import { Deck } from './views/Deck'
import { Wall } from './views/Wall'
import { CalendarView } from './views/Calendar'
import { Gallery } from './views/Gallery'
import { Board } from './views/Board'
import { SentenceLab } from './views/SentenceLab'
import { SlangLab } from './views/SlangLab'
import { Projects } from './views/Projects'

/** 섹션 창 — 창 틀은 하나, 안쪽은 섹션의 window 형태에 따라 (기획서 §3-3 · §3-4) */
export function SectionWindow({ floor, section }: { floor: Floor; section: Section }) {
  const { go } = useNav()
  const others = floor.sections.filter((s) => s.key !== section.key)
  return (
    <div className="lib-window-wrap">
      <section className="lib-window" role="dialog" aria-label={section.name}>
        <header className="lw-head">
          <span className="lw-ring">
            <Icon name={section.icon} size={28} />
          </span>
          <h1>{section.name}</h1>
          <nav className="lw-mates" aria-label="같은 층 다른 섹션">
            {others.map((s) => (
              <button key={s.key} onClick={() => go(floor.id, s.key)}>
                <Icon name={s.icon} size={14} /> {s.name}
              </button>
            ))}
          </nav>
          <button className="lw-close" onClick={() => go(floor.id, null)} aria-label="닫기">
            <Icon name="close" size={18} />
          </button>
        </header>
        <div className="lw-body">{body(floor, section)}</div>
      </section>
    </div>
  )
}

function body(floor: Floor, s: Section): ReactNode {
  const p = { floor, section: s }
  switch (s.window) {
    case '대화':
      return <Chat {...p} />
    case '체크리스트':
      return <Checklist />
    case '목록':
      return <ListView {...p} />
    case '문서':
      return <DocView {...p} />
    case '카드 덱':
      return <Deck {...p} />
    case '벽':
      return <Wall {...p} />
    case '달력 · 타임라인':
      return <CalendarView {...p} />
    case '갤러리':
      return <Gallery {...p} />
    case '보드':
      return <Board {...p} />
    case '문장 연습':
      return <SentenceLab {...p} />
    case '슬랭':
      return <SlangLab {...p} />
    case '프로젝트':
      return <Projects {...p} />
  }
}
