import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { initSync } from './lib/sync'
import { lazy, Suspense } from 'react'

// 개발용 캐릭터 미리보기 (#avatar-lab) — 배포 빌드에서는 빠짐
const AvatarLab = import.meta.env.DEV ? lazy(() => import('./dev/AvatarLab')) : null
const lab = AvatarLab && location.hash === '#avatar-lab'
// 3D 캠퍼스만 따로 보기 (#campus-lab)
const CampusLab = import.meta.env.DEV ? lazy(() => import('./campus/CampusLab')) : null
const campusLab = CampusLab && location.hash === '#campus-lab'
// 개인 도서관 (기획서 PLAN.md v2) — 기본 화면. 예전 사무실 화면은 #office
const LibraryApp = lazy(() => import('./library/LibraryApp'))
const office = location.hash === '#office'

// 공유 데이터(승인 요청 · 공지 등)를 먼저 받아 온 뒤 그림
void initSync().finally(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {campusLab && CampusLab ? (
        <Suspense fallback={null}>
          <CampusLab />
        </Suspense>
      ) : lab && AvatarLab ? (
        <Suspense fallback={null}>
          <AvatarLab />
        </Suspense>
      ) : office ? (
        <App />
      ) : (
        <Suspense fallback={null}>
          <LibraryApp />
        </Suspense>
      )}
    </StrictMode>,
  ),
)
