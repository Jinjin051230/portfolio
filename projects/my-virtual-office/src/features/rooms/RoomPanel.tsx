import { useState } from 'react'
import { StoragePreview, useLocalState } from '../../lib/storage'
import type { FileMeta } from '../../lib/storage'
import type { RoomLayout } from '../../scenes/RoomLayout'
import { roomThemes } from '../../scenes/roomThemes'
import type { RoomId } from '../../scenes/roomThemes'
import { Board, FileShelf, ItemList, Section } from './common'
import type { Item, Post } from './common'
import CollectionWorkspace from './CollectionWorkspace'
import CreativeWorkspace from './CreativeWorkspace'
import FinanceWorkspace from './FinanceWorkspace'
import FocusWorkspace from './FocusWorkspace'
import { COLLECTIONS } from './roomConfigs'
import StrategyWorkspace from './StrategyWorkspace'
import WritingWorkspace from './WritingWorkspace'
import QTWorkspace from './QTWorkspace'
import LibraryWorkspace from './LibraryWorkspace'
import LoungeWorkspace from './LoungeWorkspace'
import LoungeNotices from './LoungeNotices'
import MeetingGroups, { groupOf, useGroups } from './MeetingGroups'
import { useCloudSpace } from './groupsStore'
import RoomSharing from './RoomSharing'
import { ApplyForm } from '../identity/EntryGate'
import { signInWithGoogle } from '../identity/cloudAuth'
import { cloudEnabled } from '../../lib/supabase'
import ProjectWorkspace from './ProjectWorkspace'
import StudyWorkspace from './StudyWorkspace'
import AccomplishWorkspace from './AccomplishWorkspace'
import './RoomPanel.css'

/* 방을 클릭하면 열리는 오른쪽 작업 패널
 * 모든 방: [방 전용 탭] + 보드(현황 · 메모) + 공유 파일 */

const MAIN_TAB: Partial<Record<RoomId, string>> = {
  study: '과목',
  studyM: '과목',
  project: '프로젝트',
  creative: '노트 · 관심사',
  lounge: '사람 관리',
  meeting: '회의',
  challenge: '챌린지',
  dataLab: '분석 · 실험',
  research: '자료 · 논문',
  career: '커리어',
  planning: '계획',
  focus: '집중',
  maker: '제작',
  presentation: '발표',
  finance: '예산 · 시장',
  reflection: '회고',
  wellness: '생활 기록',
  writing: '에세이',
  strategy: '오늘의 뉴스',
  qt: '오늘의 말씀',
  library: '책장 · 독서록',
  accomplish: '올해의 성과',
}

interface CommonData {
  posts: Post[]
  files: FileMeta[]
  agenda: Item[]
}

const EMPTY_COMMON: CommonData = { posts: [], files: [], agenda: [] }

/** 방 공용 데이터 — groupId 가 있고 Supabase 연결이면 그 그룹의 서버 공간, 아니면 이 컴퓨터 저장소 */
function useSpace(storageKey: string, groupId?: string): [CommonData, (v: CommonData) => void] {
  const [local, setLocal] = useLocalState<CommonData>(storageKey, () => EMPTY_COMMON)
  const [cloud, setCloud] = useCloudSpace<CommonData>(cloudEnabled && groupId ? groupId : null)
  if (cloudEnabled && groupId) return [{ ...EMPTY_COMMON, ...(cloud ?? {}) }, setCloud]
  return [local, setLocal]
}

function CommonTabs({ storageKey, tab, groupId }: { storageKey: string; tab: 'board' | 'files'; groupId?: string }) {
  const [data, setData] = useSpace(storageKey, groupId)
  return tab === 'board' ? (
    <Section title="보드" hint="현황 업데이트 · 메모">
      <Board posts={data.posts} onChange={(posts) => setData({ ...data, posts })} />
    </Section>
  ) : (
    <Section title="공유 파일" hint="이 방에 올린 파일">
      <FileShelf files={data.files} onChange={(files) => setData({ ...data, files })} />
    </Section>
  )
}

/** 그룹마다 따로 쓰는 Meeting Room 공간 (회의 안건 · 보드 · 파일) — 그룹 사람들끼리 공유 */
const meetingKey = (groupId: string) => `mvo-meeting-g-${groupId}`

