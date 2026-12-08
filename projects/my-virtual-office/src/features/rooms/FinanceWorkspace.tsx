import { useState } from 'react'
import type { FormEvent } from 'react'
import { today, uid, useLocalState } from '../../lib/storage'
import { ItemList, Section } from './common'
import type { Item } from './common'

/* Finance Room: 개인 예산 · 수입/지출 + 관심 종목 · 시장 메모 */

type Kind = '지출' | '수입'

interface Tx {
  id: string
  date: string
  kind: Kind
  category: string
  amount: number
  memo: string
}

interface FinanceData {
  txs: Tx[]
  budget: number
  watch: Item[]
  market: string
}

const CATEGORIES: Record<Kind, string[]> = {
  지출: ['식비', '카페', '교통', '쇼핑', '구독', '학업', '주거', '기타'],
  수입: ['알바', '용돈', '장학금', '투자', '기타'],
}

const money = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`

export default function FinanceWorkspace({ accent }: { accent: string }) {
  const [data, setData] = useLocalState<FinanceData>('mvo-finance', () => ({ txs: [], budget: 800, watch: [], market: '' }))
  const [month, setMonth] = useState(today().slice(0, 7))
  const [kind, setKind] = useState<Kind>('지출')
  const [category, setCategory] = useState('식비')
  const [amount, setAmount] = useState('')
  const [memo, setMemo] = useState('')
  const [date, setDate] = useState(today())

  const monthTxs = data.txs.filter((t) => t.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date))
  const income = monthTxs.filter((t) => t.kind === '수입').reduce((a, t) => a + t.amount, 0)
  const spend = monthTxs.filter((t) => t.kind === '지출').reduce((a, t) => a + t.amount, 0)
  const byCat = CATEGORIES.지출.map((c) => ({ c, v: monthTxs.filter((t) => t.kind === '지출' && t.category === c).reduce((a, t) => a + t.amount, 0) })).filter((x) => x.v > 0)
  const maxCat = Math.max(1, ...byCat.map((x) => x.v))
  const budgetPct = data.budget > 0 ? Math.min(100, (spend / data.budget) * 100) : 0

  const add = (e: FormEvent) => {
    e.preventDefault()
    const n = Number(amount)
    if (!(n > 0)) return
    setData({ ...data, txs: [{ id: uid(), date, kind, category, amount: n, memo: memo.trim() }, ...data.txs] })
    setAmount('')
    setMemo('')
  }
  const shiftMonth = (d: number) => {
    const [y, m] = month.split('-').map(Number)
    const dt = new Date(y, m - 1 + d, 1)
    setMonth(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`)
  }

  return (
    <>
      <div className="ws-month-nav">
        <button onClick={() => shiftMonth(-1)} aria-label="이전 달">
          ‹
        </button>
        <strong>{month.replace('-', '년 ')}월</strong>
        <button onClick={() => shiftMonth(1)} aria-label="다음 달">
          ›
        </button>
      </div>

      <div className="ws-stats" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        <div>
          <strong style={{ color: '#2F9E44' }}>{money(income)}</strong>
          <span>수입</span>
        </div>
        <div>
          <strong style={{ color: '#E03131' }}>{money(spend)}</strong>
          <span>지출</span>
        </div>
        <div>
          <strong>{money(income - spend)}</strong>
          <span>남은 돈</span>
        </div>
      </div>

      <Section title="이번 달 예산" hint={`${budgetPct.toFixed(0)}% 사용`}>
        <div className="ws-progress" style={{ ['--c' as string]: budgetPct > 90 ? '#E03131' : accent, height: 12 }}>
          <i style={{ width: `${budgetPct}%` }} />
        </div>
        <label className="ws-until" style={{ marginTop: 8 }}>
          월 예산 $
          <input type="number" min={0} value={data.budget} onChange={(e) => setData({ ...data, budget: Number(e.target.value) || 0 })} />
        </label>
        {byCat.length > 0 && (
          <ul className="ws-cat-bars">
            {byCat.map(({ c, v }) => (
              <li key={c}>
                <span>{c}</span>
                <i style={{ width: `${(v / maxCat) * 100}%`, background: accent }} />
                <b>{money(v)}</b>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="수입 · 지출 기록">
        <form onSubmit={add} className="ws-inline-form">
          <div className="ws-seg">
            {(['지출', '수입'] as Kind[]).map((k) => (
              <button
                key={k}
                type="button"
                className={kind === k ? 'on' : ''}
                onClick={() => {
                  setKind(k)
                  setCategory(CATEGORIES[k][0])
                }}
              >
                {k}
              </button>
            ))}
          </div>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="ws-short">
            {CATEGORIES[kind].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="금액 ($)" className="ws-short" />
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="ws-date" />
          <input value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="메모" />
          <button type="submit" style={{ background: accent }}>
            기록
          </button>
        </form>
        <ul className="ws-tx">
          {monthTxs.map((t) => (
            <li key={t.id}>
              <time>{t.date.slice(5)}</time>
              <span className="ws-kind">{t.category}</span>
              <span className="ws-item-text">{t.memo}</span>
              <b style={{ color: t.kind === '수입' ? '#2F9E44' : '#E03131' }}>
                {t.kind === '수입' ? '+' : '−'}
                {money(t.amount)}
              </b>
              <button className="ws-x" aria-label="삭제" onClick={() => setData({ ...data, txs: data.txs.filter((x) => x.id !== t.id) })}>
                ×
              </button>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="관심 종목 · 기업" hint="실적 발표 등 날짜와 함께">
        <ItemList items={data.watch} onChange={(watch) => setData({ ...data, watch })} placeholder="예: NVDA – 실적 발표" withDue checkable={false} />
      </Section>
      <Section title="시장 · 경제 뉴스 메모">
        <textarea className="ws-textarea" rows={4} value={data.market} onChange={(e) => setData({ ...data, market: e.target.value })} placeholder="금리, 환율, 읽은 기사 요약 등" />
      </Section>
    </>
  )
}
