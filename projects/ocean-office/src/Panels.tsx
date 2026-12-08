import { useEffect, useState, type ReactNode } from 'react'
import { AGENTS, TEAMS, faceOf, type TeamId } from './agents'

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="modal-back" onClick={onClose}>
      <section className={`modal win ${wide ? 'wide' : ''}`} role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <h2>{title}</h2>
          <button className="btn small icon" onClick={onClose} aria-label="닫기">✕</button>
        </header>
        <div className="modal-body">{children}</div>
      </section>
    </div>
  )
}

const post = (path: string, body: unknown = {}) =>
  fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json())

// ───────── 작업 가이드 ─────────
export function GuidePanel({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="📖 작업 가이드" onClose={onClose} wide>
      <h3>이렇게 써요</h3>
      <ol>
        <li>바다에 있는 동물이나, 위쪽 막대의 직원 이름을 눌러 채팅창을 열어요.</li>
        <li>할 일을 적고 <b>보내기</b>. 그 직원이 이 PC에 로그인된 Claude로 실제로 일해요.</li>
        <li>일하는 동안 머리 위 말풍선과 왼쪽 <b>작업 보드</b>에서 진행 상황을 볼 수 있어요.</li>
        <li>끝나면 알림이 와요. 만든 그림은 채팅에 바로 보이고, 파일은 직원 책상(<code>workspace/직원</code>)에 저장돼요.</li>
      </ol>

      <h3>작업 보드 칸</h3>
      <ul className="guide-cols">
        <li><b>📣 보고</b> — 범팀장이 사장님께 올린 보고. 읽고 ✓ 를 누르면 완료로 가요.</li>
        <li><b>맡긴 일</b> — 직원이 앞의 일을 하는 중이라 순서를 기다리는 일</li>
        <li><b>진행 중</b> — 지금 하고 있는 일</li>
        <li><b>확인 대기</b> — ① 사장님 선택·허락이 필요한 일 (눌러서 고르면 이어서 일해요) ② 끝난 결과를 팀장이 확인하는 중인 일 (제작 팀원은 가람 → 범팀장, 다른 팀원은 범팀장). 범팀장 보고가 올라가면 완료로 가요.</li>
        <li><b>완료</b> — 확인까지 끝난 일</li>
      </ul>
      <p className="muted">칸 제목을 누르면 접고 펼 수 있고, 보드 오른쪽 끝을 끌면 폭이 바뀌어요. (두 번 누르면 원래 폭)</p>

      <h3>팀과 맡기기 좋은 일</h3>
      <div className="guide-teams">
        {(Object.keys(TEAMS) as TeamId[]).map((team) => (
          <div key={team} className="guide-team">
            <h4>{TEAMS[team]}</h4>
            {AGENTS.filter((a) => a.team === team).map((a) => (
              <div key={a.id} className="guide-agent" style={{ '--agent': a.color } as React.CSSProperties}>
                <img className="face tiny" src={faceOf(a.id)} alt="" />
                <div>
                  <b>{a.name} · {a.role}</b>
                  <p>예: {a.examples[0]}</p>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>

      <h3>특별한 직원</h3>
      <ul>
        <li><b>일 흐름</b>: 사장님 → <b>범팀장</b>(일 쪼개기) → <b>가람</b>(제작 일 검토·배분·이미지→영상 순서) → 해롱·꼬마·몽실. 팀원 결과가 다 오면 가람이 <b>자동으로 검수</b>하고, 통과하면 범팀장에게 넘어가요. 범팀장이 최종 검수해서 사장님께 정리해 드려요.</li>
        <li>검수에서 고칠 점이 있으면 팀장이 다시 맡겨요. 검수는 한 팀장당 최대 2번이에요.</li>
        <li>순서가 있는 일은 작업 보드에 '⏳ 꼬마 끝나면 시작'처럼 보여요.</li>
        <li><b>꼬마(GPT 이미지)</b>는 <b>GPT(ChatGPT 계정)</b>로 이미지를 만들어요. 받은 문장을 한 글자도 바꾸지 않고 그대로 넘겨요.</li>
        <li><b>해롱(상세페이지)</b>·<b>무니(카드뉴스)</b>가 만든 페이지와 <b>몽실</b>의 모션그래픽은 채팅에서 바로 미리 볼 수 있어요.</li>
        <li><b>몽실(영상)</b>은 영상 커넥터(Higgsfield, 빠나나 AI)를 써요. 만들기 전에 <b>길이·비율·해상도</b>를 꼭 여쭤봐요. 배경음악은 음악 커넥터가 있을 때만 만들고, 없으면 기획서로 정리해요.</li>
        <li><b>느긋(비서)</b>에게 "요즘 회사에서 무슨 일 있어?"라고 물으면 전체 진행 상황을 쉽게 설명해 줘요.</li>
        <li>크레딧이 드는 작업은 채팅에 <b>🙋 허락 / 거절</b> 버튼이 떠요. 누르기 전에는 진행하지 않아요. 30분 동안 답이 없으면 취소돼요.</li>
        <li>잔액·모델 목록 보기처럼 크레딧이 안 드는 작업은 묻지 않고 바로 해요.</li>
      </ul>

      <h3>알아 두면 좋아요</h3>
      <ul>
        <li>채팅 입력칸의 <b>📎</b> 로 참고 그림을 붙일 수 있어요. 끌어 놓거나 붙여넣어도 돼요. (한 번에 6장까지)</li>
        <li>직원은 대화를 기억해요. 처음부터 다시 하려면 채팅창의 <b>새 대화</b>를 눌러요.</li>
        <li>직원은 파일 읽기·쓰기와 웹 검색만 할 수 있어요. 터미널 명령은 막혀 있어요.</li>
        <li>직원이 일할 때는 쓰지 않는 플러그인·커넥터를 꺼 둬요. 평소 Claude 설정은 그대로예요.</li>
        <li>창을 닫아도 직원은 하던 일을 끝까지 해요. 다시 열면 보드에서 결과를 볼 수 있어요.</li>
        <li>위쪽 사용량: Claude는 5시간·주간, GPT는 이 PC의 Codex 기록 기준이에요.</li>
      </ul>
    </Modal>
  )
}

// ───────── 휴대폰 알림 (ntfy) ─────────
interface AlertsInfo { enabled: boolean; topic: string | null; subscribeUrl?: string | null; qr?: string | null }

export function PhoneAlertsPanel({ onClose, onChange }: { onClose: () => void; onChange: (enabled: boolean, topic: string | null) => void }) {
  const [info, setInfo] = useState<AlertsInfo | null>(null)
  const [busy, setBusy] = useState(false)
  const [test, setTest] = useState('')

  // 지금 상태 읽기 (켜져 있으면 QR 도 받아요)
  useEffect(() => {
    fetch('/api/state').then((r) => r.json()).then((s) => {
      if (s.phoneAlerts.enabled) post('/api/settings/phone-alerts', { enabled: true }).then(setInfo)
      else setInfo({ enabled: false, topic: s.phoneAlerts.topic })
    })
  }, [])

  const toggle = async (enabled: boolean) => {
    setBusy(true)
    const r = await post('/api/settings/phone-alerts', { enabled })
    setInfo(r)
    onChange(r.enabled, r.topic)
    setBusy(false)
  }

  return (
    <Modal title="🔔 휴대폰 알림" onClose={onClose}>
      <p>직원이 일을 끝내면 휴대폰으로 알림을 보내요. 무료 알림 앱 <b>ntfy</b>를 써요.</p>
      {!info ? (
        <p className="muted">불러오는 중…</p>
      ) : !info.enabled ? (
        <>
          <ul className="muted small-list">
            <li>알림은 ntfy.sh 공개 서버를 거쳐 휴대폰으로 가요.</li>
            <li>보내는 내용은 <b>누가 일을 끝냈는지</b>뿐이에요. 맡긴 일 내용이나 결과는 보내지 않아요.</li>
            <li>켜면 나만 아는 긴 알림 주소(토픽)를 만들어요. 이 주소는 다른 사람과 공유하지 마세요.</li>
          </ul>
          <button className="btn" disabled={busy} onClick={() => toggle(true)}>휴대폰 알림 켜기</button>
        </>
      ) : (
        <>
          <div className="qr-row">
            {info.qr && <div className="qr" dangerouslySetInnerHTML={{ __html: info.qr }} />}
            <ol>
              <li>휴대폰에 <b>ntfy</b> 앱을 설치해요. (App Store · Play 스토어)</li>
              <li>앱에서 <b>+</b> 를 누르고 아래 주소를 구독해요. (QR을 찍으면 바로 열려요)</li>
              <li>아래 <b>테스트 알림</b>으로 잘 오는지 확인해요.</li>
            </ol>
          </div>
          <p className="topic">주소: <code>{info.topic}</code></p>
          <div className="row">
            <button className="btn" onClick={async () => {
              setTest('보내는 중…')
              const r = await post('/api/settings/phone-alerts/test')
              setTest(r.ok ? '보냈어요! 휴대폰을 확인해 보세요.' : `못 보냈어요: ${r.error}`)
            }}>테스트 알림</button>
            <button className="btn" disabled={busy} onClick={() => toggle(false)}>알림 끄기</button>
          </div>
          {test && <p className="muted">{test}</p>}
        </>
      )}
    </Modal>
  )
}

// ───────── 휴대폰 접속 ─────────
interface Addr { kind: 'tailscale' | 'wifi'; label: string; host: string; url: string }
interface AccessInfo {
  enabled: boolean
  addresses?: Addr[]
  qr?: string | null
  code?: { value: string; expiresAt: number }
  tailscale?: { running: boolean; ip?: string; peers?: { name: string; os: string; online: boolean }[] } | null
}

export function PhoneAccessPanel({ onClose, onChange }: { onClose: () => void; onChange: (enabled: boolean) => void }) {
  const [info, setInfo] = useState<AccessInfo | null>(null)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  const load = () => fetch('/api/settings/phone-access').then((r) => r.json()).then(setInfo).catch(() => setInfo({ enabled: false }))
  useEffect(() => { load() }, [])
  // 남은 시간 표시 + 숫자 시간이 지나면 새로 받아요
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    if (info?.code && info.code.expiresAt <= now) load()
  }, [now, info])

  const set = async (enabled: boolean, renew = false) => {
    setBusy(true)
    const r = await post('/api/settings/phone-access', { enabled, renew })
    setInfo(r)
    onChange(r.enabled)
    setBusy(false)
  }
  const newCode = async () => setInfo(await post('/api/settings/phone-access/code'))

  const ts = info?.tailscale
  const tsAddr = info?.addresses?.find((a) => a.kind === 'tailscale')
  const left = info?.code ? Math.max(0, Math.round((info.code.expiresAt - now) / 1000)) : 0

  return (
    <Modal title="📱 휴대폰 접속" onClose={onClose}>
      {!info ? (
        <p className="muted">불러오는 중…</p>
      ) : !info.enabled ? (
        <>
          <p>휴대폰에서 Ocean Company를 열어 일을 시키고 보드를 볼 수 있어요.</p>
          <ul className="muted small-list">
            <li><b>Tailscale</b>을 맥과 휴대폰에 같은 계정으로 켜 두면, 휴대폰이 어느 와이파이·LTE 에 있어도 들어올 수 있어요. {ts?.running ? '✅ 이 맥은 Tailscale 이 켜져 있어요.' : '⚠️ 이 맥은 아직 Tailscale 이 꺼져 있어요.'}</li>
            <li>Tailscale 없이도 맥과 같은 와이파이면 들어올 수 있어요 (학교·회사 와이파이는 막힐 수 있어요).</li>
            <li>들어올 때 QR 을 찍거나 6자리 숫자를 넣어요. 숫자는 10분마다 바뀌고 한 번 쓰면 바뀌어요.</li>
          </ul>
          <button className="btn" disabled={busy} onClick={() => set(true)}>휴대폰 접속 켜기</button>
        </>
      ) : (
        <>
          <div className={`ts-status ${ts?.running ? 'ok' : ''}`}>
            {ts?.running
              ? <>✅ Tailscale 켜짐 — 휴대폰이 어디에 있어도 돼요{ts.peers?.length ? ` (연결된 기기: ${ts.peers.filter((p) => p.online).map((p) => p.name).join(', ') || '없음'})` : ''}</>
              : <>⚠️ 이 맥의 Tailscale 이 꺼져 있어요. 같은 와이파이에서만 들어올 수 있어요. 메뉴 막대의 Tailscale 에서 켜 주세요.</>}
          </div>
          <h3>방법 1. 휴대폰 카메라로 QR 찍기</h3>
          <div className="qr-row">
            {info.qr ? <div className="qr" dangerouslySetInnerHTML={{ __html: info.qr }} /> : <p>연결 주소를 찾지 못했어요.</p>}
            <ol>
              {tsAddr ? <li>휴대폰에서도 <b>Tailscale 을 켜요</b> (같은 계정).</li> : <li>휴대폰을 이 맥과 <b>같은 와이파이</b>에 연결해요.</li>}
              <li>카메라로 QR 을 찍으면 바로 열려요.</li>
              <li>공유 → <b>홈 화면에 추가</b>하면 앱처럼 쓸 수 있어요.</li>
            </ol>
          </div>
          <h3>방법 2. 주소를 열고 6자리 숫자 넣기</h3>
          <div className="addr-list">
            {info.addresses?.map((a) => (
              <div key={a.url} className={`addr ${a.kind}`}>
                <span className="addr-label">{a.label}</span>
                <code>{a.url}</code>
              </div>
            ))}
          </div>
          {info.code && (
            <div className="pair-code">
              <span className="pc-num">{info.code.value.slice(0, 3)} {info.code.value.slice(3)}</span>
              <span className="pc-left">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} 남음</span>
              <button className="btn small" onClick={newCode}>새 숫자</button>
            </div>
          )}
          <p className="muted">QR 과 숫자는 이 맥에서만 보여요. 다른 사람에게 보여 주지 마세요.</p>
          <div className="row">
            <button className="btn" disabled={busy} onClick={() => set(true, true)} title="이미 들어온 휴대폰도 다시 들어와야 해요">열쇠 새로 만들기</button>
            <button className="btn" disabled={busy} onClick={() => set(false)}>휴대폰 접속 끄기</button>
          </div>
        </>
      )}
    </Modal>
  )
}
