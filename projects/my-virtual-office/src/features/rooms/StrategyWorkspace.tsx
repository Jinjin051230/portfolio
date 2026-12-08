import { useState } from 'react'
import { today, uid, useLocalState } from '../../lib/storage'
import { Section } from './common'

/* Strategy Room: 매일 뉴스 6개 → 제목 · 기사 붙여넣기 · 댓글(내 생각 · 반박 · GPT 답변 · 연결) */

const SLOTS = 6

type CommentType = 'thought' | 'rebut' | 'gpt' | 'link'

const TYPES: { id: CommentType; label: string; color: string }[] = [
  { id: 'thought', label: '💭 내 생각', color: '#5C6B2E' },
  { id: 'rebut', label: '⚔️ 반박', color: '#E03131' },
  { id: 'gpt', label: '🤖 GPT 답변', color: '#4263EB' },
  { id: 'link', label: '🔗 연결', color: '#C9A227' },
]

interface Comment {
  id: string
  type: CommentType
  text: string
  at: string
}

interface Article {
  title: string
  url: string
  body: string
  comments: Comment[]
}

type NewsData = Record<string, Article[]>

const emptyDay = (): Article[] => Array.from({ length: SLOTS }, () => ({ title: '', url: '', body: '', comments: [] }))
const filled = (a: Article) => a.title.trim() !== '' || a.body.trim() !== ''
const ymd = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`

function ArticleSlot({ index, article, onChange, accent }: { index: number; article: Article; onChange: (a: Article) => void; accent: string }) {
  const [open, setOpen] = useState(index === 0 || filled(article))
  const [type, setType] = useState<CommentType>('thought')
  const [text, setText] = useState('')
  return (
    <article className={`ws-news${open ? ' open' : ''}`} style={{ ['--c' as string]: accent }}>
      <header>
        <span className="ws-news-num">{index + 1}</span>
        <input value={article.title} placeholder="뉴스 제목" onChange={(e) => onChange({ ...article, title: e.target.value })} />
        {article.comments.length > 0 && <span className="ws-news-count">💬 {article.comments.length}</span>}
        <button className="ws-x" aria-label={open ? '접기' : '펼치기'} onClick={() => setOpen(!open)}>
          {open ? '▴' : '▾'}
        </button>
      </header>
      {open && (
        <>
          <input className="ws-news-url" value={article.url} placeholder="기사 링크 (선택)" onChange={(e) => onChange({ ...article, url: e.target.value })} />
          <textarea className="ws-textarea ws-news-body" rows={6} value={article.body} placeholder="기사 내용을 복사해서 붙여 넣기" onChange={(e) => onChange({ ...article, body: e.target.value })} />

          <ul className="ws-thread">
            {article.comments.map((c) => {
              const t = TYPES.find((x) => x.id === c.type) ?? TYPES[0]
              return (
                <li key={c.id} style={{ ['--t' as string]: t.color }}>
                  <div>
                    <span className="ws-thread-type">{t.label}</span>
                    <time>{new Date(c.at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}</time>
                    <button className="ws-x" aria-label="댓글 삭제" onClick={() => onChange({ ...article, comments: article.comments.filter((x) => x.id !== c.id) })}>
                      ×
                    </button>
                  </div>
                  <p>{c.text}</p>
                </li>
              )
            })}
          </ul>
          <form
            className="ws-thread-form"
            onSubmit={(e) => {
              e.preventDefault()
              if (!text.trim()) return
              onChange({ ...article, comments: [...article.comments, { id: uid(), type, text: text.trim(), at: new Date().toISOString() }] })
              setText('')
            }}
          >
            <div className="ws-seg wrap">
              {TYPES.map((t) => (
                <button key={t.id} type="button" className={type === t.id ? 'on' : ''} style={type === t.id ? { background: t.color } : undefined} onClick={() => setType(t.id)}>
                  {t.label}
                </button>
              ))}
            </div>
            <textarea
              className="ws-textarea"
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                type === 'thought'
                  ? '이 기사에 대한 내 생각'
                  : type === 'rebut'
                    ? '기사의 주장을 내 논리로 반박'
                    : type === 'gpt'
                      ? 'GPT가 답변한 내용을 붙여 넣기'
                      : '이것들을 어떻게 연결 지을지 (다른 기사 · 수업 · 내 관점)'
              }
            />
            <button type="submit" style={{ background: accent, color: '#fff' }}>
              댓글 달기
            </button>
          </form>
        </>
      )}
    </article>
  )
}

export default function StrategyWorkspace({ accent }: { accent: string }) {
  const [news, setNews] = useLocalState<NewsData>('mvo-strategy-news', () => ({}))
  const [selected, setSelected] = useState(today())
  const [view, setView] = useState(() => {
    const d = new Date()
    return { y: d.getFullYear(), m: d.getMonth() }
  })

  const first = new Date(view.y, view.m, 1).getDay()
  const days = new Date(view.y, view.m + 1, 0).getDate()
  const day = news[selected] ?? emptyDay()
  const monthKey = ymd(view.y, view.m, 1).slice(0, 7)
  const monthArticles = Object.entries(news)
    .filter(([d]) => d.startsWith(monthKey))
    .flatMap(([, a]) => a)
    .filter(filled)
  const monthComments = monthArticles.reduce((s, a) => s + a.comments.length, 0)

  const update = (i: number, a: Article) => {
    const next = [...day]
    next[i] = a
    setNews({ ...news, [selected]: next })
  }
  const shift = (d: number) => {
    const dt = new Date(view.y, view.m + d, 1)
    setView({ y: dt.getFullYear(), m: dt.getMonth() })
  }

  return (
    <>
      <div className="ws-stats" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        <div>
          <strong>{monthArticles.length}</strong>
          <span>이번 달 기사</span>
        </div>
        <div>
          <strong>{monthComments}</strong>
          <span>이번 달 댓글</span>
        </div>
        <div>
          <strong>
            {day.filter(filled).length}/{SLOTS}
          </strong>
          <span>{selected.slice(5).replace('-', '/')} 읽음</span>
        </div>
      </div>

      <Section title="뉴스 달력" hint="날짜를 눌러 그날의 기사 6개 열기">
        <div className="ws-month-nav">
          <button onClick={() => shift(-1)} aria-label="이전 달">
            ‹
          </button>
          <strong>
            {view.y}년 {view.m + 1}월
          </strong>
          <button onClick={() => shift(1)} aria-label="다음 달">
            ›
          </button>
        </div>
        <div className="ws-cal">
          {['일', '월', '화', '수', '목', '금', '토'].map((w) => (
            <span key={w} className="ws-cal-w">
              {w}
            </span>
          ))}
          {Array.from({ length: first }, (_, i) => (
            <span key={`b${i}`} />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const key = ymd(view.y, view.m, i + 1)
            const count = (news[key] ?? []).filter(filled).length
            return (
              <button
                key={key}
                className={`ws-cal-d${key === selected ? ' sel' : ''}${key === today() ? ' today' : ''}`}
                style={{ ['--c' as string]: accent, ['--p' as string]: count / SLOTS }}
                onClick={() => setSelected(key)}
              >
                {i + 1}
                {count > 0 && <small>{count}</small>}
              </button>
            )
          })}
        </div>
      </Section>

      <Section title={`${selected} 뉴스`} hint="제목 → 기사 붙여넣기 → 댓글">
        {day.map((a, i) => (
          <ArticleSlot key={`${selected}-${i}`} index={i} article={a} onChange={(next) => update(i, next)} accent={accent} />
        ))}
      </Section>
    </>
  )
}
