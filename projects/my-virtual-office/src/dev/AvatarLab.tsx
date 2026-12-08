import { Canvas } from '@react-three/fiber'
import { OrthographicCamera } from '@react-three/drei'
import { Avatar3D } from '../components/AvatarModel'
import { normalizeAvatar } from '../features/avatar/avatarTypes'
import type { Avatar } from '../features/avatar/avatarTypes'

/* 개발용: 머리 모양 · 얼굴형을 한눈에 보는 화면 (http://localhost:5173/#avatar-lab) — 배포에는 안 들어감
 * 한 장면에 모두 (WebGL 화면을 여러 개 띄우면 브라우저가 못 버팀) */

const COLS = 3
const GAP_X = 1.15
const GAP_Y = 1.75

export default function AvatarLab() {
  const base = normalizeAvatar(undefined)
  const items: { label: string; avatar: Avatar; walking?: boolean }[] = [
    ...(['bob', 'long', 'ponytail', 'short', 'spiky', 'sidepart'] as const).map((h) => ({ label: h, avatar: { ...base, hairStyle: h, hatStyle: 'none' as const } })),
  ]
  const rows = Math.ceil(items.length / COLS)
  return (
    <div style={{ width: '100vw', height: '100vh', background: '#f6efe9', position: 'relative' }}>
      <Canvas
        gl={{ preserveDrawingBuffer: true }}
        onCreated={({ gl }) => {
          // 개발용: 잠시 뒤 화면을 서버에 저장 (Claude 가 확인용으로 봄)
          setTimeout(() => void fetch('/api/sync/dev-snapshot', { method: 'POST', body: gl.domElement.toDataURL('image/jpeg', 0.85) }), 2500)
        }}
      >
        <OrthographicCamera makeDefault position={[0, 0, 10]} zoom={120} />
        <color attach="background" args={['#F6EFE9']} />
        <ambientLight intensity={0.95} />
        <directionalLight position={[3, 5, 6]} intensity={1.5} />
        {items.map((it, i) => {
          const c = i % COLS
          const r = Math.floor(i / COLS)
          return (
            <group key={it.label} position={[(c - (COLS - 1) / 2) * GAP_X, ((rows - 1) / 2 - r) * GAP_Y - 1.0, 0]} rotation={[0, -0.4, 0]}>
              <Avatar3D avatar={it.avatar} walking={it.walking} />
            </group>
          )
        })}
      </Canvas>
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', display: 'grid', gridTemplateColumns: `repeat(${COLS}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)`, font: '600 12px system-ui', color: '#5e5258' }}>
        {items.map((it) => (
          <div key={it.label} style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'center', paddingBottom: 6 }}>
            {it.label}
          </div>
        ))}
      </div>
    </div>
  )
}
