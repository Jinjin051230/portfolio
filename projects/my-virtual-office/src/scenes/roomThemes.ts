
export type RoomId =
  | 'study'
  | 'studyM'
  | 'project'
  | 'meeting'
  | 'lounge'
  | 'creative'
  | 'challenge'
  | 'dataLab'
  | 'research'
  | 'career'
  | 'planning'
  | 'focus'
  | 'maker'
  | 'presentation'
  | 'finance'
  | 'reflection'
  | 'wellness'
  | 'writing'
  | 'strategy'
  | 'qt'
  | 'library'
  | 'visit'
  | 'accomplish'

// Shared architectural materials
export const globalPalette = {
  ivory: '#F4F0E8',
  warmWhite: '#FFF9F0',
  naturalWood: '#B99D7D',
  lightWood: '#D8C2A5',
  sand: '#DED5C7',
  shadow: '#A69B8C',
  warmLight: '#FFE7BC',
}

// Room design configuration
export interface RoomTheme {
  name: string
  primary: string
  secondary: string
  accent: string
  floor: string
  wall: string
  furniture: string
  lighting: string
  /** 방 받침(두꺼운 바닥) 옆면 색 */
  base: string
  /** 네온 · 모니터 등 발광 색 */
  glow: string
  /** 떠 있는 바닥판(플레이트) 색 */
  plate: string
}