function MeetingMain({ groupId }: { groupId: string }) {
  const [data, setData] = useSpace(meetingKey(groupId), groupId)
  return (
    <Section title="우리 그룹 회의 안건" hint="날짜를 붙여 관리">
      <ItemList items={data.agenda} onChange={(agenda) => setData({ ...data, agenda })} placeholder="안건 · 회의 일정" withDue />
    </Section>
  )
}

/** Meeting Room — 그룹에 들어간 캐릭터만 내용을 봄 (유령 · 그룹 없는 캐릭터는 못 봄) */
function MeetingRoom({ tab, accent, ctx }: { tab: 'main' | 'board' | 'files'; accent: string; ctx: PanelCtx }) {
  const [groups] = useGroups()
  const group = ctx.me ? groupOf(groups, ctx.me.id) : null
  if (!ctx.me)
    return (
      <div className="rp-locked">
        <span style={{ fontSize: 30 }}>🔒</span>
        <strong>그룹에 들어간 캐릭터만 볼 수 있어요</strong>
        캐릭터가 되면 그룹을 만들거나 들어가서 Meeting Room을 쓸 수 있어요.
      </div>
    )
  if (tab === 'main')
    return (
      <>
        <MeetingGroups me={ctx.me} accent={accent} onJoined={ctx.onJoinedGroup} />
        {group && <MeetingMain groupId={group.id} />}
      </>
    )
  if (!group)
    return (
      <div className="rp-locked">
        <span style={{ fontSize: 30 }}>🔒</span>
        <strong>그룹에 들어가면 보여요</strong>
        첫 탭에서 그룹을 만들거나 들어가면 그 그룹의 {tab === 'board' ? '보드' : '파일'}를 함께 쓸 수 있어요.
      </div>
    )
  return <CommonTabs storageKey={meetingKey(group.id)} tab={tab} groupId={group.id} />
}

function ChallengeMain() {
  return (
    <Section title="Challenge Board">
      <p className="ws-note">올해 목표와 이번 달 체크리스트는 아래 Challenge Board에서 관리해요. 체크하면 이 방의 무지개 막대도 함께 올라가요.</p>
      <a className="ws-link-btn rainbow" href="#challenge">
        🌈 Challenge Board 열기 ↓
      </a>
    </Section>
  )
}

export type ViewerRole = 'owner' | 'member' | 'pending' | 'guest'

export interface OnlinePerson {
  id: string
  name: string
  kind: 'avatar' | 'ghost'
  /** 지금 있는 오피스 주인 id */
  office: string
}

/** 패널이 알아야 하는 '누가 · 누구의 오피스를' 보고 있는지 */
export interface PanelCtx {
  role: ViewerRole
  /** 그룹 챗에 쓰는 나 (유령이면 null) */
  me: { id: string; name: string } | null
  myId: string
  office: { id: string; mine: boolean; ownerName: string; shared: RoomId[]; remote: boolean }
  online: OnlinePerson[]
  onVisit: (officeId: string | null) => void
  onJoinedGroup: () => void
}

const PUBLIC: RoomId[] = ['lounge', 'meeting', 'visit']

/** Lounge — 공지는 모두, 꾸미기는 캐릭터, 승인 요청(Apply)은 유령, 사람 관리 · 공유 설정은 각자 자기 오피스에서 */
function LoungeMain({ accent, ctx }: { accent: string; ctx: PanelCtx }) {
  const { role, office } = ctx
  const ghost = role === 'pending' || role === 'guest'
  const [applying, setApplying] = useState(false)
  const [applied, setApplied] = useState(false)
  return (
    <>
      <LoungeNotices canWrite={role === 'owner'} accent={accent} />
      {!office.mine && !ghost && <p className="rp-readonly-tag">🏠 {office.ownerName}님의 Lounge에 놀러 왔어요</p>}
      {role === 'guest' && (
        <div className="lounge-apply">
          <div className="lounge-recreate">
            <div>
              <strong>✋ 캐릭터로 들어오고 싶다면 Apply</strong>
              <span>
                {cloudEnabled ? 'Google로 로그인하면 승인 요청이 돼요.' : '아이디와 Gmail을 남기면 소유자가 확인 후 승인해요.'} 승인되면 내 캐릭터와 내 방이 생겨요.
              </span>
            </div>
            {cloudEnabled && (
              <button type="button" onClick={signInWithGoogle}>
                Google로 Apply
              </button>
            )}
            {!cloudEnabled && !applying && !applied && (
              <button type="button" onClick={() => setApplying(true)}>
                Apply
              </button>
            )}
          </div>
          {applying && (
            <ApplyForm
              onCancel={() => setApplying(false)}
              onSubmitted={(name, email) => {
                setApplying(false)
                setApplied(true)
                window.dispatchEvent(new CustomEvent('mvo-applied', { detail: { name, email } }))
              }}
            />
          )}
          {applied && <p className="ws-note">신청해주셔서 감사합니다. 되도록 빠른 시일내에 검토 후 알려드리겠습니다.</p>}
        </div>
      )}
      {role === 'pending' && (
        <div className="lounge-recreate">
          <div>
            <strong>⏳ 승인 대기 중</strong>
            <span>신청해주셔서 감사합니다. 승인되면 캐릭터를 만들 수 있어요. 그동안은 유령으로 둘러볼 수 있어요.</span>
          </div>
        </div>
      )}
      {!ghost && (
        <div className="lounge-recreate">
          <div>
            <strong>🪞 캐릭터 다시 만들기</strong>
            <span>머리 · 얼굴 · 옷을 언제든 다시 꾸밀 수 있어요.</span>
          </div>
          <button type="button" onClick={() => window.dispatchEvent(new Event('mvo-edit-avatar'))}>
            꾸미기
          </button>
        </div>
      )}
      {!ghost && office.mine && <RoomSharing />}
      {role === 'owner' && office.mine && <LoungeWorkspace accent={accent} />}
    </>
  )
}

