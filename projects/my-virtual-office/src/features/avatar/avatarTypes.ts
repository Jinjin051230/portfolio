/* 아바타 외형 — Supabase avatars 테이블과 같은 필드 구성 */

export type HatStyle = 'none' | 'baseball' | 'beanie' | 'bucket' | 'beret' | 'crown'
export type HairStyle = 'bob' | 'long' | 'wavy' | 'ponytail' | 'twintails' | 'bun' | 'short' | 'spiky' | 'sidepart'
export type EyeShape = 'anime' | 'bean' | 'round' | 'sparkle' | 'smile' | 'sleepy' | 'cool' | 'wink' | 'dot' | 'ring' | 'xx' | 'angry' | 'flat'
export type FaceShape = 'oval' | 'round' | 'heart' | 'square' | 'triangle'
export type BlushStyle = 'soft' | 'round' | 'none'
export type NoseShape = 'dot' | 'small' | 'line' | 'triangle' | 'none'
export type OutfitStyle =
  | 'daily'
  | 'preppy'
  | 'street'
  | 'outdoor'
  | 'hanbok'
  | 'romantic'
  | 'marine'
  | 'adventurer'
  | 'wizard'
  | 'knight'
  | 'ninja'
  | 'cyber'
  | 'astronaut'
  | 'cafe'
  | 'officer'
  | 'sports'
  | 'homebody'
  | 'wintercoat'
  | 'resort'
  | 'idol'
export type MouthShape = 'smile' | 'grin' | 'cat' | 'neutral' | 'o' | 'tongue' | 'open' | 'frown' | 'oval' | 'pout' | 'catopen'

export interface Avatar {
  /** 3D 모델 캐릭터 id (public/models/<id>) — 비어 있으면 직접 꾸민 캐릭터 */
  model: string
  hair: string
  hairStyle: HairStyle
  skin: string
  faceShape: FaceShape
  eyeShape: EyeShape
  eyeColor: string
  noseShape: NoseShape
  mouthShape: MouthShape
  mouthColor: string
  blush: BlushStyle
  outfit: OutfitStyle
  /** 메인 옷 색 */
  clothes: string
  /** 포인트 색 (하의 · 리본 · 장식) */
  bottom: string
  hatStyle: HatStyle
  hatColor: string
}

export interface AvatarStore {
  current: Avatar
  /** 직전 저장본 — '이전 설정으로 복원' */
  previous: Avatar | null
  updatedAt: string
}

export const HAIR_COLORS = [
  '#2E2522', '#1F2A44', '#76513B', '#A0522D', '#D4A24C', '#EADBC0',
  '#F2EBD9', '#A9A9A9', '#C9625A', '#F4A6C1', '#6FA8DC', '#8FD3C0', '#6E5BA8',
]
/** 애니 피부톤 (맑고 밝게, 그림자는 분홍빛) — 아주 밝은 톤부터 진한 톤까지 */
export const SKIN_COLORS = ['#FFF1EC', '#FFE6DD', '#FFDCCD', '#F9CDB6', '#EDB898', '#DCA07E', '#C48462', '#9E6446', '#774632']
/** 예전 피부색 → 새 톤 (예전에 저장한 캐릭터도 밝게) */
const LEGACY_SKIN: Record<string, string> = {
  '#FBE7D8': '#FFF1EC',
  '#F6DCC6': '#FFE6DD',
  '#E9B995': '#FFDCCD',
  '#D29A6E': '#EDB898',
  '#B07650': '#C48462',
  '#7D4E33': '#9E6446',
  '#4A3125': '#774632',
}
export const EYE_COLORS = ['#5B3A29', '#2B2B33', '#3B7DD8', '#3FA34D', '#8E5BD8', '#D6456B', '#C9962B', '#2FB5B0']
export const MOUTH_COLORS = ['#E07A8A', '#C9545F', '#F09A9D', '#D98C7A', '#B5485C']
export const CLOTHES_COLORS = ['#E8A5AD', '#8CAFD8', '#A8D5B9', '#EAD9A8', '#B9A6DA', '#F7F4EE', '#4A5268', '#F2B880']
export const BOTTOM_COLORS = ['#3B4A6B', '#2B2B33', '#8FA8C8', '#C9B8A6', '#A9B7A0', '#7A3B4A', '#E8A5AD', '#D64550', '#F7F4EE']

