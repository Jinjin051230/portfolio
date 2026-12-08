import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { uid, useLocalState } from '../../lib/storage'
import { hashText } from '../identity/identity'
import { cloudEnabled } from '../../lib/supabase'
import { cloudGroups, useCloudGroups } from './groupsStore'

/*
 * Meeting Room 그룹 챗 — 이름을 정해 그룹을 만들고, 들어온 사람끼리 메시지로 대화 (최대 6명 = 의자 6개)
 * 암호는 방장만 정하고 바꿀 수 있음
 * 서버 연결 후: groups · group_members · group_messages 테이블 + Realtime, 암호 확인은 서버에서
 */

export const GROUP_MAX = 6

export interface GroupMember {
  id: string
  name: string
  /** 의자 번호 (서버 버전) */
  seat?: number
}
export interface GroupMessage {
  id: string
  from: string
  name: string
  text: string
  at: string
}
export interface Group {
  id: string
  name: string
  hostId: string
  members: GroupMember[]
  passHash: string | null
  messages: GroupMessage[]
  at: string
}

/** 그룹 목록 — Supabase 연결 시 서버, 아니면 이 컴퓨터 저장소 */
export function useGroups() {
  const [local, setLocal] = useLocalState<Group[]>('mvo-groups', () => [])
  const cloud = useCloudGroups()
  return [cloudEnabled ? cloud : local, setLocal] as const
}
/** 내 의자 번호 */
export const seatOf = (g: Group, meId: string) => {
  const i = g.members.findIndex((m) => m.id === meId)
  return i < 0 ? null : (g.members[i].seat ?? i)
}
export const groupOf = (groups: Group[], meId: string) => groups.find((g) => g.members.some((m) => m.id === meId)) ?? null

const time = (iso: string) => new Date(iso).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })

function Chat({ group, me, setGroups, accent }: { group: Group; me: GroupMember; setGroups: (f: (g: Group[]) => Group[]) => void; accent: string }) {
  const [text, setText] = useState('')
  const [pass, setPass] = useState('')
  const [passMsg, setPassMsg] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const isHost = group.hostId === me.id
  const update = (f: (g: Group) => Group | null) =>
    setGroups((gs) => gs.flatMap((g) => (g.id === group.id ? (f(g) ? [f(g) as Group] : []) : [g])))

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [group.messages.length])

  const send = (e: FormEvent) => {
    e.preventDefault()
    const t = text.trim()
    if (!t) return
    if (cloudEnabled) {
      void cloudGroups.send(group.id, me.name, t)
      setText('')
      return
    }
    update((g) => ({ ...g, messages: [...g.messages, { id: uid(), from: me.id, name: me.name, text: t, at: new Date().toISOString() }].slice(-300) }))
    setText('')
  }
  const leave = () =>
    cloudEnabled
      ? void cloudGroups.leave(group.id)
      : update((g) => {
      const members = g.members.filter((m) => m.id !== me.id)
      if (members.length === 0) return null // 마지막 사람이 나가면 그룹 정리
      const sys = { id: uid(), from: 'system', name: '', text: `${me.name}님이 나갔어요`, at: new Date().toISOString() }
      return { ...g, members, hostId: g.hostId === me.id ? members[0].id : g.hostId, messages: [...g.messages, sys] }
    })
  const setPassword = async (e: FormEvent) => {
    e.preventDefault()
    if (!isHost) return
    if (cloudEnabled) {
      const err = await cloudGroups.setPass(group.id, pass)
      setPass('')
      setPassMsg(err ?? (pass ? '암호를 바꿨어요' : '암호를 없앴어요'))
      return
    }
    const h = pass ? await hashText(`grp:${group.id}:${pass}`) : null
    update((g) => ({ ...g, passHash: h }))
    setPass('')
    setPassMsg(h ? '암호를 바꿨어요' : '암호를 없앴어요')
  }

  return (
    <div className="mg-chat">
      <div className="mg-chat-head">
        <div>
          <strong>
            {group.passHash ? '🔒 ' : ''}
            {group.name}
          </strong>
          <small>
            {group.members.length}/{GROUP_MAX}명 · 이 그룹 사람들끼리 Meeting Room을 함께 써요
          </small>
        </div>
        <button className="ws-danger" onClick={leave}>
          나가기
        </button>
      </div>

      <div className="mg-seats">
        {Array.from({ length: GROUP_MAX }, (_, i) => {
          const m = group.members[i]
          return (
            <span key={i} className={m ? 'taken' : ''} title={m ? `${i + 1}번 의자` : '빈 의자'}>
              🪑{m ? ` ${m.name}${m.id === group.hostId ? ' 👑' : ''}` : ''}
            </span>
          )
        })}
      </div>

      <div className="mg-messages" ref={listRef}>
        {group.messages.length === 0 && <p className="ws-empty">첫 메시지를 보내 보세요</p>}
        {group.messages.map((m) =>
          m.from === 'system' ? (
            <p key={m.id} className="mg-sys">
              {m.text}
            </p>
          ) : (
            <div key={m.id} className={`mg-msg${m.from === me.id ? ' mine' : ''}`}>
              {m.from !== me.id && <b>{m.name}</b>}
              <p>{m.text}</p>
              <time>{time(m.at)}</time>
            </div>
          ),
        )}
      </div>
      <form className="mg-send" onSubmit={send}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="메시지 보내기" maxLength={500} />
        <button type="submit" style={{ background: accent }}>
          보내기
        </button>
      </form>

      {isHost && (
        <form className="mg-pass" onSubmit={setPassword}>
          <span>👑 방장 · 그룹 암호</span>
          <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder={group.passHash ? '새 암호 (비우면 암호 없앰)' : '암호 정하기 (선택)'} />
          <button type="submit">{group.passHash ? '바꾸기' : '정하기'}</button>
          {passMsg && <small>{passMsg}</small>}
        </form>
      )}
    </div>
  )
}