/** Visit Room — 지금 접속한 사람들의 오피스로 놀러가기 */
function VisitMain({ accent, ctx }: { accent: string; ctx: PanelCtx }) {
  const people = [...ctx.online].sort((a, b) => Number(b.kind === 'avatar') - Number(a.kind === 'avatar'))
  return (
    <Section title="지금 접속한 사람" hint={`${ctx.online.length}명`}>
      {!ctx.office.mine && (
        <button className="ws-link-btn" style={{ marginBottom: 10 }} onClick={() => ctx.onVisit(null)}>
          ← 내 자리로 돌아가기
        </button>
      )}
      <ul className="vr-list">
        {people.map((p) => {
          const here = p.id === ctx.office.id
          const canVisit = p.kind === 'avatar' && !here
          return (
            <li key={p.id} className={here ? 'here' : ''}>
              <span className="vr-ico">{p.kind === 'avatar' ? '🧑' : '👻'}</span>
              <div>
                <strong>
                  {p.name}
                  {p.id === ctx.myId ? ' (나)' : ''}
                </strong>
                <small>{p.kind === 'avatar' ? (here ? '지금 이 오피스' : '오피스 놀러가기 가능') : '유령 · 둘러보는 중 (방 없음)'}</small>
              </div>
              <button disabled={!canVisit} style={{ background: accent }} onClick={() => ctx.onVisit(p.id)}>
                {here ? '여기' : p.kind === 'avatar' ? '놀러가기' : '—'}
              </button>
            </li>
          )
        })}
      </ul>
      <p className="ws-note">놀러간 오피스에서는 주인이 공유한 방만 내용을 볼 수 있고, 나머지는 방만 둘러볼 수 있어요.</p>
    </Section>
  )
}

function Locked({ ownerName }: { ownerName: string }) {
  return (
    <div className="rp-locked">
      <span style={{ fontSize: 30 }}>🔒</span>
      <strong>공유하지 않은 방이에요</strong>
      {ownerName}님이 이 방은 공유하지 않았어요. 방만 둘러볼 수 있어요.
    </div>
  )
}

function Remote({ ownerName }: { ownerName: string }) {
  return (
    <div className="rp-locked">
      <span style={{ fontSize: 30 }}>🔓</span>
      <strong>{ownerName}님이 공유한 방</strong>
      서버가 연결되면 {ownerName}님이 이 방에 적은 내용이 여기 보여요. (지금은 각자 자기 브라우저에만 저장돼 있어요)
    </div>
  )
}

const DEFAULT_CTX: PanelCtx = {
  role: 'owner',
  me: null,
  myId: 'host',
  office: { id: 'host', mine: true, ownerName: '나', shared: [], remote: false },
  online: [],
  onVisit: () => undefined,
  onJoinedGroup: () => undefined,
}

