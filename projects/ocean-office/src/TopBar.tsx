import { useEffect, useState } from 'react'
import { AGENTS, faceOf, type AgentId } from './agents'
import type { Health, Usage, UsageWindow } from './useOffice'

export type Panel = 'guide' | 'alerts' | 'access'

interface Props {
  activity: Partial<Record<AgentId, string>>
  counts: Record<AgentId, { review: number; queued: number }>
  openId: AgentId | null
  onPick: (id: AgentId) => void
  usage: Usage
  health: Health | null
  online: boolean | null
  remote: boolean
  phoneAlertsOn: boolean
  phoneAccessOn: boolean
  onPanel: (p: Panel) => void
  onToggleBoard: () => void
}

function Clock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000 * 15)
    return () => clearInterval(t)
  }, [])
  const date = now.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' })
  const time = now.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })
  return (
    <div className="clock" title={now.toLocaleString('ko-KR')}>
      <span className="clock-date">{date}</span>
      <strong>{time}</strong>
    </div>
  )
}

const resetText = (ms?: number) => {
  if (!ms) return ''
  const d = new Date(ms)
  return d.toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
}

/** 초기화까지 남은 시간: 45분 / 3시간 / 2일 */
const untilText = (ms: number, now: number) => {
  const m = Math.max(0, Math.round((ms - now) / 60000))
  if (m < 60) return `${m}분`
  const h = Math.round(m / 60)
  return h < 48 ? `${h}시간` : `${Math.round(h / 24)}일`
}

function Meter({ label, w, title }: { label: string; w: UsageWindow | null | undefined; title: string }) {
  const now = Date.now()
  const pct = w?.pct
  // 초기화 시각이 지났으면 예전 숫자는 의미가 없어요
  const stale = !!w && !!w.resetsAt && w.resetsAt < now
  const over = !stale && pct != null && pct >= 100
  const tone = stale || pct == null ? '' : over ? 'over' : pct >= 90 ? 'hot' : pct >= 70 ? 'warm' : ''
  const tip = stale
    ? `${title} · 이미 초기화됐어요. 직원이 다음에 일하면 새 숫자로 바뀌어요.`
    : w?.resetsAt ? `${title} · ${untilText(w.resetsAt, now)} 뒤 초기화` : title
  return (
    <span className={`meter ${tone} ${stale ? 'stale' : ''}`} title={tip}>
      <span className="meter-label">{label}</span>
      <span className="meter-bar"><i style={{ width: `${stale ? 0 : Math.min(pct ?? 0, 100)}%` }} /></span>
      <span className="meter-num">
        {pct == null ? '—' : stale ? '초기화됨' : over ? '한도 초과' : `${pct}%`}
      </span>
      {!stale && w?.resetsAt && (pct ?? 0) >= 70 ? <span className="meter-reset">↻{untilText(w.resetsAt, now)}</span> : null}
    </span>
  )
}

