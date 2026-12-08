import { roomLayouts } from '../../scenes/RoomLayout'
import { roomThemes } from '../../scenes/roomThemes'
import { PUBLIC_ROOMS, useMyShares } from '../identity/sharing'
import { Section } from './common'

/** 내 방을 놀러온 사람에게 보여줄지 — 내 방은 나만 정함 */
export default function RoomSharing() {
  const [shared, setShared] = useMyShares()
  const rooms = roomLayouts.map((r) => r.id).filter((r) => !PUBLIC_ROOMS.includes(r))
  return (
    <Section title="내 방 공유 설정" hint="공유 = 내용까지 · 안 함 = 방만 보임">
      <div className="ws-share-list">
        {rooms.map((r) => {
          const on = shared.includes(r)
          return (
            <label key={r} className={on ? 'on' : ''}>
              <span className="ws-share-dot" style={{ background: roomThemes[r].primary }} />
              {roomThemes[r].name}
              <button type="button" role="switch" aria-checked={on} className={`ws-switch${on ? ' on' : ''}`} onClick={() => setShared(on ? shared.filter((x) => x !== r) : [...shared, r])}>
                <i />
                {on ? '공유' : '방만'}
              </button>
            </label>
          )
        })}
      </div>
      <p className="ws-note">Lounge · Meeting · Visit Room 은 모두가 함께 쓰는 공간이에요.</p>
    </Section>
  )
}