/** 의상 20종 — 고르면 메인 · 포인트 색이 그 의상의 기본 색으로 바뀜 */
export const OUTFITS: { id: OutfitStyle; label: string; icon: string; main: string; point: string }[] = [
  { id: 'daily', label: '데일리 후디', icon: '🎧', main: '#F1E8D6', point: '#5A5F6A' },
  { id: 'preppy', label: '학교 룩', icon: '🎒', main: '#2B3557', point: '#8C7B6B' },
  { id: 'street', label: '스트릿 룩', icon: '🛹', main: '#2A2B30', point: '#3B3D44' },
  { id: 'outdoor', label: '아웃도어', icon: '🏕️', main: '#A8966A', point: '#6E7A5A' },
  { id: 'hanbok', label: '한복 (모던)', icon: '🌸', main: '#8E7CC3', point: '#F4EFF8' },
  { id: 'romantic', label: '로맨틱 원피스', icon: '🎀', main: '#F6EEDC', point: '#B8A3D6' },
  { id: 'marine', label: '마린 룩', icon: '⚓', main: '#F7F7F5', point: '#2C3A5E' },
  { id: 'adventurer', label: '판타지 모험가', icon: '🗺️', main: '#7E2F2A', point: '#6B4A32' },
  { id: 'wizard', label: '마법사', icon: '🧙', main: '#2C3560', point: '#D9B35B' },
  { id: 'knight', label: '기사', icon: '🛡️', main: '#B8BEC8', point: '#2E4A8A' },
  { id: 'ninja', label: '닌자', icon: '🥷', main: '#222327', point: '#6B4A32' },
  { id: 'cyber', label: '사이버펑크', icon: '🕶️', main: '#B9A8E8', point: '#5B2E91' },
  { id: 'astronaut', label: '우주탐험가', icon: '🚀', main: '#F2F2F2', point: '#8FA6C9' },
  { id: 'cafe', label: '카페 직원', icon: '☕', main: '#F7F2EA', point: '#6B4630' },
  { id: 'officer', label: '제복', icon: '🎖️', main: '#1E2640', point: '#4A4E58' },
  { id: 'sports', label: '스포츠 룩', icon: '🏃', main: '#F4F4F2', point: '#26345E' },
  { id: 'homebody', label: '집콕 파자마', icon: '🧸', main: '#BFD3F0', point: '#F1E6D0' },
  { id: 'wintercoat', label: '겨울 코트', icon: '🧣', main: '#E6D7BC', point: '#6B5240' },
  { id: 'resort', label: '리조트 룩', icon: '🌺', main: '#3E9AA3', point: '#5C7EA8' },
  { id: 'idol', label: '아이돌 무대', icon: '⭐', main: '#F7F5F0', point: '#26252B' },
]

/** 예전 의상 이름 → 새 의상 (예전에 저장한 캐릭터도 그대로 열리게) */
const LEGACY_OUTFIT: Record<string, OutfitStyle> = {
  tee: 'sports',
  hoodie: 'daily',
  sweater: 'wintercoat',
  uniform: 'preppy',
  dress: 'romantic',
  overalls: 'cafe',
  raincoat: 'outdoor',
  cardigan: 'preppy',
  tracksuit: 'sports',
  pajamas: 'homebody',
  cape: 'wizard',
  labcoat: 'wintercoat',
}

export const HAT_COLORS = ['#E8A5AD', '#8CAFD8', '#A8D5B9', '#EAD9A8', '#B9A6DA', '#333333', '#F7F4EE', '#F2C94C']

export const HAIR_STYLES: { id: HairStyle; label: string }[] = [
  { id: 'bob', label: '단발' },
  { id: 'long', label: '긴 생머리' },
  { id: 'wavy', label: '웨이브' },
  { id: 'ponytail', label: '포니테일' },
  { id: 'twintails', label: '트윈테일' },
  { id: 'bun', label: '똥머리' },
  { id: 'short', label: '숏컷' },
  { id: 'spiky', label: '삐죽머리' },
  { id: 'sidepart', label: '옆가르마' },
]

export const EYE_SHAPES: { id: EyeShape; label: string }[] = [
  { id: 'anime', label: '큰 애니 눈' },
  { id: 'bean', label: '콩 눈' },
  { id: 'round', label: '동글' },
  { id: 'sparkle', label: '반짝' },
  { id: 'smile', label: '웃는 눈' },
  { id: 'sleepy', label: '졸린 눈' },
  { id: 'cool', label: '시크' },
  { id: 'wink', label: '윙크' },
  { id: 'dot', label: '콩알 ●' },
  { id: 'ring', label: '동그리 ◉' },
  { id: 'xx', label: '꾹 > <' },
  { id: 'angry', label: '삐짐' },
  { id: 'flat', label: '멍 — —' },
]