export default function RoomPanel({ room, onClose, ctx = DEFAULT_CTX }: { room: RoomLayout; onClose: () => void; ctx?: PanelCtx }) {
  const theme = roomThemes[room.id]
  const [tab, setTab] = useState<'main' | 'board' | 'files'>('main')
  const accent = theme.accent
  const { office } = ctx
  const isPublic = PUBLIC.includes(room.id)
  const ghost = ctx.role === 'pending' || ctx.role === 'guest'
  // 내용 접근: 내 오피스 = 편집 / 남의 오피스 = 공유한 방만 (놀러간 곳은 서버 연결 후 내용) / 나머지 = 방만
  // 유령: 공용 방(Lounge · Meeting · Visit)의 첫 탭 말고는 빈 대시보드만 보기 (내용 X · 쓰기 X)
  const access: 'edit' | 'read' | 'remote' | 'locked' | 'preview' =
    ghost && (!isPublic || tab !== 'main') ? 'preview' : office.mine ? 'edit' : !office.shared.includes(room.id) && !isPublic ? 'locked' : office.remote ? 'remote' : 'read'
  const mainLabel = room.id === 'lounge' ? (ctx.role === 'owner' && office.mine ? '사람 관리' : 'Lounge') : room.id === 'meeting' ? '그룹 챗' : room.id === 'visit' ? '놀러가기' : (MAIN_TAB[room.id] ?? '작업')

  const body = (
    <>
      {tab === 'main' && (
        <>
          {room.id === 'study' && <StudyWorkspace accent={accent} storageKey="mvo-study-subjects" />}
          {room.id === 'studyM' && <StudyWorkspace accent={accent} storageKey="mvo-study-m-subjects" gradeCalc />}
          {room.id === 'accomplish' && <AccomplishWorkspace accent={accent} />}
          {room.id === 'project' && <ProjectWorkspace accent={accent} />}
          {room.id === 'creative' && <CreativeWorkspace accent={accent} />}
          {room.id === 'challenge' && <ChallengeMain />}
          {room.id === 'focus' && <FocusWorkspace accent={accent} />}
          {room.id === 'finance' && <FinanceWorkspace accent={accent} />}
          {room.id === 'strategy' && <StrategyWorkspace accent={accent} />}
          {room.id === 'writing' && <WritingWorkspace accent={accent} />}
          {room.id === 'qt' && <QTWorkspace accent={accent} />}
          {room.id === 'library' && <LibraryWorkspace accent={accent} />}
          {COLLECTIONS[room.id] && <CollectionWorkspace config={COLLECTIONS[room.id]!} accent={accent} />}
        </>
      )}
      {tab !== 'main' && <CommonTabs storageKey={`mvo-room-${room.id}`} tab={tab} />}
    </>
  )

  return (
    <aside className="room-panel" style={{ ['--accent' as string]: accent, ['--plate' as string]: theme.plate }} aria-label={`${theme.name} 작업 공간`}>
      <header className="rp-head">
        <div>
          <span className="rp-eyebrow">{office.mine ? room.description : `${office.ownerName}님의 오피스 · ${room.description}`}</span>
          <h2>{theme.name}</h2>
        </div>
        <button className="rp-close" onClick={onClose} aria-label="닫기">
          ×
        </button>
      </header>
      <nav className="rp-tabs">
        {(
          [
            ['main', mainLabel],
            ['board', '보드'],
            ['files', '파일'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>
      <div className="rp-body" key={`${room.id}-${tab}-${office.id}`}>
        {tab === 'main' && room.id === 'lounge' ? (
          <LoungeMain accent={accent} ctx={ctx} />
        ) : tab === 'main' && room.id === 'visit' ? (
          <VisitMain accent={accent} ctx={ctx} />
        ) : room.id === 'meeting' ? (
          <MeetingRoom tab={tab} accent={accent} ctx={ctx} />
        ) : access === 'preview' ? (
          <>
            <span className="rp-readonly-tag">👻 둘러보기 · 이런 대시보드가 있어요 (캐릭터가 되면 내 방에서 쓸 수 있어요)</span>
            <StoragePreview.Provider value={true}>
              <fieldset className="rp-readonly rp-preview" disabled>
                {body}
              </fieldset>
            </StoragePreview.Provider>
          </>
        ) : access === 'locked' ? (
          <Locked ownerName={office.ownerName} />
        ) : access === 'remote' ? (
          <Remote ownerName={office.ownerName} />
        ) : access === 'read' ? (
          <>
            <span className="rp-readonly-tag">👀 보기 전용 · {office.ownerName}님이 공유한 방</span>
            <fieldset className="rp-readonly" disabled>
              {body}
            </fieldset>
          </>
        ) : (
          body
        )}
      </div>
    </aside>
  )
}
