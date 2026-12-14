import type { PermState } from '@/store/location';

/** 위치 권한 상태: 아직 모름·충분함(항상 허용) / 아예 거부 / "앱 사용 중"만 */
export type LocationAccess = 'ok' | 'denied' | 'whileInUse';

export function locationAccess(fg: PermState, bg: PermState): LocationAccess {
  if (fg === 'denied') return 'denied';
  if (fg === 'granted' && bg === 'denied') return 'whileInUse';
  // 아직 읽지 않은 상태(unknown)에는 띠를 띄우지 않는다.
  return 'ok';
}

/** 홈 안내 띠 문구. 띄울 것이 없으면 null */
export function locationStripText(access: LocationAccess): string | null {
  if (access === 'denied') return '위치를 허용해야 알림이 와요';
  if (access === 'whileInUse') return "앱을 닫아도 알림을 받으려면 위치를 '항상 허용'으로 바꿔 주세요";
  return null;
}