export const FACE_SHAPES: { id: FaceShape; label: string }[] = [
  { id: 'oval', label: '계란형' },
  { id: 'round', label: '둥근형' },
  { id: 'heart', label: '하트형' },
  { id: 'square', label: '각진형' },
  { id: 'triangle', label: '역삼각형' },
]

export const BLUSH_STYLES: { id: BlushStyle; label: string }[] = [
  { id: 'soft', label: '은은한 볼터치' },
  { id: 'round', label: '동그란 볼' },
  { id: 'none', label: '없음' },
]

export const NOSE_SHAPES: { id: NoseShape; label: string }[] = [
  { id: 'dot', label: '점' },
  { id: 'small', label: '작은 코' },
  { id: 'line', label: '선' },
  { id: 'triangle', label: '세모 △' },
  { id: 'none', label: '없음' },
]

export const MOUTH_SHAPES: { id: MouthShape; label: string }[] = [
  { id: 'smile', label: '미소' },
  { id: 'grin', label: '활짝' },
  { id: 'cat', label: '고양이 ω' },
  { id: 'neutral', label: '무표정' },
  { id: 'o', label: '오' },
  { id: 'tongue', label: '메롱' },
  { id: 'open', label: '와아 ▽' },
  { id: 'catopen', label: '냥 ω' },
  { id: 'frown', label: '시무룩 ∩' },
  { id: 'oval', label: '오물 ⬭' },
  { id: 'pout', label: '쪽 3' },
]

export const HAT_STYLES: { id: HatStyle; label: string; icon: string }[] = [
  { id: 'none', label: '없음', icon: '⊘' },
  { id: 'baseball', label: '야구 모자', icon: '🧢' },
  { id: 'beanie', label: '비니', icon: '🎿' },
  { id: 'bucket', label: '버킷햇', icon: '👒' },
  { id: 'beret', label: '베레모', icon: '🎨' },
  { id: 'crown', label: '왕관', icon: '👑' },
]

export const DEFAULT_AVATAR: Avatar = {
  model: '',
  hair: '#76513B',
  hairStyle: 'bob',
  skin: '#FFE6DD',
  faceShape: 'round',
  eyeShape: 'anime',
  eyeColor: '#6B4A3A',
  noseShape: 'none',
  mouthShape: 'cat',
  mouthColor: '#E07A8A',
  blush: 'soft',
  outfit: 'daily',
  clothes: '#F1E8D6',
  bottom: '#5A5F6A',
  hatStyle: 'none',
  hatColor: '#E8A5AD',
}

/** 예전에 저장된(필드가 적은) 아바타도 안전하게 불러오기 */
export const normalizeAvatar = (a?: Partial<Avatar> | null): Avatar => {
  const out = { ...DEFAULT_AVATAR, ...(a ?? {}) }
  // 예전 저장본은 blush 가 true/false
  const b: unknown = out.blush
  if (b === true) out.blush = 'soft'
  if (b === false) out.blush = 'none'
  if (typeof out.model !== 'string') out.model = ''
  if (LEGACY_SKIN[out.skin.toUpperCase()]) out.skin = LEGACY_SKIN[out.skin.toUpperCase()]
  // 예전 의상 이름이면 새 의상으로
  const o = out.outfit as string
  if (LEGACY_OUTFIT[o]) out.outfit = LEGACY_OUTFIT[o]
  else if (!OUTFITS.some((x) => x.id === o)) out.outfit = 'daily'
  return out
}

const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)]

export function randomAvatar(): Avatar {
  return {
    model: '',
    hair: pick(HAIR_COLORS),
    hairStyle: pick(HAIR_STYLES).id,
    skin: pick(SKIN_COLORS),
    faceShape: pick(FACE_SHAPES).id,
    eyeShape: pick(EYE_SHAPES).id,
    eyeColor: pick(EYE_COLORS),
    noseShape: pick(NOSE_SHAPES).id,
    mouthShape: pick(MOUTH_SHAPES).id,
    mouthColor: pick(MOUTH_COLORS),
    blush: pick(BLUSH_STYLES).id,
    outfit: pick(OUTFITS).id,
    clothes: pick(CLOTHES_COLORS),
    bottom: pick(BOTTOM_COLORS),
    hatStyle: Math.random() > 0.5 ? 'none' : pick(HAT_STYLES).id,
    hatColor: pick(HAT_COLORS),
  }
}

export const sameAvatar = (a: Avatar, b: Avatar) => (Object.keys(a) as (keyof Avatar)[]).every((k) => a[k] === b[k])
