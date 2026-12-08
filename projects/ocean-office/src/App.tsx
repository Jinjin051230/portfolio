import { useMemo, useState } from 'react'
import './App.css'
import { AGENTS, AGENT_BY_ID, faceOf, placeOf, spriteOf, type AgentId } from './agents'
import { ChatPanel } from './ChatPanel'
import { GuidePanel, PhoneAccessPanel, PhoneAlertsPanel } from './Panels'
import { TopBar, type Panel } from './TopBar'
import { useOffice } from './useOffice'
import { typicalTimes } from './time'
import { WorkBoard } from './WorkBoard'

/** 채팅창 머리에 보여 줄 '어떻게 일하는지' 안내 */
function engineNote(id: AgentId, health: ReturnType<typeof useOffice>['health']) {
  if (AGENT_BY_ID[id].leader) return '👑 팀장 — 직접 만들지 않고 팀원에게 나눠 맡겨요'
  if (id === 'fish') return health?.gpt && !health.gpt.loggedIn ? 'GPT 로그인 필요 (codex login)' : 'GPT(ChatGPT)로 이미지를 만들어요'
  if (id === 'seal') {
    const names = (health?.videoConnectors ?? []).map((n) => n.replace(/^claude\.ai /, ''))
    return names.length ? `🎬 ${names.join(' · ')}` : '영상 커넥터 없음'
  }
  return undefined
}

export default function App() {
  const office = useOffice()
  const [openId, setOpenId] = useState<AgentId | null>(null)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [boardOpen, setBoardOpen] = useState(false) // 좁은 화면에서만 씀
  const open = openId ? AGENT_BY_ID[openId] : null
  const typical = useMemo(() => typicalTimes(office.tasks), [office.tasks])

  // '확인 대기'는 사장님이 작업 보드에서 ✓ 를 눌러야만 '완료'로 옮겨요. (채팅을 열어도 그대로)

  const pick = (id: AgentId) => {
    setOpenId(id)
    setBoardOpen(false)
  }

  return (
    <div className={`app ${open ? 'has-chat' : ''}`}>
      <TopBar
        activity={office.activity}
        counts={office.counts}
        openId={openId}
        onPick={pick}
        usage={office.usage}
        health={office.health}
        online={office.online}
        remote={office.remote}
        phoneAlertsOn={office.phoneAlerts.enabled}
        phoneAccessOn={office.phoneAccessOn}
        onPanel={setPanel}
        onToggleBoard={() => setBoardOpen((v) => !v)}
      />

      <div className="main">
        <WorkBoard tasks={office.tasks} onOpen={pick} onAck={office.ack} open={boardOpen} onClose={() => setBoardOpen(false)} />

        <main className="sea">
          <div className="stage">
            <img className="backdrop" src="/ocean/background.webp" alt="" draggable={false} />
            {AGENTS.map((a, i) => {
              const doing = office.asking[a.id] ? '🙋 사장님 답을 기다려요' : office.activity[a.id]
              const done = !doing && office.justDone[a.id]
              const p = placeOf(a.id)
              return (
                <button
                  key={a.id}
                  className={`animal ${a.grounded ? 'grounded' : ''} ${a.tagAt === 'right' ? 'tag-right' : ''} ${doing ? 'busy' : ''} ${openId === a.id ? 'selected' : ''}`}
                  style={
                    {
                      left: `${p.left}%`,
                      top: `${p.top}%`,
                      width: `${p.width}%`,
                      height: `${p.height}%`,
                      '--agent': a.color,
                      '--breath': `${3.8 + (i % 4) * 0.4}s`,
                      '--delay': `${i * -0.9}s`,
                    } as React.CSSProperties
                  }
                  onClick={() => pick(a.id)}
                  aria-label={`${a.name} · ${a.role}와 대화하기 (${doing ?? '대기 중'})`}
                >
                  <span className={`thought ${doing ? 'busy' : done ? 'done' : ''}`}>
                    <span className="t">{doing ? `${doing}…` : done ? '완료!' : '대기 중'}</span>
                  </span>
                  <img className="sprite" src={spriteOf(a.id)} alt="" draggable={false} />
                  <span className="tag">{a.name} · {a.role}</span>
                </button>
              )
            })}
          </div>

          {/* 휴대폰에서만 보여요: 바다 그림 아래 직원 상태 목록 */}
          <ul className="staff-list" aria-label="직원 상태">
            {AGENTS.map((a) => {
              const doing = office.asking[a.id] ? '🙋 사장님 답을 기다려요' : office.activity[a.id]
              const c = office.counts[a.id]
              return (
                <li key={a.id}>
                  <button
                    className={`staff-row ${doing ? 'busy' : ''} ${openId === a.id ? 'on' : ''}`}
                    style={{ '--agent': a.color } as React.CSSProperties}
                    onClick={() => pick(a.id)}
                  >
                    <img className="face small" src={faceOf(a.id)} alt="" />
                    <span className="staff-row-name">
                      <b>{a.name}</b> <small>{a.role}</small>
                    </span>
                    <span className="staff-row-state">{doing ? `${doing}…` : office.justDone[a.id] ? '완료!' : '대기 중'}</span>
                    {c?.review ? <span className="staff-row-badge" title="확인 대기">{c.review}</span> : null}
                    {c?.queued ? <span className="staff-row-q">+{c.queued}</span> : null}
                  </button>
                </li>
              )
            })}
          </ul>

          {office.online === false && (
            <div className="offline win small">로컬 서버에 연결할 수 없어요. 바탕화면의 Ocean Company를 다시 눌러 주세요.</div>
          )}

          <div className="toasts" aria-live="polite">
            {office.toasts.map((t) => (
              <button
                key={t.id}
                className={`toast win ${t.ok ? '' : 'bad'}`}
                onClick={() => {
                  pick(t.agentId)
                  office.dismissToast(t.id)
                }}
              >
                <img className="face tiny" src={faceOf(t.agentId)} alt="" />
                <span>{t.text}</span>
              </button>
            ))}
          </div>
        </main>

        {open && (
          <ChatPanel
            key={open.id}
            agent={open}
            tasks={office.chatOf(open.id)}
            allTasks={office.tasks}
            activity={office.activity[open.id]}
            queued={office.counts[open.id]?.queued ?? 0}
            typicalMs={typical[open.id]?.ms}
            engineNote={engineNote(open.id, office.health)}
            earlier={office.earlierOf(open.id)}
            modelInfo={office.models[open.id]}
            folderState={office.folderState}
            remote={office.remote}
            onSetFolder={(p) => office.setFolder(open.id, p)}
            onPickFolder={() => office.pickFolder(open.id)}
            onOpenFolder={office.openFolder}
            onModel={(m) => office.setModel(open.id, m)}
            onSend={(t, files, draftFirst) => office.send(open.id, t, files, draftFirst)}
            onDecide={office.decide}
            onAnswer={office.answer}
            onSay={office.say}
            onCancel={office.cancel}
            onReset={() => office.reset(open.id)}
            onRollover={() => office.rollover(open.id)}
            onClose={() => setOpenId(null)}
          />
        )}
      </div>

      {panel === 'guide' && <GuidePanel onClose={() => setPanel(null)} />}
      {panel === 'alerts' && (
        <PhoneAlertsPanel onClose={() => setPanel(null)} onChange={(enabled, topic) => office.setPhoneAlerts({ enabled, topic })} />
      )}
      {panel === 'access' && <PhoneAccessPanel onClose={() => setPanel(null)} onChange={office.setPhoneAccessOn} />}
    </div>
  )
}
