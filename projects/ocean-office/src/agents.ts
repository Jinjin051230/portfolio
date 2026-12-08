// 화면에 나오는 동물 직원들. id 는 server/agents.mjs 와 같아야 해요.
// 그림은 public/ocean/<id>.png, 자리(원본 그림 픽셀 좌표)는 oceanLayout.json 에 있어요.
import layout from './oceanLayout.json'

export type AgentId = 'orca' | 'manta' | 'jelly' | 'turtle' | 'seal' | 'otter' | 'octopus' | 'fish'

export type TeamId = 'project' | 'study' | 'design' | 'research' | 'data'

export const TEAMS: Record<TeamId, string> = {
  project: '프로젝트 팀',
  study: '스터디(번역) 팀',
  design: '디자인 팀',
  research: '리서치&라이팅 팀',
  data: '데이터&파이낸스 팀',
}

export interface Agent {
  id: AgentId
  name: string
  role: string
  team: TeamId
  intro: string
  color: string
  /** 숨쉬기 기준점: 바닥에 붙은 동물은 아래, 떠 있는 동물은 가운데 */
  grounded: boolean
  /** 이름표 자리: 기본은 아래, 다른 동물과 겹치면 오른쪽 */
  tagAt?: 'right'
  /** 팀장: 직접 만들지 않고 팀원에게 일을 나눠 맡겨요 */
  leader?: boolean
  examples: string[]
}

export const AGENTS: Agent[] = [
  // 프로젝트 팀
  {
    id: 'orca', name: '범팀장', role: '총괄 팀장', team: 'project', color: '#24386e', grounded: false, leader: true,
    intro: '일을 쪼개서 나눠 주고, 가람이 검수해 넘긴 결과까지 최종 검수해서 정리해 드려요.',
    examples: ['신제품 수제 쿠키 출시 준비해 줘: 상세페이지, 카드뉴스, 대표 이미지, 홍보 영상까지', '지금 팀 진행 상황 알려 줘'],
  },
  // 디자인 팀 (제작)
  {
    id: 'manta', name: '가람', role: '제작 팀장', team: 'design', color: '#2b78b0', grounded: false, tagAt: 'right', leader: true,
    intro: '받은 일이 잘 나뉘었는지 검토하고, 이미지·영상 순서를 정해 해롱·꼬마·몽실에게 맡겨요. 결과를 검수해서 범팀장에게 넘겨요.',
    examples: ['여름 세일 상세페이지랑 대표 이미지 2장 만들어 줘', '제작 팀 진행 상황 알려 줘'],
  },
  {
    id: 'jelly', name: '해롱', role: '상세페이지', team: 'design', color: '#7656c4', grounded: false,
    intro: '상세페이지를 기획부터 제작까지 해요. 결과는 채팅에서 바로 미리 볼 수 있어요.',
    examples: ['수제 쿠키 상세페이지 기획부터 만들어 줘. 따뜻한 갈색 톤으로', '이 상세페이지 첫 화면 카피를 더 짧게 고쳐 줘'],
  },
  {
    id: 'fish', name: '꼬마', role: 'GPT 이미지', team: 'design', color: '#e2701b', grounded: false,
    intro: 'GPT(ChatGPT)로 이미지를 만들어요. 받은 문장을 그대로 넘기고, 참고 그림(📎)도 같이 넘겨요.',
    examples: ['바다 느낌 카페 로고, 파란색과 크림색, 단순한 선', '수채화 느낌의 해파리 일러스트'],
  },
  {
    id: 'seal', name: '몽실', role: '영상·모션·음악', team: 'design', color: '#5d6a8c', grounded: true,
    intro: '영상 생성, 모션그래픽, 배경음악을 맡아요. 영상은 길이·비율·해상도를 먼저 여쭤보고, 크레딧이 들면 허락을 받아요.',
    examples: ['신메뉴 소개 5초 모션그래픽 만들어 줘', '바다 속을 헤엄치는 해달 영상 만들어 줘', '잔잔한 카페 배경음악 기획해 줘'],
  },
  // 리서치&라이팅 팀
  {
    id: 'octopus', name: '무니', role: '리서치·카드뉴스', team: 'research', color: '#e0578a', grounded: false,
    intro: '리서치해서 카드뉴스를 기획부터 제작까지 해요. 출처도 같이요!',
    examples: ['요즘 20대 다이어트 트렌드로 카드뉴스 만들어 줘', '여름철 식중독 예방법 카드뉴스 만들어 줘'],
  },
  // 스터디(번역) 팀
  {
    id: 'turtle', name: '느긋', role: '비서·작가', team: 'study', color: '#2e8657', grounded: false,
    intro: '사장님 비서예요. 글쓰기·번역·공부를 돕고, 회사에서 일어나는 일을 쉽게 설명해 드려요.',
    examples: ['요즘 회사에서 무슨 일 있었어? 쉽게 설명해 줘', '감사 인사 이메일 초안 써 줘', '일본어 기초 인사말 단어장 만들어 줘'],
  },
  // 데이터&파이낸스 팀
  {
    id: 'otter', name: '달수', role: '데이터·재무', team: 'data', color: '#7a4a2a', grounded: true,
    intro: '숫자와 표를 분석하고, 예산·비용도 정리해요. 그래프로도 보여 드려요.',
    examples: ['월별 매출 예시 데이터를 만들고 막대그래프로 그려 줘', '한 달 생활비 예산표 만들어 줘'],
  },
]

export const AGENT_BY_ID = Object.fromEntries(AGENTS.map((a) => [a.id, a])) as Record<AgentId, Agent>

export const SCENE = { width: layout.width, height: layout.height }

/** 원본 그림 안 자리를 % 로 (배경과 같이 늘어나요) */
export function placeOf(id: AgentId) {
  const b = layout.animals[id]
  return {
    left: (b.x / layout.width) * 100,
    top: (b.y / layout.height) * 100,
    width: (b.w / layout.width) * 100,
    height: (b.h / layout.height) * 100,
  }
}

export const spriteOf = (id: AgentId) => `/ocean/${id}.png`

/** 채팅창용 동그란 얼굴 아이콘 (art/faces.py 로 만들어요) */
export const faceOf = (id: AgentId) => `/ocean/faces/${id}.png`
