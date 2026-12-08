import { useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { Environment, Lightformer, OrbitControls, OrthographicCamera } from '@react-three/drei'
import { NeutralToneMapping } from 'three'
import CameraRig, { ISO_DIR } from './components/CameraRig'
import { CampusLights, CampusWorld, campusGoal } from './campus'
import { ALL_ROOMS, ZONES, zoneById, zoneOfRoom } from './campus/campusData'
import type { Zone } from './campus/campusData'
import { Icon, ZONE_ICON } from './campus/icons'
import ChallengeBoard from './features/challenge/ChallengeBoard'
import RoomPanel from './features/rooms/RoomPanel'
import type { OnlinePerson, PanelCtx, ViewerRole } from './features/rooms/RoomPanel'
import EntryGate from './features/identity/EntryGate'
import { HOST_ID, LOUNGE_KEY, applicationStatus, loadIdentity, newVisitor, saveIdentity } from './features/identity/identity'
import type { Identity } from './features/identity/identity'
import { toIdentity, useCloudAuth } from './features/identity/cloudAuth'
import { useCloudPeople } from './features/identity/cloudPeople'
import UsernameGate from './features/identity/UsernameGate'
import { supabase } from './lib/supabase'
import { startPersonal } from './lib/personal'
import { useMyShares } from './features/identity/sharing'
import { groupOf, seatOf, useGroups } from './features/rooms/MeetingGroups'
import { setGroupSelf } from './features/rooms/groupsStore'
import CharacterCreator from './features/avatar/CharacterCreator'
import { normalizeAvatar } from './features/avatar/avatarTypes'
import type { Avatar, AvatarStore } from './features/avatar/avatarTypes'
import { usePresence } from './features/presence/presenceChannel'
import type { RoomId } from './scenes/roomThemes'
import { useLocalState } from './lib/storage'
import { useChallengeData } from './features/challenge/challengeStore'
import { START_ROOM, roomLayouts } from './scenes/RoomLayout'
import type { RoomLayout } from './scenes/RoomLayout'
import { roomThemes } from './scenes/roomThemes'
import './App.css'

/** Lounge 의 승인 대기 인원 (읽기만 — 다른 계정이 Apply 하면 공유 서버를 통해 바로 늘어남) */
function usePendingCount() {
  const count = () => {
    try {
      const d = JSON.parse(localStorage.getItem(LOUNGE_KEY) ?? '{}') as { people?: { status: string }[] }
      return (d.people ?? []).filter((p) => p.status === 'pending_approval').length
    } catch {
      return 0
    }
  }
  const [n, setN] = useState(count)
  useEffect(() => {
    const on = (e: StorageEvent) => {
      if (e.key === LOUNGE_KEY) setN(count())
    }
    window.addEventListener('storage', on)
    // 같은 탭에서 승인/거절한 것도 반영
    const t = setInterval(() => setN(count()), 1500)
    return () => {
      window.removeEventListener('storage', on)
      clearInterval(t)
    }
  }, [])
  return n
}

function App() {
  const [focus, setFocus] = useState<RoomLayout | null>(null)
  const [activeZone, setActiveZone] = useState<Zone | null>(null)
  const [avatarStore, setAvatarStore] = useLocalState<AvatarStore | null>('mvo-avatar', () => null)
  const [editingAvatar, setEditingAvatar] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const saveAvatar = (a: Avatar) => {
    setAvatarStore({ current: a, previous: myAvatar?.current ?? null, updatedAt: new Date().toISOString() })
    // 로그인했으면 내 계정에 저장 → 다른 기기에서도 같은 캐릭터
    if (supabase && cloud.session) void supabase.from('profiles').update({ avatar: a }).eq('id', cloud.session.user.id).then(() => cloud.refresh())
    setEditingAvatar(false)
  }
  // 보기 모드 (서버 연결 전 미리보기) — 실제로는 서버가 workspace_members.status 로 결정
  // 탭마다 따로 (한 브라우저에서 멤버 탭 + 유령 탭을 동시에 띄워 볼 수 있게)
  const [viewAs, setViewAsState] = useState<ViewerRole>(() => {
    try {
      return (sessionStorage.getItem('mvo-view-as') as ViewerRole | null) ?? 'owner'
    } catch {
      return 'owner'
    }
  })
  const setViewAs = (v: ViewerRole) => {
    setViewAsState(v)
    try {
      sessionStorage.setItem('mvo-view-as', v)
    } catch {
      /* 저장 못 해도 화면은 바뀜 */
    }
  }
  // 이 브라우저의 방문자 (없으면 입장 화면)
  const [localIdentity, setIdentityState] = useState<Identity | null>(loadIdentity)
  const setIdentity = (i: Identity | null) => setIdentityState(saveIdentity(i))
  // Supabase 연결 시: Google 로그인 + 서버의 내 상태가 역할을 정함 (로그인 안 했으면 유령만)
  const cloud = useCloudAuth()
  const identity: Identity | null = cloud.enabled
    ? cloud.profile
      ? toIdentity(cloud.profile)
      : localIdentity?.role === 'guest'
        ? localIdentity
        : null
    : localIdentity
  // 승인된 캐릭터(소유자 포함)로 로그인하면 내 방 기록을 계정에서 받아 옴
  const myUid = cloud.session?.user.id ?? null
  const canKeep = !!cloud.profile && (cloud.profile.is_owner || cloud.profile.status === 'active')
  const ownerNow = !!cloud.profile?.is_owner
  useEffect(() => {
    void startPersonal(canKeep ? myUid : null, ownerNow)
  }, [myUid, canKeep, ownerNow])
  // 이 기기의 예전 기록을 계정으로 옮겼을 때 알림
  const [migrated, setMigrated] = useState<string | null>(null)
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ count?: number; error?: string }>).detail
      setMigrated(d.error ? `기록을 계정으로 옮기지 못했어요: ${d.error}` : `이 기기의 기록 ${d.count}개를 계정으로 옮겼어요 ✅`)
      setTimeout(() => setMigrated(null), 8000)
    }
    window.addEventListener('mvo-migrated', on)
    return () => window.removeEventListener('mvo-migrated', on)
  }, [])
  const signOut = async () => {
    await cloud.signOut()
    setIdentity(null)
  }
  const isOwner = identity?.role === 'owner'
  // 소유자만 '보기 모드'로 다른 사람 화면을 미리 볼 수 있음
  const role: ViewerRole = isOwner ? viewAs : (identity?.role ?? 'guest')
  const isGhost = role === 'pending' || role === 'guest'
  // 승인 대기 → 소유자가 승인하면 캐릭터 만들기로 (서버 연결 후에는 서버가 알려줌)
  useEffect(() => {
    if (cloud.enabled || identity?.role !== 'pending') return
    const check = () => {
      const st = applicationStatus(identity.email)
      if (st === 'active') setIdentity({ ...identity, role: 'member' })
      if (st === 'rejected' || st === 'blocked') setIdentity({ ...identity, role: 'guest' })
    }
    check()
    const t = setInterval(check, 3000)
    return () => clearInterval(t)
  }, [identity]) // eslint-disable-line react-hooks/exhaustive-deps
  // 유령이 Lounge에서 Apply 하면 승인 대기로
  useEffect(() => {
    const onApplied = (e: Event) => {
      const d = (e as CustomEvent<{ name: string; email: string }>).detail
      setIdentityState((cur) => saveIdentity(cur ? { ...cur, role: 'pending', name: d.name, email: d.email } : newVisitor('pending', d.name, d.email)))
    }
    window.addEventListener('mvo-applied', onApplied)
    return () => window.removeEventListener('mvo-applied', onApplied)
  }, [])
  // 하나의 입장 링크 (?join=…) — 꺼졌거나 바뀐 링크면 막음
  const linkBlocked = (() => {
    const token = new URLSearchParams(location.search).get('join')
    if (cloud.enabled || !token || identity) return false
    try {
      const entry = (JSON.parse(localStorage.getItem('mvo-lounge') ?? '{}') as { entry?: { token: string; active: boolean } }).entry
      return !!entry && (!entry.active || entry.token !== token)
    } catch {
      return false
    }
  })()
  // 지금 보고 있는 오피스: 캐릭터는 내 오피스, 유령은 소유자 오피스, Visit Room 에서 다른 사람 오피스로
  const homeOffice = !isGhost && identity ? identity.id : HOST_ID
  const [visiting, setVisiting] = useState<string | null>(null)
  const officeId = visiting ?? homeOffice
  const [myShares] = useMyShares()
  const [groups] = useGroups()
  const myGroup = !isGhost && identity ? groupOf(groups, identity.id) : null
  const mySeat = myGroup && identity ? seatOf(myGroup, identity.id) : null
  // 그룹 저장소에 화면의 내 id 알려 주기 (소유자는 'host')
  useEffect(() => {
    setGroupSelf(cloud.session ? (identity?.id ?? null) : null)
  }, [cloud.session, identity?.id])
  // 캐릭터 모양: 로그인했으면 내 계정(profiles.avatar), 아니면 이 브라우저
  const cloudAvatar = (cloud.profile?.avatar ?? null) as Avatar | null
  const myAvatar: AvatarStore | null = cloud.profile
    ? cloudAvatar
      ? { current: cloudAvatar, previous: avatarStore?.previous ?? null, updatedAt: '' }
      : null
    : avatarStore
  const avatar = myAvatar ? normalizeAvatar(myAvatar.current) : null
  // 내가 마지막으로 연 방 — 캐릭터가 그 방까지 걸어감 (첫 입장은 Lounge)
  const [myRoom, setMyRoom] = useState<RoomId>(START_ROOM)
  useEffect(() => {
    if (focus) setMyRoom(focus.id)
  }, [focus])
  // 내 캐릭터 동작 (방을 옮기면 앉기 등은 풀림)
  const me = {
    kind: (isGhost || !avatar ? 'ghost' : 'avatar') as 'avatar' | 'ghost',
    avatar,
    room: myRoom,
    tone: (role === 'pending' ? 'pending' : 'guest') as 'pending' | 'guest',
    seat: myRoom === 'meeting' && mySeat !== null && mySeat >= 0 ? mySeat : null,
  }
  const myName = identity?.name ?? 'Guest'
  const { id: sessionId, others } = usePresence({
    kind: me.kind,
    avatar: me.kind === 'avatar' && avatar ? avatar : undefined,
    room: myRoom,
    tone: me.tone,
    name: myName,
    office: officeId,
    home: isGhost ? undefined : homeOffice,
    shared: isGhost ? [] : myShares,
    group: myGroup?.id ?? null,
    seat: me.seat,
  })
  // 접속자 목록 — 캐릭터는 자기 오피스(home) id, 유령은 오피스 없음
  const online: OnlinePerson[] = [
    { id: isGhost ? `ghost-${sessionId}` : homeOffice, name: myName, kind: me.kind, office: officeId },
    ...others.map((o) => ({ id: o.kind === 'avatar' && o.home ? o.home : `ghost-${o.id}`, name: o.name ?? 'Guest', kind: o.kind, office: o.office ?? HOST_ID })),
  ]
  const officeOwner = others.find((o) => o.kind === 'avatar' && o.home === officeId)
  const panelCtx: PanelCtx = {
    role,
    me: !isGhost && identity ? { id: identity.id, name: identity.name } : null,
    myId: homeOffice,
    office: {
      id: officeId,
      mine: !isGhost && officeId === homeOffice,
      ownerName: officeId === homeOffice && !isGhost ? '나' : officeId === HOST_ID ? '소유자' : (officeOwner?.name ?? online.find((p) => p.id === officeId)?.name ?? '친구'),
      shared: officeId === HOST_ID && isOwner ? myShares : (officeOwner?.shared ?? (officeId === HOST_ID ? myShares : [])),
      remote: !(officeId === homeOffice && !isGhost) && !(officeId === HOST_ID && isOwner),
    },
    online,
    onVisit: (id) => {
      setVisiting(id && id !== homeOffice ? id : null)
      setMyRoom('lounge')
      setFocus(null)
    },
    onJoinedGroup: () => {
      const m = roomLayouts.find((r) => r.id === 'meeting')
      if (m) setFocus(m)
    },
  }
  // 캐릭터를 누르면 뜨는 동작 메뉴 (null 이면 닫힘, 'me' 또는 다른 사람 id)
  // Lounge 패널의 '캐릭터 다시 만들기' 버튼
  useEffect(() => {
    const open = () => setEditingAvatar(true)
    window.addEventListener('mvo-edit-avatar', open)
    return () => window.removeEventListener('mvo-edit-avatar', open)
  }, [])
  const localPending = usePendingCount()
  const cloudPeople = useCloudPeople(isOwner)
  const pendingCount = cloudPeople ? cloudPeople.people.filter((p) => p.status === 'pending_approval').length : localPending
  const openRoom = (id: RoomId) => {
    setVisiting(null)
    const r = roomLayouts.find((x) => x.id === id)
    if (r) {
      setActiveZone(zoneOfRoom(id))
      setFocus(r)
    }
  }
  const [challenge, setChallenge] = useChallengeData()
  const chooseZone = (zone: Zone) => {
    setFocus(null)
    setActiveZone(zone)
  }
  const selectRoom = (id: RoomId) => {
    const room = roomLayouts.find((layout) => layout.id === id)
    if (!room) return
    setActiveZone(zoneOfRoom(id))
    setFocus(room)
  }
  const viewZone = activeZone ?? (focus ? zoneOfRoom(focus.id) : null)
  const cameraGoal = campusGoal({ zoneId: viewZone?.id ?? null, roomId: focus?.id ?? null })

  return (
    <main className="office-app">
      <header className="office-header">
        <div className="office-brand">
          <span className="brand-mark">◇</span>
          <div><h1>My Virtual Office</h1><p>Your own little world of productivity</p></div>
        </div>
        <nav className="office-nav" aria-label="주요 메뉴">
          <button className={!focus ? 'active' : ''} onClick={() => { setFocus(null); setActiveZone(null) }}>⌂ <span>Campus</span></button>
          <button onClick={() => openRoom('studyM')}>▦ <span>Schedule</span></button>
          <button onClick={() => openRoom('project')}>▣ <span>Projects</span></button>
          <button onClick={() => openRoom('library')}>▤ <span>Notes</span></button>
          <a href="#challenge">♜ <span>Challenge Board</span></a>
        </nav>
        <div className="header-actions">
          {visiting && (
            <button className="profile-btn" onClick={() => panelCtx.onVisit(null)}>
              🏠 {panelCtx.office.ownerName}님 오피스 · 돌아가기
            </button>
          )}
          {identity && !isOwner && (
            <span className="me-chip">
              {isGhost ? '👻' : '🧑'} {myName}
              {role === 'pending' && ' · 승인 대기'}
              {cloud.profile && (cloud.profile.status === 'rejected' || cloud.profile.status === 'blocked' || cloud.profile.status === 'suspended') && ' · 이용 제한'}
            </span>
          )}
          {cloud.enabled && (cloud.session || identity) && (
            <button className="profile-btn" onClick={() => void signOut()} title={cloud.session ? `${cloud.profile?.email ?? ''} 로그아웃` : '입장 화면으로'}>
              {cloud.session ? '로그아웃' : '나가기'}
            </button>
          )}
          {isOwner && role === 'owner' && (
            <button className={`profile-btn request-btn${pendingCount ? ' has' : ''}`} onClick={() => openRoom('lounge')} title="Lounge · 사람 관리에서 승인/거절">
              🔔 승인 요청 {pendingCount}
            </button>
          )}
          {isOwner && (
          <label className="view-as" title="소유자만 보여요 · 다른 사람 화면 미리보기">
            보기 모드
            <select value={viewAs} onChange={(e) => setViewAs(e.target.value as ViewerRole)}>
              <option value="owner">나 (소유자)</option>
              <option value="member">승인된 멤버 (캐릭터)</option>
              <option value="pending">승인 대기 (유령)</option>
              <option value="guest">링크 게스트 (유령)</option>
            </select>
          </label>
          )}
          <button className="online-status" onClick={() => openRoom('visit')} title="지금 접속한 사람 보기">
            ● {others.length + 1}명 접속 중
          </button>
        </div>
      </header>

      <div className={`office-scene${focus ? ' has-focus' : ''}`}>
        <Canvas
          className="office-3d-canvas"
          shadows
          dpr={[1, 1.75]}
          gl={{ antialias: true, toneMapping: NeutralToneMapping, toneMappingExposure: 1.08 }}
          camera={{ position: ISO_DIR.clone().multiplyScalar(120).toArray(), zoom: 8, near: -300, far: 600 }}
        >
          <color attach="background" args={['#F5EEF3']} />
          <OrthographicCamera makeDefault position={[ISO_DIR.x * 120, ISO_DIR.y * 120, ISO_DIR.z * 120]} zoom={8} near={-300} far={600} />
          <Environment resolution={128}>
            <Lightformer form="rect" intensity={2.1} color="#FFF1DF" position={[0, 6, 12]} scale={[24, 8, 1]} />
            <Lightformer form="rect" intensity={0.9} color="#E9DFFF" position={[-14, 4, 4]} rotation={[0, Math.PI / 2, 0]} scale={[10, 6, 1]} />
          </Environment>
          <CampusLights />
          <CampusWorld
            zoneId={viewZone?.id ?? null}
            roomId={focus?.id ?? null}
            onPickZone={(id) => chooseZone(zoneById(id))}
            onPickRoom={selectRoom}
          />
          <OrbitControls makeDefault enableDamping minPolarAngle={0.38} maxPolarAngle={1.3} />
          <CameraRig target={cameraGoal.target} span={cameraGoal.span * (focus ? 1.05 : activeZone ? 1.2 : 1.08)} />
        </Canvas>

        {!focus && (
          <div className="campus-shell">
            <aside className="campus-sidebar" aria-label="캠퍼스 구역 탐색">
              <button className={`campus-home${activeZone ? '' : ' selected'}`} onClick={() => setActiveZone(null)}>
                <span className="campus-home-icon">⌂</span>
                <span><strong>Virtual Campus</strong><small>22개 공간을 둘러보세요</small></span>
              </button>
              <div className="campus-side-heading">ZONES <span>5</span></div>
              <div className="campus-zone-list">
                {ZONES.map((zone) => (
                  <div key={zone.id}>
                    <button
                      className={`campus-zone-button${activeZone?.id === zone.id ? ' selected' : ''}`}
                      style={{ '--zone-accent': zone.palette.main, '--zone-wash': zone.palette.soft } as React.CSSProperties}
                      onClick={() => chooseZone(zone)}
                    >
                      <span className="campus-zone-icon"><Icon name={ZONE_ICON[zone.id]} size={18} /></span>
                      <span className="campus-zone-copy"><strong>{zone.name}</strong><small>{zone.floors.flat().length} Rooms</small></span>
                      <span className="campus-zone-chevron">›</span>
                    </button>
                    {activeZone?.id === zone.id && <div className="campus-zone-room-list">
                      {zone.floors.flat().map((id) => <button key={id} onClick={() => selectRoom(id)}><span className="room-list-dot" style={{ background: zone.palette.main }} />{roomThemes[id].name}<span>↗</span></button>)}
                    </div>}
                  </div>
                ))}
              </div>
              <div className="campus-sidebar-foot">
                <span className="hub-pulse" /> 중앙 허브 <strong>Lounge</strong>
              </div>
            </aside>

            <div className="campus-center-tools">
              {activeZone ? (
                <button className="campus-back" onClick={() => setActiveZone(null)}>← 캠퍼스 맵으로</button>
              ) : (
                <div className="campus-map-hint"><span>✥</span> 구역을 선택해 방을 둘러보세요</div>
              )}
            </div>

            {activeZone ? (
              <aside className="campus-info-card zone-info-card">
                <div className="campus-info-kicker">{activeZone.name.toUpperCase()} ZONE</div>
                <h2>{activeZone.tagline}</h2>
                <p>{activeZone.description}</p>
                <div className="campus-zone-preview" style={{ background: `linear-gradient(135deg, ${activeZone.palette.soft}, #fff8f6)` }}><span>{ZONE_ICON[activeZone.id]}</span><strong>{activeZone.floors.flat().length}개 공간</strong><small>오픈형 복층 캠퍼스 빌딩</small></div>
                <div className="campus-info-activities"><strong>주요 활동</strong>{activeZone.activities.map((activity) => <span key={activity}><i>✓</i>{activity}</span>)}</div>
                <button className="campus-info-action" style={{ background: `linear-gradient(100deg, ${activeZone.palette.main}, ${activeZone.palette.accent})` }} onClick={() => selectRoom(activeZone.floors[0][0])}>이 구역의 방 둘러보기 <span>→</span></button>
              </aside>
            ) : (
              <aside className="campus-right-rail">
                <section className="campus-info-card glance-card">
                  <div className="dashboard-card-title"><h2>Today at a Glance</h2><span>{new Intl.DateTimeFormat('ko-KR', { month: 'short', day: 'numeric', weekday: 'short' }).format(new Date())}</span></div>
                  {challenge.tasks.filter((task) => task.month === `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`).slice(0, 3).map((task, i) => <button className={`glance-task tone-${i}`} key={task.id} onClick={() => { setActiveZone(zoneById('personal')); setFocus(null) }}><span>{task.done ? '✓' : '▣'}</span><strong>{task.title}</strong><small>{task.done ? '완료' : '오늘'}</small></button>)}
                </section>
                <section className="campus-info-card tasks-card">
                  <div className="dashboard-card-title"><h2>My Tasks</h2><span>{challenge.tasks.filter((t) => t.done).length} / {challenge.tasks.length} 완료</span></div>
                  <div className="task-progress"><i style={{ width: `${challenge.tasks.length ? challenge.tasks.filter((t) => t.done).length / challenge.tasks.length * 100 : 0}%` }} /></div>
                  {challenge.tasks.slice(0, 5).map((task) => <button className={`dashboard-check${task.done ? ' done' : ''}`} key={task.id} onClick={() => setChallenge({ ...challenge, tasks: challenge.tasks.map((t) => t.id === task.id ? { ...t, done: !t.done } : t) })}><i>{task.done ? '✓' : ''}</i><span>{task.title}</span></button>)}
                </section>
                <section className="campus-info-card recent-card">
                  <div className="dashboard-card-title"><h2>Recently Visited</h2></div>
                  {['project', 'studyM', 'lounge'].map((id, i) => <button className="recent-room" key={id} onClick={() => openRoom(id as RoomId)}><span className={`recent-thumb thumb-${i}`}>{i === 0 ? '⌘' : i === 1 ? '▤' : '☕'}</span><span><strong>{roomThemes[id as RoomId].name}</strong><small>{['1 hour ago', '3 hours ago', 'Yesterday'][i]}</small></span><b>›</b></button>)}
                </section>
              </aside>
            )}
          </div>
        )}

        {focus ? (
          <>
            <div className="scene-label focus-panel">
              <span>{roomThemes[focus.id].name.toUpperCase()}</span>
              <button className="overview-btn" onClick={() => setFocus(null)}>
                ← {activeZone?.name ?? '캠퍼스 맵'}
              </button>
            </div>
            <RoomPanel room={focus} ctx={panelCtx} onClose={() => setFocus(null)} />
          </>
        ) : (
          <div className="scene-label">
            <span>MY WORKSPACE</span>
            <p>방을 클릭하면 작업 공간이 열려요 · 드래그로 회전</p>
          </div>
        )}
      </div>

      <footer className="office-footer">
        <span>✥ Campus · 5 Zones · {ALL_ROOMS.length} Rooms</span>
        <a className="challenge-link" href="#challenge">
          🌈 Challenge Board ↓
        </a>
      </footer>

      {migrated && <div className="migrate-toast">{migrated}</div>}
      <ChallengeBoard data={challenge} setData={setChallenge} />

      {/* 로그인했는데 아이디를 아직 안 정했으면 먼저 정하기 (아이디 바꾸기도 여기서) */}
      {cloud.profile && (!cloud.profile.username || editingName) && (
        <UsernameGate
          suggestion={cloud.profile.username ?? undefined}
          onDone={() => {
            setEditingName(false)
            void cloud.refresh()
          }}
          onCancel={cloud.profile.username ? () => setEditingName(false) : undefined}
        />
      )}
      {identity && !isGhost && cloud.ready && !(cloud.profile && !cloud.profile.username) && (!myAvatar || editingAvatar) && (
        <CharacterCreator
          mode={myAvatar ? 'edit' : 'first'}
          // 처음 로그인했는데 이 브라우저에 예전 캐릭터가 있으면 그걸로 시작 (확인만 누르면 됨)
          initial={normalizeAvatar(myAvatar?.current ?? avatarStore?.current)}
          previous={myAvatar?.previous ? normalizeAvatar(myAvatar.previous) : null}
          onSave={saveAvatar}
          onCancel={myAvatar ? () => setEditingAvatar(false) : undefined}
        />
      )}
      {!identity &&
        cloud.ready &&
        (linkBlocked ? (
          <div className="eg-overlay">
            <div className="eg-card">
              <span className="eg-emoji big">🔗</span>
              <h2>링크가 만료됐어요</h2>
              <p className="eg-sub">소유자에게 새 입장 링크를 받아 주세요.</p>
            </div>
          </div>
        ) : (
          <EntryGate
            cloud={cloud.enabled}
            onEnter={(i) => {
              setIdentity(i)
              setViewAs('owner')
            }}
          />
        ))}
    </main>
  )
}

export default App
