import { useState } from 'react'
import { today, uid, useLocalState } from '../../lib/storage'
import { roomLayouts } from '../../scenes/RoomLayout'
import type { RoomId } from '../../scenes/roomThemes'
import { Section } from './common'
import { useCloudPeople } from '../identity/cloudPeople'
import type { CloudPerson } from '../identity/cloudPeople'

/* Lounge: 들어온 사람 · 들어오고 싶은 사람을 관리하는 방. 모든 방문자는 여기서 시작.
 * ⚠️ 지금은 이 브라우저에만 저장되는 설계 미리보기. 실제 승인·차단은 서버(Supabase) 연결 후 적용. */

type MemberStatus = 'invited' | 'pending_approval' | 'active' | 'rejected' | 'suspended' | 'blocked'
type Visibility = 'private' | 'members_only' | 'link_access'

interface Person {
  id: string
  name: string
  email: string
  status: MemberStatus
  rooms: RoomId[]
  expiresAt: string
  since: string
  /** 승인된 날 (승인 후 거절된 사람을 구분) */
  approvedAt?: string
  rejectedAt?: string
  /** 어디서 거절됐는지: 초대 취소 · 가입 거절 · 승인 후 거절 */
  rejectedFrom?: 'invite' | 'application' | 'member'
}

const REJECT_LABEL = { invite: '초대 취소', application: '가입 거절', member: '승인 후 거절' } as const

interface ShareLink {
  id: string
  room: RoomId
  token: string
  expiresAt: string
  status: 'active' | 'expired' | 'revoked'
}

interface GuestSession {
  id: string
  label: string
  linkId: string
  status: 'active' | 'expired' | 'revoked'
  since: string
}

interface LoungeData {
  people: Person[]
  links: ShareLink[]
  guests: GuestSession[]
  visibility: Partial<Record<RoomId, Visibility>>
  log: { id: string; text: string; at: string }[]
  /** 모두가 쓰는 하나의 입장 링크 */
  entry?: { token: string; active: boolean; at: string }
}

const ROOM_IDS = roomLayouts.map((r) => r.id)
const STATUS_LABEL: Record<MemberStatus, string> = {
  invited: '초대됨',
  pending_approval: '승인 대기 👻',
  active: '활동 중',
  rejected: '거절됨',
  suspended: '일시 정지',
  blocked: '차단됨',
}

const isExpired = (date: string) => !!date && date < today()

