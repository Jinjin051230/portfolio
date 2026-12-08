import type { RoomId } from '../../scenes/roomThemes'
import type { CollectionConfig, Entry } from './CollectionWorkspace'
import { get, num } from './CollectionWorkspace'

/* 새 방들의 카드 구성 — 기존 방과 기능이 겹치지 않게 설계 */

const avg = (xs: number[]) => (xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1) : '–')
const recent = (entries: Entry[], days: number) => {
  const from = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10)
  return entries.filter((e) => String(get(e, 'date') ?? e.createdAt.slice(0, 10)) >= from)
}
const count = (es: Entry[], key: string, v: string) => String(es.filter((e) => get(e, key) === v).length)

export const COLLECTIONS: Partial<Record<RoomId, CollectionConfig>> = {
  dataLab: {
    storageKey: 'mvo-datalab',
    heading: '분석 · 실험',
    itemName: '실험',
    titlePlaceholder: '예: NJ 주택가격 회귀 분석',
    fields: [
      { key: 'stage', label: '단계', type: 'stage', options: ['질문', '데이터 수집', '정제', '분석 · 모델', '결과'] },
      { key: 'tool', label: '도구', type: 'select', options: ['Python', 'R', 'SQL', 'MATLAB', 'Excel', '기타'] },
      { key: 'question', label: '분석 질문 · 가설', type: 'textarea', placeholder: '무엇을 알아내고 싶은지' },
      { key: 'dataset', label: '데이터셋 (출처 링크)', type: 'url', placeholder: 'kaggle.com/…' },
      { key: 'method', label: '방법 · 모델', type: 'textarea', placeholder: '전처리, 사용한 모델, 파라미터' },
      { key: 'metric', label: '핵심 결과 수치', type: 'text', placeholder: '예: R² 0.82, accuracy 91%' },
      { key: 'findings', label: '발견한 점 · 시각화 해석', type: 'textarea' },
      { key: 'notebook', label: '노트북 · 코드 링크', type: 'url', placeholder: 'github.com/… / colab' },
      { key: 'log', label: '실험 기록', type: 'log', placeholder: '오늘 시도한 것과 결과' },
      { key: 'files', label: '데이터 · 차트 · 노트북 파일', type: 'files' },
    ],
    cardMeta: (e) => [get(e, 'tool'), get(e, 'metric')].filter(Boolean).join(' · ') || '실험',
  },
  research: {
    storageKey: 'mvo-research',
    heading: '자료 · 논문',
    itemName: '자료',
    titlePlaceholder: '논문 · 아티클 제목',
    fields: [
      { key: 'status', label: '읽기 상태', type: 'stage', options: ['읽을 예정', '읽는 중', '정리 완료'] },
      { key: 'topic', label: '연구 주제 (분류)', type: 'text', placeholder: '예: HCI, 추천 시스템' },
      { key: 'authors', label: '저자 · 연도', type: 'text', placeholder: 'Kim et al., 2024' },
      { key: 'url', label: '링크 (DOI · URL)', type: 'url' },
      { key: 'citation', label: '인용 형식 (APA 등)', type: 'textarea' },
      { key: 'summary', label: '핵심 요약', type: 'textarea' },
      { key: 'quotes', label: '기억할 부분 · 인용구', type: 'textarea' },
      { key: 'pdf', label: 'PDF', type: 'files' },
    ],
    cardMeta: (e) => String(get(e, 'topic') || get(e, 'authors') || '분류 없음'),
    summary: (es) => [
      { label: '읽을 예정', value: count(es, 'status', '읽을 예정') },
      { label: '읽는 중', value: count(es, 'status', '읽는 중') },
      { label: '정리 완료', value: count(es, 'status', '정리 완료') },
    ],
  },
  career: {
    storageKey: 'mvo-career',
    heading: '지원 현황',
    itemName: '지원',
    titlePlaceholder: '회사 · 포지션 (예: Google – Data Intern)',
    fields: [
      { key: 'stage', label: '단계', type: 'stage', options: ['관심', '지원', '코딩테스트', '면접', '오퍼', '마감'] },
      { key: 'deadline', label: '지원 마감일', type: 'date' },
      { key: 'interview', label: '면접 일정', type: 'date' },
      { key: 'url', label: '공고 · 프로필 링크', type: 'url' },
      { key: 'prep', label: '준비할 것', type: 'checklist', placeholder: '예: 자소서, 포트폴리오 링크', withDue: true },
      { key: 'notes', label: '메모 · 면접 질문 · 피드백', type: 'textarea' },
      { key: 'files', label: 'Resume · Cover letter', type: 'files' },
    ],
    cardMeta: (e) =>
      get(e, 'deadline') ? `마감 ${String(get(e, 'deadline')).slice(5)}` : get(e, 'interview') ? `면접 ${String(get(e, 'interview')).slice(5)}` : '일정 없음',
    summary: (es) => [
      { label: '진행 중', value: String(es.filter((e) => !['관심', '마감'].includes(String(get(e, 'stage')))).length) },
      { label: '면접', value: count(es, 'stage', '면접') },
      { label: '오퍼', value: count(es, 'stage', '오퍼') },
    ],
    seed: () => [
      {
        id: 'career-profile',
        title: '📄 내 Resume · LinkedIn · 포트폴리오',
        createdAt: new Date().toISOString(),
        values: { stage: '관심', notes: '최신 Resume, LinkedIn, 포트폴리오 사이트를 여기서 관리' },
      },
    ],
  },
  planning: {
    storageKey: 'mvo-planning',
    heading: '계획',
    itemName: '계획',
    titlePlaceholder: '예: Spring 2027 학기 계획',
    fields: [
      { key: 'horizon', label: '기간', type: 'select', options: ['이번 주', '이번 달', '학기', '1년', '장기'] },
      { key: 'priority', label: '우선순위', type: 'select', options: ['높음', '보통', '낮음'] },
      { key: 'goal', label: '어떤 목표를 위한 계획인지', type: 'textarea', placeholder: 'Challenge Room의 목표와 연결' },
      { key: 'steps', label: '실행 단계 · 마감일', type: 'checklist', placeholder: '구체적인 다음 행동', withDue: true },
      { key: 'risks', label: '막힐 수 있는 것 · 대안', type: 'textarea' },
      { key: 'review', label: '진행 점검', type: 'log', placeholder: '이번 점검 결과' },
    ],
    cardMeta: (e) => {
      const steps = (get(e, 'steps') as { done: boolean }[] | undefined) ?? []
      const done = steps.filter((s) => s.done).length
      return `${get(e, 'horizon') ?? '기간 미정'} · ${get(e, 'priority') ?? '-'} · ${steps.length ? Math.round((done / steps.length) * 100) : 0}%`
    },
  },
  maker: {
    storageKey: 'mvo-maker',
    heading: '제작 프로젝트',
    itemName: '제작',
    titlePlaceholder: '예: 아두이노 화분 습도 센서',
    fields: [
      { key: 'stage', label: '단계', type: 'stage', options: ['아이디어', '설계', '부품 준비', '제작', '테스트', '완성'] },
      { key: 'kind', label: '종류', type: 'select', options: ['3D 프린팅', '전자회로', '하드웨어', '공예', '기타'] },
      { key: 'parts', label: '부품 · 재료 (BOM)', type: 'checklist', placeholder: '예: Arduino Nano ×1' },
      { key: 'specs', label: '설계 · 치수 · 회로', type: 'textarea' },
      { key: 'log', label: '제작 · 테스트 기록', type: 'log' },
      { key: 'files', label: 'STL · 회로도 · 사진', type: 'files' },
    ],
    cardMeta: (e) => String(get(e, 'kind') ?? '제작'),
  },
  presentation: {
    storageKey: 'mvo-presentation',
    heading: '발표',
    itemName: '발표',
    titlePlaceholder: '예: CS 332 기말 발표',
    fields: [
      { key: 'stage', label: '준비 단계', type: 'stage', options: ['구성', '슬라이드', '연습', '발표 완료'] },
      { key: 'date', label: '발표 날짜', type: 'date' },
      { key: 'minutes', label: '발표 시간', type: 'number', unit: '분' },
      { key: 'outline', label: '핵심 메시지 · 구성', type: 'textarea', placeholder: '한 문장 메시지 → 흐름' },
      { key: 'script', label: '스피치 원고', type: 'textarea' },
      { key: 'practice', label: '연습 기록', type: 'log', placeholder: '예: 2회차 11분 – 결론 부분 빠름' },
      { key: 'feedback', label: '피드백 · 다음에 고칠 점', type: 'textarea' },
      { key: 'slides', label: '슬라이드 · 녹화 파일', type: 'files' },
    ],
    cardMeta: (e) => (get(e, 'date') ? `발표 ${String(get(e, 'date')).slice(5)}` : '날짜 미정'),
  },
  reflection: {
    storageKey: 'mvo-reflection',
    heading: '회고',
    itemName: '오늘 회고',
    titlePlaceholder: '',
    dateTitled: true,
    fields: [
      { key: 'mood', label: '오늘 컨디션', type: 'select', options: ['😄 최고', '🙂 좋음', '😐 보통', '😮‍💨 지침', '😢 힘듦'] },
      { key: 'did', label: '오늘 잘한 것', type: 'textarea' },
      { key: 'learned', label: '배운 것 · 깨달음', type: 'textarea' },
      { key: 'thoughts', label: '떠오른 생각', type: 'textarea' },
      { key: 'tomorrow', label: '내일 다르게 할 것', type: 'textarea' },
    ],
    cardMeta: (e) => String(get(e, 'mood') ?? ''),
    summary: (es) => [
      { label: '이번 주 회고', value: String(recent(es, 7).length) },
      { label: '전체 기록', value: String(es.length) },
    ],
  },
  wellness: {
    storageKey: 'mvo-wellness',
    heading: '하루 기록',
    itemName: '오늘 기록',
    titlePlaceholder: '',
    dateTitled: true,
    fields: [
      { key: 'sleep', label: '수면', type: 'number', unit: '시간' },
      { key: 'bedtime', label: '잠든 시간 → 일어난 시간', type: 'text', placeholder: '01:00 → 08:30' },
      { key: 'exercise', label: '운동', type: 'number', unit: '분' },
      { key: 'exerciseType', label: '운동 종류', type: 'text', placeholder: '러닝, 요가…' },
      { key: 'rest', label: '휴식 · 쉬는 시간', type: 'number', unit: '분' },
      { key: 'water', label: '물', type: 'number', unit: '잔' },
      { key: 'habits', label: '오늘의 습관 체크', type: 'checklist', placeholder: '예: 스트레칭, 12시 전 취침' },
      { key: 'memo', label: '몸 상태 메모', type: 'textarea' },
    ],
    cardMeta: (e) => `😴 ${num(get(e, 'sleep')) || '–'}h · 🏃 ${num(get(e, 'exercise'))}분`,
    summary: (es) => {
      const week = recent(es, 7)
      return [
        { label: '7일 평균 수면', value: `${avg(week.map((e) => num(get(e, 'sleep'))).filter(Boolean))}h` },
        { label: '7일 운동', value: `${week.reduce((s, e) => s + num(get(e, 'exercise')), 0)}분` },
        { label: '기록한 날', value: String(week.length) },
      ]
    },
  },
}
