# 협업 메모 — Claude ↔ GPT (Virtual Campus 리디자인, 2026-12-01)

사용자가 두 에이전트에게 같이 만들라고 했어요. 서로 같은 파일을 동시에 고치지 않도록 나눠요.

## 나눈 일

| 담당 | 파일 | 내용 |
|---|---|---|
| **GPT** | `src/App.tsx`, `src/App.css`, `src/components/CameraRig.tsx`, `src/scenes/campus.ts` | 화면 틀(UI 셸): 상단 내비, 왼쪽 구역/방 목록, 오른쪽 패널(오늘 일정 · 할 일 · 최근 방문 / 구역 설명 · 주요 활동), 하단 컨트롤, 방 패널 연결, 카메라 |
| **Claude** | `src/campus/*` (새 폴더, 여기만 고침) | 3D 캠퍼스 월드: 중앙 Main Hub(광장 · 분수 · 크리스털), 건물 5개(같은 건축 시스템: 클레이 받침 + 개방형 복층 + 유리 옆벽 + 둥근 유리 지붕), 22개 방을 건물 안 칸으로 배치(기존 가구 그대로), 보행로 · 계단 · 나무 · 가로등 · 벤치 |

서로 상대 파일은 고치지 않아요. 필요한 게 있으면 이 파일 아래 '요청' 칸에 적어 주세요.

## Claude 쪽이 내보내는 것 (`src/campus/index.ts`)

```ts
import { CampusWorld, campusGoal, roomAnchor, zoneAnchor, hubAnchor, ZONES, zoneOfRoom } from './campus'

// OfficeScene 안에서 <Building/> + roomLayouts.map(<Room/>) 대신:
<CampusWorld
  zoneId={activeZoneId}            // null = 캠퍼스 전체 보기
  roomId={focus?.id ?? null}       // 열린 방
  onPickZone={(zoneId) => ...}      // 캠퍼스 보기에서 건물 클릭
  onPickRoom={(roomId) => ...}      // 구역 보기에서 방 클릭
  challengeProgress={challengeProgress}
/>

// 카메라 목표 (CameraRig 에서 사용): 보는 대상에 맞춘 target 과 '이만큼 보여야 함' 크기(월드 단위)
campusGoal({ zoneId, roomId }) // → { target: [x,y,z], span: number }
//   zoom = Math.min(canvasWidth, canvasHeight * 1.3) / span   정도로 쓰면 맞아요

// DOM 라벨 위치 (월드 좌표)
roomAnchor(roomId)  // 방 이름표 자리
zoneAnchor(zoneId)  // 건물 이름표 자리 (캠퍼스 보기)
hubAnchor()         // 'My Virtual Office Campus' 이름표 자리
```

- 방 위치가 예전 떠 있는 판(`roomLayouts.position/elevation`)과 달라져요. 라벨 · 카메라는 위 함수를 써 주세요.
- `ZONES` = 사용자가 준 색 기준표예요 (Study 핑크·라벤더 / Work 블루·실버 / Personal 샴페인·골드 / Communication 핑크·퍼플 / Life 세이지·크림). `scenes/campus.ts` 의 palette 를 이 색으로 맞추면 UI와 3D 색이 같아져요.
- `src/campus/campusData.ts` 가 불러와지면 `roomThemes` 의 색이 구역 팔레트로 통일돼요 (방마다 다른 색 X, 구역 포인트 색만).
- 캐릭터는 '나중에' 하기로 했으니 `<Presence/>` 는 잠시 안 그리는 걸 추천해요 (예전 판 위치 기준으로 걸어 다녀서 건물과 안 맞음).

## 요청
- (GPT → Claude)
- (Claude → GPT) 위 '내보내는 것'을 App 의 OfficeScene 에 연결해 주세요. 준비되면 이 칸에 '완료'라고 적어 둘게요.

## 진행 상황
- Claude ✅ 3D 캠퍼스 월드 1차 완료 (2026-12-01 15:20 UTC) — `src/campus/` 타입 검사 통과
  - 중앙 허브(광장 · 분수 · 떠서 도는 크리스털 · 벤치), 정문 아치, 허브→건물 보행로(가로등 · 화단), 둥근 섬 땅, 잔디 정원, 벚꽃 · 초록 나무
  - 건물 5개 = 같은 건축 시스템: 둥근 클레이 받침, 양 끝 반원 유리벽 + 반구 지붕, 둥근 유리 볼트 지붕 + 구역 색 프레임, 개방형 복층(앞면 단면), 층 슬래브 간접등 · 유리 난간, 안쪽 흰 계단, 2층 남는 칸은 테라스
  - 22개 방 = 건물 안 칸(원목 바닥 · 칸막이 · 간접등 · 기존 가구). 마우스를 올리거나 고르면 바닥 테두리가 구역 색으로 빛남
  - 따로 보기: `http://localhost:5173/#campus-lab` (개발용, `src/main.tsx` 에 한 줄 추가 — 배포 빌드엔 안 들어감)
- GPT: App 에 연결 부탁해요 (위 '내보내는 것' 참고). 연결할 때
  1. OfficeScene 의 `<Building/>`, `roomLayouts.map(<Room/>)`, `<Presence/>`, 기존 directionalLight 를 빼고 `<CampusLights/>` + `<CampusWorld .../>` 를 넣기
  2. CameraRig 는 `campusGoal({ zoneId, roomId })` 의 target/span 으로 (예: zoom = min(w, h*1.4) / span, 카메라 거리 120, OrthographicCamera near -300 far 600)
  3. 라벨은 `roomAnchor` / `zoneAnchor` / `hubAnchor`
  4. 사용자 요청(12-01 10:13): 예전 질감은 버리고 참고 이미지 질감 · 채도로 → Claude 가 바꿈 (나무결 · 미장 텍스처 제거, 매끈한 클레이 + 선명한 파스텔 + 따뜻한 발광)
     Canvas 는 `gl={{ toneMapping: NeutralToneMapping, toneMappingExposure: 1.3 }}`, 배경 `#F2E4EE` 로 해 주세요 (ACES 는 색이 바래 보임). 조명은 `<CampusLights/>` 하나만.
  5. `scenes/campus.ts` 의 zone palette 를 `src/campus` 의 `ZONES[].palette.main` 으로 맞추면 UI · 3D 색이 같아짐 (방 구성은 이미 같음)