export default function LoungeWorkspace({ accent }: { accent: string }) {
  const [data, setData] = useLocalState<LoungeData>('mvo-lounge', () => ({
    people: [],
    links: [],
    guests: [],
    visibility: { lounge: 'link_access', study: 'private', studyM: 'private', project: 'members_only', challenge: 'private', creative: 'members_only', meeting: 'members_only' },
    log: [],
  }))
  const [approveUntil, setApproveUntil] = useState<Record<string, string>>({})

  const entry = data.entry ?? { token: 'welcome', active: true, at: today() }
  const logged = (d: LoungeData, text: string): LoungeData => ({ ...d, log: [{ id: uid(), text, at: new Date().toISOString() }, ...d.log].slice(0, 50) })
  // Supabase 연결 시: 실제 로그인한 사람들(profiles) · 활동 기록(activity_log)
  const cloud = useCloudPeople(true)
  const allPeople: Person[] = cloud ? (cloud.people as unknown as Person[]) : data.people
  const logItems = cloud ? cloud.log : data.log
  const setPerson = (id: string, p: Partial<Person>, msg: string) =>
    cloud
      ? void cloud.setPerson(id, p as Partial<CloudPerson>, msg)
      : setData((d) => logged({ ...d, people: d.people.map((x) => (x.id === id ? { ...x, ...p } : x)) }, msg))
  const removePerson = (id: string, msg: string) =>
    cloud ? void cloud.removePerson(id, msg) : setData((d) => logged({ ...d, people: d.people.filter((x) => x.id !== id) }, msg))

  const pending = allPeople.filter((p) => p.status === 'pending_approval' || p.status === 'invited')
  const members = allPeople.filter((p) => ['active', 'suspended', 'blocked'].includes(p.status))
  // 승인 후 거절된 사람이 먼저
  const rejected = allPeople
    .filter((p) => p.status === 'rejected')
    .sort((a, b) => Number(!!b.approvedAt || b.rejectedFrom === 'member') - Number(!!a.approvedAt || a.rejectedFrom === 'member'))

  return (
    <>
      <div className="ws-banner">
        {cloud ? (
          <>
            🛋️ 모든 방문자는 <b>Lounge</b>에서 시작해요. <b>Google로 로그인</b>하면 여기 승인 요청으로 들어오고, 승인 · 거절 · 차단은 바로 적용돼요.
          </>
        ) : (
          <>
            🛋️ 모든 방문자는 <b>Lounge</b>에서 시작해요. 지금은 이 브라우저에만 저장되는 <b>관리 화면 미리보기</b>이고, 실제 승인·차단·세션 종료는 서버 연결 후 적용돼요.
          </>
        )}
      </div>

      <div className="ws-stats">
        <div>
          <strong>{pending.length}</strong>
          <span>승인 대기</span>
        </div>
        <div>
          <strong>{members.filter((m) => m.status === 'active' && !isExpired(m.expiresAt)).length}</strong>
          <span>활동 회원</span>
        </div>
        <div>
          <strong>{rejected.length}</strong>
          <span>거절</span>
        </div>
        <div>
          <strong>{members.filter((m) => m.status === 'blocked').length}</strong>
          <span>차단</span>
        </div>
      </div>

      <Section title="들어오고 싶은 사람 (Apply)" hint="승인 전에는 유령 · 열람만">
        {pending.length === 0 && <p className="ws-empty">대기 중인 사람이 없어요</p>}
        {pending.map((p) => (
          <div key={p.id} className="ws-person ghost">
            <div className="ws-person-head">
              <span className="ws-avatar">👻</span>
              <div>
                <strong>{p.name}</strong>
                <small>
                  {p.email} · {STATUS_LABEL[p.status]}
                </small>
              </div>
            </div>
            {p.status === 'invited' ? (
              <div className="ws-actions">
                <button onClick={() => setPerson(p.id, { status: 'pending_approval' }, `${p.email} 가입 신청 (테스트)`)}>가입 신청 받기 (테스트)</button>
                <button className="ws-danger" onClick={() => setPerson(p.id, { status: 'rejected', rejectedFrom: 'invite', rejectedAt: today() }, `${p.email} 초대 취소`)}>
                  초대 취소
                </button>
              </div>
            ) : (
              <>
                <p className="ws-note">승인하면 캐릭터가 생기고 <b>모든 방</b>을 쓸 수 있어요.</p>
                <div className="ws-actions">
                  <label className="ws-until">
                    접근 기한
                    <input type="date" value={approveUntil[p.id] ?? ''} onChange={(e) => setApproveUntil({ ...approveUntil, [p.id]: e.target.value })} />
                  </label>
                  <button
                    style={{ background: accent, color: '#fff' }}
                    onClick={() =>
                      setPerson(
                        p.id,
                        { status: 'active', rooms: ROOM_IDS, expiresAt: approveUntil[p.id] ?? '', approvedAt: today() },
                        `${p.email} 승인 → 사람 캐릭터로 전환`,
                      )
                    }
                  >
                    승인
                  </button>
                  <button className="ws-danger" onClick={() => setPerson(p.id, { status: 'rejected', rejectedFrom: 'application', rejectedAt: today() }, `${p.email} 가입 거절`)}>
                    거절
                  </button>
                </div>
              </>
            )}
          </div>
        ))}
      </Section>

      <Section title="들어와 있는 사람" hint="모든 방 사용 · 기한 · 차단">
        {members.length === 0 && <p className="ws-empty">아직 승인한 회원이 없어요</p>}
        {members.map((m) => {
          const expired = m.status === 'active' && isExpired(m.expiresAt)
          return (
            <div key={m.id} className={`ws-person ${m.status}`}>
              <div className="ws-person-head">
                <span className="ws-avatar">{m.status === 'active' ? '🧑' : '🚫'}</span>
                <div>
                  <strong>{m.name}</strong>
                  <small>
                    {m.email} · {expired ? '기한 만료' : STATUS_LABEL[m.status]}
                  </small>
                </div>
              </div>
              <div className="ws-actions">
                <label className="ws-until">
                  접근 기한
                  <input type="date" value={m.expiresAt} onChange={(e) => setPerson(m.id, { expiresAt: e.target.value }, `${m.email} 기한 ${e.target.value || '없음'}`)} />
                </label>
                {m.status === 'active' ? (
                  <>
                    <button onClick={() => setPerson(m.id, { status: 'suspended' }, `${m.email} 일시 정지`)}>일시 정지</button>
                    <button className="ws-danger" onClick={() => setPerson(m.id, { status: 'blocked' }, `${m.email} 차단 · 세션 종료`)}>
                      차단
                    </button>
                  </>
                ) : (
                  <button onClick={() => setPerson(m.id, { status: 'active', rooms: ROOM_IDS }, `${m.email} 접근 복구`)}>접근 복구</button>
                )}
                <button
                  className="ws-danger"
                  onClick={() => setPerson(m.id, { status: 'rejected', rejectedFrom: 'member', rejectedAt: today(), rooms: [] }, `${m.email} 승인 취소 (거절) · 세션 종료`)}
                >
                  승인 취소
                </button>
              </div>
            </div>
          )
        })}
      </Section>

      <Section title="거절된 사람" hint="승인 후 거절 · 가입 거절 · 초대 취소">
        {rejected.length === 0 && <p className="ws-empty">거절한 사람이 없어요</p>}
        {rejected.map((r) => {
          const from = r.rejectedFrom ?? (r.approvedAt ? 'member' : 'application')
          return (
            <div key={r.id} className="ws-person rejected">
              <div className="ws-person-head">
                <span className="ws-avatar">⛔</span>
                <div>
                  <strong>{r.name}</strong>
                  <small>
                    {r.email} · <b className={`ws-reject-tag ${from}`}>{REJECT_LABEL[from]}</b>
                    {r.approvedAt && ` · 승인 ${r.approvedAt}`}
                    {r.rejectedAt && ` · 거절 ${r.rejectedAt}`}
                  </small>
                </div>
              </div>
              <div className="ws-actions">
                <button onClick={() => setPerson(r.id, { status: 'pending_approval', rejectedFrom: undefined, rejectedAt: undefined }, `${r.email} 다시 승인 대기로`)}>다시 승인 대기로</button>
                <button
                  className="ws-danger"
                  onClick={() => removePerson(r.id, `${r.email} 거절 기록 삭제`)}
                >
                  목록에서 지우기
                </button>
              </div>
            </div>
          )
        })}
      </Section>

      {cloud ? (
        <Section title="입장 주소" hint="이 주소로 모두 들어와요">
          <p className="ws-note">들어온 사람이 <b>👻 유령으로 둘러보기</b> 또는 <b>🔑 Google로 로그인(승인 요청)</b>을 골라요. 유령은 빈 대시보드만 둘러보고, 캐릭터는 승인 후 모든 방을 쓸 수 있어요.</p>
          <div className="ws-entry-link">
            <code>{location.origin}</code>
            <button onClick={() => void navigator.clipboard?.writeText(location.origin)}>복사</button>
          </div>
        </Section>
      ) : (
      <Section title="입장 링크" hint="하나의 링크로 모두 들어와요">
          <p className="ws-note">들어온 사람이 <b>👻 유령으로 둘러보기</b> 또는 <b>🧑‍🎨 캐릭터 만들기(승인 요청)</b>를 골라요. 유령은 빈 대시보드만 둘러보고, 캐릭터는 승인 후 모든 방을 쓸 수 있어요.</p>
          <div className={`ws-entry-link${entry.active ? '' : ' off'}`}>
            <code>{`${location.origin}/?join=${entry.token}`}</code>
            <button onClick={() => void navigator.clipboard?.writeText(`${location.origin}/?join=${entry.token}`)} disabled={!entry.active}>
              복사
            </button>
          </div>
          <div className="ws-actions">
            <button onClick={() => setData((d) => logged({ ...d, entry: { ...entry, active: !entry.active } }, entry.active ? '입장 링크 끔' : '입장 링크 켬'))}>
              {entry.active ? '링크 끄기' : '링크 켜기'}
            </button>
            <button className="ws-danger" onClick={() => setData((d) => logged({ ...d, entry: { token: uid() + uid(), active: true, at: today() } }, '입장 링크 새로 만듦 (이전 링크 무효)'))}>
              새 링크 만들기 (이전 링크 무효)
            </button>
          </div>
        </Section>
      )}

      <Section title="활동 기록">
        {logItems.length === 0 && <p className="ws-empty">아직 기록이 없어요</p>}
        <ul className="ws-log">
          {logItems.slice(0, 12).map((l) => (
            <li key={l.id}>
              <time>{new Date(l.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time> {l.text}
            </li>
          ))}
        </ul>
      </Section>
    </>
  )
}
