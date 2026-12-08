import { useEffect, useState } from 'react'
import { signInWithGoogle, useCloudAuth } from '../features/identity/cloudAuth'
import { startPersonal, useSaveState } from '../lib/personal'

/*
 * 계정 연결 — 로그인하면 도서관 기록 · 파일이 계정에 저장되고, 노트북 · 휴대폰 · 아이패드가 같은 기록을 씀
 * 로그인 전에는 이 기기에만 저장 (로그인하면 그동안 쓴 것도 계정으로 옮기고 합침)
 */
export function AccountChip() {
  const cloud = useCloudAuth()
  const save = useSaveState()
  const [open, setOpen] = useState(false)
  const myUid = cloud.session?.user.id ?? null
  const canKeep = !!cloud.profile && (cloud.profile.is_owner || cloud.profile.status === 'active')
  const owner = !!cloud.profile?.is_owner

  useEffect(() => {
    void startPersonal(canKeep ? myUid : null, owner)
  }, [myUid, canKeep, owner])

  if (!cloud.enabled) return null
  const linked = !!save.uid && save.uid === myUid
  const label = !cloud.session
    ? '로그인하고 모든 기기에 저장'
    : !cloud.profile
      ? '계정 확인 중…'
      : !canKeep
        ? '승인 대기 — 이 기기에만 저장'
        : !linked
          ? '기록 받아 오는 중…'
          : save.state === 'offline'
            ? '인터넷 없음 — 연결되면 저장해요'
            : save.state === 'saving'
              ? '저장 중…'
              : '모든 기기에 저장됨'
  const tone = !cloud.session || (cloud.profile && !canKeep) ? 'warn' : save.state === 'offline' ? 'warn' : linked ? 'ok' : 'wait'

  return (
    <div className="lib-account">
      <button className={`lib-account-chip ${tone}`} onClick={() => (cloud.session ? setOpen((o) => !o) : signInWithGoogle())}>
        <i />
        {label}
      </button>
      {open && cloud.session && (
        <div className="lib-account-pop">
          <small>{cloud.session.user.email}</small>
          <p>노트북 · 휴대폰 · 아이패드에서 같은 Google 계정으로 로그인하면 같은 기록이 보여요.</p>
          <button className="lib-account-out" onClick={() => (setOpen(false), void cloud.signOut())}>
            로그아웃
          </button>
        </div>
      )}
    </div>
  )
}
