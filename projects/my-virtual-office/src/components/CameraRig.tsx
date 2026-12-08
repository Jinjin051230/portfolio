import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrthographicCamera, Vector3 } from 'three'

interface OrbitLike {
  target: Vector3
  update: () => void
}

/** 아이소메트릭 방향 (카메라가 바라보는 반대 방향) */
export const ISO_DIR = new Vector3(1, 1.3, 1).normalize()
const goalTarget = new Vector3()
const goalPos = new Vector3()

/** 캠퍼스, 구역, 방의 bounds에 맞춰 부드럽게 이동하고 확대 */
export default function CameraRig({
  target,
  span,
}: {
  target: [number, number, number]
  span: number
}) {
  const controls = useThree((s) => s.controls) as unknown as OrbitLike | null
  const size = useThree((s) => s.size)
  const animating = useRef(true)

  useEffect(() => {
    animating.current = true
  }, [target[0], target[1], target[2], span])

  useFrame(({ camera }, delta) => {
    if (!animating.current || !controls) return
    goalTarget.set(...target)
    const coveredWidth = span > 10
      ? (size.width >= 1000 ? 500 : size.width >= 640 ? 248 : 0)
      : (size.width >= 1000 ? 360 : 320)
    const visibleWidth = Math.max(280, size.width - coveredWidth)
    const goalZoom = Math.min(visibleWidth, size.height * 1.4) / span
    // At tablet widths the right dashboard rail is hidden, so center the 3D campus
    // in the remaining stage to the right of its persistent left navigation rail.
    const stageShiftPx = size.width >= 640 && size.width < 1000 ? 102 : 0
    const worldShift = stageShiftPx / Math.max(goalZoom, 0.1)
    goalTarget.add(new Vector3(-Math.SQRT1_2 * worldShift, 0, Math.SQRT1_2 * worldShift))
    goalPos.copy(ISO_DIR).multiplyScalar(120).add(goalTarget)
    const t = 1 - Math.exp(-delta * 4)
    camera.position.lerp(goalPos, t)
    controls.target.lerp(goalTarget, t)
    if (camera instanceof OrthographicCamera) {
      camera.zoom += (goalZoom - camera.zoom) * t
      camera.updateProjectionMatrix()
    }
    controls.update()
    const zoomDone = !(camera instanceof OrthographicCamera) || Math.abs(camera.zoom - goalZoom) < 0.05
    if (camera.position.distanceTo(goalPos) < 0.02 && controls.target.distanceTo(goalTarget) < 0.02 && zoomDone) {
      animating.current = false
    }
  })

  return null
}