function UsageBox({ usage, health, online }: { usage: Usage; health: Health | null; online: boolean | null }) {
  const c = usage.claude
  const g = usage.gpt
  let claudeNote = ''
  if (online === false) claudeNote = '서버 꺼짐'
  else if (health && !health.installed) claudeNote = 'claude 없음'
  else if (health && !health.loggedIn) claudeNote = '로그인 필요'
  const gptWindow = g?.windowMinutes ? (g.windowMinutes >= 1440 ? `${Math.round(g.windowMinutes / 1440)}일` : `${Math.round(g.windowMinutes / 60)}시간`) : ''
  return (
    <div className="usage">
      <div className={`usage-row ${claudeNote ? 'bad' : ''}`}>
        <b
          className="usage-refresh"
          title="눌러서 사용량 새로 받기"
          onClick={() => fetch('/api/usage/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {})}
        >Claude</b>
        {claudeNote ? (
          <span className="usage-note">{claudeNote}</span>
        ) : (
          <>
            <Meter label="5시간" w={c?.fiveHour} title={c?.fiveHour ? `5시간 사용량 · ${resetText(c.fiveHour.resetsAt)} 초기화` : '직원이 일을 한 번 하면 보여요'} />
            <Meter label="주간" w={c?.sevenDay} title={c?.sevenDay ? `주간 사용량 · ${resetText(c.sevenDay.resetsAt)} 초기화` : '직원이 일을 한 번 하면 보여요'} />
            {usage.claudeLimit && usage.claudeLimit.until > Date.now() && (
              <span className="usage-fallback" title={`Claude 한도가 차서 ${resetText(usage.claudeLimit.until)}까지 GPT로 대신 일해요. (몽실은 영상 커넥터 때문에 기다려요)`}>
                → GPT 대신
              </span>
            )}
          </>
        )}
      </div>
      <div className="usage-row">
        <b>GPT</b>
        {health?.gpt && !health.gpt.loggedIn ? (
          <span className="usage-note bad-note" title="터미널에서 codex login 을 실행해 주세요">로그인 필요</span>
        ) : g?.connected ? (
          <Meter
            label={gptWindow || '사용'}
            w={{ pct: g.pct ?? 0, resetsAt: g.resetsAt ?? 0 }}
            title={`Codex 기록 기준${g.plan ? ` (${g.plan})` : ''} · ${resetText(g.resetsAt)} 초기화 · ${resetText(g.updatedAt)} 확인`}
          />
        ) : (
          <span className="usage-note" title="이 PC에서 Codex(ChatGPT)를 쓴 기록이 없어요">연결 안 됨</span>
        )}
      </div>
    </div>
  )
}

export function TopBar(p: Props) {
  return (
    <header className="topbar">
      <div className="topbar-left">
        <button className="btn small icon board-toggle" onClick={p.onToggleBoard} aria-label="작업 보드 열기">▤</button>
        <h1 className="brand">
          <span className="brand-wave">🌊</span> Ocean Company
        </h1>
        <nav className="staff" aria-label="직원">
          {AGENTS.map((a) => {
            const doing = p.activity[a.id]
            const review = p.counts[a.id]?.review ?? 0
            return (
              <button
                key={a.id}
                className={`staff-btn ${doing ? 'busy' : ''} ${p.openId === a.id ? 'on' : ''}`}
                style={{ '--agent': a.color } as React.CSSProperties}
                onClick={() => p.onPick(a.id)}
                title={`${a.name} · ${a.role} — ${doing ? `${doing}…` : '대기 중'}`}
              >
                <img className="face tiny" src={faceOf(a.id)} alt="" />
                <span>{a.name}</span>
                {doing && <i className="busy-dot" aria-label="일하는 중" />}
                {!doing && review > 0 && <em className="badge" aria-label={`확인 대기 ${review}개`}>{review}</em>}
              </button>
            )
          })}
        </nav>
      </div>

      <div className="topbar-right">
        <UsageBox usage={p.usage} health={p.health} online={p.online} />
        <button className="btn small" onClick={() => p.onPanel('guide')} title="작업 가이드">📖<span className="lbl"> 작업 가이드</span></button>
        {!p.remote && (
          <>
            <button className={`btn small ${p.phoneAlertsOn ? 'lit' : ''}`} onClick={() => p.onPanel('alerts')} title="휴대폰 알림">
              🔔<span className="lbl"> 휴대폰 알림{p.phoneAlertsOn ? ' 켜짐' : ''}</span>
            </button>
            <button className={`btn small ${p.phoneAccessOn ? 'lit' : ''}`} onClick={() => p.onPanel('access')} title="휴대폰 접속">
              📱<span className="lbl"> 휴대폰 접속{p.phoneAccessOn ? ' 켜짐' : ''}</span>
            </button>
          </>
        )}
        <Clock />
      </div>
    </header>
  )
}
