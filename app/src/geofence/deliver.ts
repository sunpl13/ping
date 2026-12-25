import type { AnalyticsEvent } from '@/analytics/core';

import type { NotifyPayload } from './engine';

export interface DeliverDeps {
  repo: { wipeGeneration(): number };
  notificationPermission(): Promise<'granted' | 'denied' | 'undetermined'>;
  present(payload: NotifyPayload): Promise<void>;
  track(event: AnalyticsEvent): void;
}

/**
 * 지오펜스 작업이 알림을 보내기로 한 뒤의 흐름. 알림을 실제로 띄운 경우에만 재알림 간격·내역(commit)과
 * notification_received를 남긴다.
 *
 * 권한 조회·알림 예약을 기다리는 사이에 "내 데이터 모두 지우기"가 끝났으면 아무것도 쓰지 않는다.
 * 지우기 세대를 await 앞에서 읽어 두고 쓰기 직전에 비교한다. 저장소 호출은 JS 스레드에서 동기로 돌기 때문에
 * 비교와 쓰기 사이에 지우기가 끼어들 수 없다.
 * 돌려주는 값: 기록했으면 true.
 */
export async function deliverArrival(
  o: { payload: NotifyPayload; commit: () => void },
  deps: DeliverDeps,
): Promise<boolean> {
  const gen = deps.repo.wipeGeneration();
  if ((await deps.notificationPermission().catch(() => 'denied' as const)) !== 'granted') return false;
  try {
    await deps.present(o.payload);
  } catch {
    // 띄우지 못하면 기록하지 않는다. 다음 진입 때 다시 시도한다.
    return false;
  }
  if (deps.repo.wipeGeneration() !== gen) return false;
  o.commit();
  deps.track({ name: 'notification_received' });
  return true;
}
