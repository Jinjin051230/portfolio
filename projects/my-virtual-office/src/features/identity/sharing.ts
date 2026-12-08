import { useLocalState } from '../../lib/storage'
import type { RoomId } from '../../scenes/roomThemes'

/*
 * 내 방 공유 설정 — 캐릭터(소유자 · 승인 멤버)마다 자기 방을 스스로 정함
 * 공유 = 놀러온 사람이 내용까지 봄 / 공유 안 함 = 방(3D)만 보이고 내용은 잠김
 * 서버 연결 후: room_shares(owner_id, room_id) + RLS 로 내용 읽기 권한 결정
 */

/** 누구에게나 열린 공용 공간 (공유 설정과 관계없이 들어갈 수 있음) */
export const PUBLIC_ROOMS: RoomId[] = ['lounge', 'meeting', 'visit']

export function useMyShares() {
  return useLocalState<RoomId[]>('mvo-share', () => ['project', 'creative', 'library'])
}

export const canSeeContent = (room: RoomId, shared: RoomId[]) => PUBLIC_ROOMS.includes(room) || shared.includes(room)