export default function MeetingGroups({ me, accent, onJoined }: { me: GroupMember | null; accent: string; onJoined: () => void }) {
  const [groups, setGroups] = useGroups()
  const [name, setName] = useState('')
  const [newPass, setNewPass] = useState('')
  const [joinPass, setJoinPass] = useState<Record<string, string>>({})
  const [err, setErr] = useState<Record<string, string>>({})
  const mine = me ? groupOf(groups, me.id) : null

  if (me && mine) return <Chat group={mine} me={me} setGroups={setGroups} accent={accent} />

  const create = async (e: FormEvent) => {
    e.preventDefault()
    if (!me || !name.trim()) return
    if (cloudEnabled) {
      const e = await cloudGroups.create(name.trim(), newPass)
      if (e) return setErr((cur) => ({ ...cur, create: e }))
      setName('')
      setNewPass('')
      onJoined()
      return
    }
    const id = uid()
    const passHash = newPass ? await hashText(`grp:${id}:${newPass}`) : null
    setGroups((gs) => [{ id, name: name.trim(), hostId: me.id, members: [me], passHash, messages: [], at: new Date().toISOString() }, ...gs])
    setName('')
    setNewPass('')
    onJoined()
  }
  const join = async (g: Group) => {
    if (!me) return
    if (g.members.length >= GROUP_MAX) return setErr({ ...err, [g.id]: '자리가 꽉 찼어요 (6명)' })
    if (cloudEnabled) {
      const e = await cloudGroups.join(g.id, joinPass[g.id] ?? '')
      if (e) return setErr({ ...err, [g.id]: e })
      onJoined()
      return
    }
    if (g.passHash) {
      const h = await hashText(`grp:${g.id}:${joinPass[g.id] ?? ''}`)
      if (h !== g.passHash) return setErr({ ...err, [g.id]: '암호가 달라요' })
    }
    setGroups((gs) =>
      gs.map((x) =>
        x.id === g.id && x.members.length < GROUP_MAX
          ? { ...x, members: [...x.members, me], messages: [...x.messages, { id: uid(), from: 'system', name: '', text: `${me.name}님이 들어왔어요`, at: new Date().toISOString() }] }
          : x,
      ),
    )
    onJoined()
  }

  return (
    <div className="mg">
      <p className="ws-note">그룹을 만들거나 들어가면 Meeting Room 의자에 앉아 그룹 사람들끼리 대화해요. 한 그룹은 최대 6명.</p>
      {groups.length === 0 && <p className="ws-empty">아직 그룹이 없어요</p>}
      <ul className="mg-list">
        {groups.map((g) => {
          const host = g.members.find((m) => m.id === g.hostId)
          const full = g.members.length >= GROUP_MAX
          return (
            <li key={g.id}>
              <div className="mg-row">
                <div>
                  <strong>
                    {g.passHash ? '🔒 ' : ''}
                    {g.name}
                  </strong>
                  <small>
                    {g.members.length}/{GROUP_MAX}명 · 방장 {host?.name ?? '-'}
                  </small>
                </div>
                {me && (
                  <div className="mg-join">
                    {g.passHash && !full && (
                      <input type="password" placeholder="암호" value={joinPass[g.id] ?? ''} onChange={(e) => setJoinPass({ ...joinPass, [g.id]: e.target.value })} />
                    )}
                    <button disabled={full} style={full ? undefined : { background: accent, color: '#fff' }} onClick={() => void join(g)}>
                      {full ? '꽉 참' : '들어가기'}
                    </button>
                  </div>
                )}
              </div>
              {err[g.id] && <small className="mg-err">{err[g.id]}</small>}
            </li>
          )
        })}
      </ul>
      {me ? (
        <form className="mg-create" onSubmit={create}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="새 그룹 이름" maxLength={30} />
          <input type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} placeholder="암호 (선택)" />
          <button type="submit" style={{ background: accent }}>
            그룹 만들기
          </button>
        </form>
      ) : null}
      {me && err.create && <small className="mg-err">{err.create}</small>}
      {!me && (
        <p className="ws-note">👻 유령은 그룹을 볼 수만 있어요. 캐릭터가 되면 그룹에 들어갈 수 있어요.</p>
      )}
    </div>
  )
}