/* 컨셉 이미지 기준 공간별 개성 있는 색 */
export const roomThemes: Record<RoomId, RoomTheme> = {
  // Pink · Lavender · Cream
  study: {
    name: 'Study Room (S)',
    primary: '#E89BB5',
    secondary: '#C7B2E6',
    accent: '#B06A9A',
    floor: '#F2D7B6',
    wall: '#F7D3DE',
    furniture: '#F5EBDD',
    lighting: '#FFE3C2',
    base: '#D98FA8',
    glow: '#FFD6E8',
    plate: '#F4C9D9',
  },

  // Deep Raspberry · Plum (진한 톤)
  studyM: {
    name: 'Study Room (M)',
    primary: '#A61E4D',
    secondary: '#862E5C',
    accent: '#C2255C',
    floor: '#E8C3D1',
    wall: '#C25A84',
    furniture: '#F3E4EA',
    lighting: '#FFD9E6',
    base: '#7A1F45',
    glow: '#FF8FB8',
    plate: '#B8507A',
  },

  // Navy · Electric Blue · Silver
  project: {
    name: 'Project Room',
    primary: '#1F2F5C',
    secondary: '#3D6FD8',
    accent: '#4FC3F7',
    floor: '#AEB9CC',
    wall: '#2E4787',
    furniture: '#D8DEE8',
    lighting: '#CFE8FF',
    base: '#24386B',
    glow: '#4FC3F7',
    plate: '#9FDCD8',
  },

  // Ivory · Champagne Gold
  meeting: {
    name: 'Meeting Room',
    primary: '#C9A45C',
    secondary: '#EADBB8',
    accent: '#A8833D',
    floor: '#E8DCC4',
    wall: '#F7F1E5',
    furniture: '#F3EADA',
    lighting: '#FFE9C4',
    base: '#CDB585',
    glow: '#FFE2A8',
    plate: '#EEDDB3',
  },

  // Sage · Olive · Wood
  lounge: {
    name: 'Lounge',
    primary: '#7E9B6A',
    secondary: '#B9C9A3',
    accent: '#5D7A4A',
    floor: '#C9A27A',
    wall: '#A9BF98',
    furniture: '#B8895E',
    lighting: '#FFE2B8',
    base: '#8A6A4A',
    glow: '#FFD9A0',
    plate: '#C3E29E',
  },

  // Indigo · Violet · Magenta
  creative: {
    name: 'Creative Studio',
    primary: '#5B3FA8',
    secondary: '#9C6AD9',
    accent: '#E040A0',
    floor: '#4A3A78',
    wall: '#3A2C6E',
    furniture: '#7D5BB5',
    lighting: '#F7C6FF',
    base: '#2E2358',
    glow: '#FF5CC8',
    plate: '#CBC0E8',
  },

  // Rainbow
  challenge: {
    name: 'Challenge Room',
    primary: '#FF6B6B',
    secondary: '#FFD43B',
    accent: '#4DABF7',
    floor: '#F6F0FA',
    wall: '#FFF8F0',
    furniture: '#FFFFFF',
    lighting: '#FFF3D6',
    base: '#B197FC',
    glow: '#FFD43B',
    plate: '#F6C9AE',
  },
  dataLab: {
    name: 'Data Lab',
    primary: '#0B7285',
    secondary: '#3BC9DB',
    accent: '#15AABF',
    floor: '#D3F0F4',
    wall: '#C5EBF0',
    furniture: '#E9F6F8',
    lighting: '#D6F5FF',
    base: '#0B5563',
    glow: '#3BC9DB',
    plate: '#8FD3DD',
  },

  research: {
    name: 'Research Library',
    primary: '#8B5E3C',
    secondary: '#C69C72',
    accent: '#A8683A',
    floor: '#EAD7C0',
    wall: '#E9D5BD',
    furniture: '#B07F55',
    lighting: '#FFE3B8',
    base: '#6E4A2E',
    glow: '#FFD59A',
    plate: '#D9B48C',
  },

  career: {
    name: 'Career Room',
    primary: '#364FC7',
    secondary: '#91A7FF',
    accent: '#4263EB',
    floor: '#E7ECF7',
    wall: '#DDE4F5',
    furniture: '#F4F6FB',
    lighting: '#E7EEFF',
    base: '#2B3F9E',
    glow: '#91A7FF',
    plate: '#B8C6EE',
  },

  planning: {
    name: 'Planning Room',
    primary: '#1C7ED6',
    secondary: '#A5D8FF',
    accent: '#228BE6',
    floor: '#EAF4FC',
    wall: '#E3F0FB',
    furniture: '#F7FAFD',
    lighting: '#E8F4FF',
    base: '#1864AB',
    glow: '#74C0FC',
    plate: '#A9D4F5',
  },

  focus: {
    name: 'Deep Focus Room',
    primary: '#C0392B',
    secondary: '#F4A261',
    accent: '#E76F51',
    floor: '#F3DCCF',
    wall: '#EBC4B0',
    furniture: '#5B3A2E',
    lighting: '#FFD6A5',
    base: '#8E2C20',
    glow: '#FFB070',
    plate: '#E39A7E',
  },

  maker: {
    name: 'Maker Lab',
    primary: '#E8590C',
    secondary: '#FFC078',
    accent: '#FD7E14',
    floor: '#E9E4DE',
    wall: '#E2DCD4',
    furniture: '#868E96',
    lighting: '#FFE8CC',
    base: '#9C4A12',
    glow: '#FFA94D',
    plate: '#F2B48A',
  },

  presentation: {
    name: 'Presentation Room',
    primary: '#4C6EF5',
    secondary: '#DBE4FF',
    accent: '#5C7CFA',
    floor: '#F4F1EA',
    wall: '#F7F5F0',
    furniture: '#FFFFFF',
    lighting: '#FFF4DE',
    base: '#A8A29A',
    glow: '#BAC8FF',
    plate: '#E7E1D6',
  },

  finance: {
    name: 'Finance Room',
    primary: '#1B2A4A',
    secondary: '#2F9E44',
    accent: '#D4A017',
    floor: '#DDE2EA',
    wall: '#CED6E2',
    furniture: '#2C3A57',
    lighting: '#FFF1C9',
    base: '#121C33',
    glow: '#51CF66',
    plate: '#9FB0C8',
  },

  reflection: {
    name: 'Reflection Room',
    primary: '#B5651D',
    secondary: '#F2C38B',
    accent: '#D9822B',
    floor: '#EED9BF',
    wall: '#E8C9A4',
    furniture: '#8A5A35',
    lighting: '#FFD8A0',
    base: '#7A4518',
    glow: '#FFC078',
    plate: '#E5BE8E',
  },

  wellness: {
    name: 'Wellness Room',
    primary: '#2B8A3E',
    secondary: '#B2F2BB',
    accent: '#20C997',
    floor: '#E9F5EC',
    wall: '#DFF0E3',
    furniture: '#F4FAF6',
    lighting: '#E6FCF5',
    base: '#2B6E3E',
    glow: '#63E6BE',
    plate: '#9EDCCB',
  },
  writing: {
    name: 'Writing Studio',
    primary: '#C8A27C',
    secondary: '#EBDCC6',
    accent: '#B07D52',
    floor: '#F5ECDD',
    wall: '#F3E8D8',
    furniture: '#E8D5BC',
    lighting: '#FFF1DC',
    base: '#9C7B5A',
    glow: '#FFE2B8',
    plate: '#EAD9C0',
  },
  strategy: {
    name: 'Strategy Room',
    primary: '#5C6B2E',
    secondary: '#A3B06A',
    accent: '#C9A227',
    floor: '#E8E6D2',
    wall: '#E1DFC6',
    furniture: '#8A6B3E',
    lighting: '#FFEFC4',
    base: '#3F4A1E',
    glow: '#F2D16B',
    plate: '#B9BF86',
  },
  qt: {
    name: 'QT Room',
    primary: '#B08D57',
    secondary: '#DCE9F5',
    accent: '#C9A227',
    floor: '#F7F1E6',
    wall: '#F8F4EC',
    furniture: '#9C7448',
    lighting: '#FFF2D6',
    base: '#8A6D45',
    glow: '#FFE7A8',
    plate: '#D6E6F2',
  },
  library: {
    name: 'Library',
    primary: '#2B5F5A',
    secondary: '#F2E3C6',
    accent: '#D98E5B',
    floor: '#EDE3D1',
    wall: '#EAE0CC',
    furniture: '#7B5A3C',
    lighting: '#FFE9C2',
    base: '#5C4530',
    glow: '#FFD9A0',
    plate: '#BFD8C9',
  },
  // Champagne Gold · Ivory · Deep Navy — 성과 (맨 꼭대기)
  accomplish: {
    name: 'Accomplish Room',
    primary: '#D9A93F',
    secondary: '#F6EBD0',
    accent: '#B8862B',
    floor: '#F4ECDC',
    wall: '#FBF6EA',
    furniture: '#2F3A57',
    lighting: '#FFE7B3',
    base: '#8A6A2C',
    glow: '#FFD98A',
    plate: '#EBD9A6',
  },

  // Peach · Lavender · Sky — 놀러가기 (맨 꼭대기)
  visit: {
    name: 'Visit Room',
    primary: '#F2A98B',
    secondary: '#F7E1D3',
    accent: '#9C8ADE',
    floor: '#F5E8DC',
    wall: '#FBF1E8',
    furniture: '#EED9C6',
    lighting: '#FFE5CC',
    base: '#D9A98C',
    glow: '#FFD1B3',
    plate: '#F6CDB8',
  },

}

/** 챌린지 섹션 무지개 팔레트 */
export const RAINBOW = ['#FF6B6B', '#FFA94D', '#FFD43B', '#69DB7C', '#4DABF7', '#748FFC', '#DA77F2']

/**
 * 테마 색을 아이보리 쪽으로 섞어 채도/명도를 부드럽게 맞춤.
 * amount 0 = 원래 색, 1 = base 색
 */
export function softTone(
  hex: string,
  amount: number,
  base: string = globalPalette.ivory,
): string {
  const parse = (h: string) => {
    const v = h.replace('#', '')
    return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16))
  }
  const a = parse(hex)
  const b = parse(base)
  return (
    '#' +
    a
      .map((c, i) =>
        Math.round(c + (b[i] - c) * amount)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )

}
