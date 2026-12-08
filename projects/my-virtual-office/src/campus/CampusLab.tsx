import { useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, OrbitControls, OrthographicCamera } from '@react-three/drei'
import { NeutralToneMapping, OrthographicCamera as OCam, Vector3 } from 'three'
import type { RoomId } from '../scenes/roomThemes'
import { CampusLights, CampusWorld, campusGoal } from './CampusWorld'
import { ZONES } from './campusData'
import type { ZoneId } from './campusData'

/* 개발용: 3D 캠퍼스만 따로 보기 (#campus-lab) — App 연결 전 확인용 */

const DIR = new Vector3(1, 0.9, 1).normalize()

function Rig({ zoneId, roomId }: { zoneId: ZoneId | null; roomId: RoomId | null }) {
  const { camera, size, controls } = useThree() as unknown as { camera: OCam; size: { width: number; height: number }; controls: { target: Vector3; update: () => void } | null }
  const goal = campusGoal({ zoneId, roomId })
  useFrame((_, dt) => {
    if (!controls) return
    const t = 1 - Math.exp(-dt * 4)
    const target = new Vector3(...goal.target)
    controls.target.lerp(target, t)
    camera.position.lerp(target.clone().addScaledVector(DIR, 120), t)
    const zoom = Math.min(size.width, size.height * 1.4) / goal.span
    camera.zoom += (zoom - camera.zoom) * t
    camera.updateProjectionMatrix()
    controls.update()
  })
  return null
}

export default function CampusLab() {
  const [zoneId, setZone] = useState<ZoneId | null>(null)
  const [roomId, setRoom] = useState<RoomId | null>(null)
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#F2E4EE' }}>
      <Canvas shadows="soft" dpr={[1, 2]} gl={{ antialias: true, toneMapping: NeutralToneMapping, toneMappingExposure: 1.3 }}>
        <color attach="background" args={['#F2E4EE']} />
        <OrthographicCamera makeDefault position={[120, 108, 120]} zoom={8} near={-300} far={600} />
        <Environment resolution={256}>
          <Lightformer form="rect" intensity={2.2} color="#FFF1DF" position={[0, 6, 12]} scale={[24, 8, 1]} />
          <Lightformer form="rect" intensity={1} color="#E9DFFF" position={[-14, 4, 4]} rotation={[0, Math.PI / 2, 0]} scale={[10, 6, 1]} />
        </Environment>
        <CampusLights />
        <CampusWorld
          zoneId={zoneId}
          roomId={roomId}
          onPickZone={(z) => {
            setZone(z)
            setRoom(null)
          }}
          onPickRoom={setRoom}
        />
        <OrbitControls makeDefault enableDamping minPolarAngle={0.4} maxPolarAngle={1.3} />
        <Rig zoneId={zoneId} roomId={roomId} />
      </Canvas>
      <div style={{ position: 'absolute', top: 12, left: 12, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button onClick={() => (setZone(null), setRoom(null))}>Campus</button>
        {ZONES.map((z) => (
          <button key={z.id} onClick={() => (setZone(z.id), setRoom(null))}>
            {z.name}
          </button>
        ))}
        {roomId && <span style={{ padding: 4 }}>Room: {roomId}</span>}
      </div>
    </div>
  )
}
