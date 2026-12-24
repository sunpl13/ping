// 알림 성공률 익명 집계(docs/marketing/tracking-plan.md 3-1). 앱을 연 순간 이미 매장 반경 안이면, 알림이 먼저 왔는지 본다.
// OS가 진입을 놓치면 앱은 그 사실을 모른다. 그래서 유저가 매장에서 앱을 여는 순간을 "실제로 도착했다"는 증거로 쓴다.
// 위치와 매장은 휴대폰 안에서만 비교하고, 서버로는 횟수만 간다.
import { distanceM, type LatLng } from '@/lib/geo';

import { type EngineDeps, gateInput, INITIAL_ENTER_GRACE_MS } from './engine';
import { shouldNotify } from './gate';

// ponytail: 30분·60초·5초는 추정값. 시험판 실측과 비교한 뒤 조정한다.
/** 이보다 오래된 알림은 이번 방문의 알림인지 알 수 없다 */
export const RECENT_ALERT_MS = 30 * 60 * 1000;
export const MAX_FIX_AGE_MS = 60 * 1000;
/** 알림과 앱 열기가 이보다 가까우면 무엇이 먼저였는지 알 수 없다(앱이 켜지는 시간, 알림을 띄우고 기록하는 시간) */
export const ORDER_MARGIN_MS = 5 * 1000;

/** 마지막으로 등록에 성공했을 때 멀리 있던 매장과, 그때의 반경·시각 */
export interface Watched {
  placeIds: string[];
  radiusM: number;
  at: number;
}

export interface Fix extends LatLng {
  accuracy: number | null;
  timestamp: number;
}

/** 앱을 연 순간. alertsOn은 이번에 연 뒤 읽은 알림 권한이고, 아직 못 읽었으면 false다 */
export interface Opened {
  at: number;
  alertsOn: boolean;
}

/** 권한 응답을 기다리지 않고 돌려준다. 응답은 이번에 연 기록에만 적혀서, 늦게 온 응답이 다음에 연 기록에 섞이지 않는다. */
export function noteOpened(at: number, permission: Promise<string>): Opened {
  const opened: Opened = { at, alertsOn: false };
  permission.then(
    (p) => {
      opened.alertsOn = p === 'granted';
    },
    () => {},
  );
  return opened;
}

/**
 * 앱을 열어 처음 얻은 위치로 한 번 센다. 지역을 다시 등록하기 직전에 부른다.
 * 중간에 기다리지 않고 한 번에 끝낸다. 그래야 재등록이나 늦게 온 진입 이벤트가 끼어들지 못한다.
 */
export function countArrival(fix: Fix, opened: Opened, deps: EngineDeps): void {
  try {
    // 읽으면서 지운다. 다음 등록이 성공할 때까지 같은 방문을 다시 세지 않는다. 지우지 못하면 세지 않는다.
    const watched = deps.repo.takeWatched();
    const result = watched && judgeArrival(fix, opened, watched, deps);
    if (result) deps.repo.recordMetric(result, deps.now().getTime());
  } catch {
    // 측정은 부가 기능이다
  }
}

/** 앱을 열기 전에 알림이 왔으면 near_alerted, 지금 울릴 조건인데 안 왔거나 연 뒤에 왔으면 near_missed, 모르면 null */
function judgeArrival(
  fix: Fix,
  opened: Opened,
  watched: Watched,
  { repo, now }: EngineDeps,
): 'near_alerted' | 'near_missed' | null {
  if (!opened.alertsOn) return null;
  const t = now().getTime();
  const { accuracy } = fix;
  if (t - watched.at < INITIAL_ENTER_GRACE_MS) return null;
  if (accuracy == null || Math.abs(t - fix.timestamp) > MAX_FIX_AGE_MS) return null;
  // 위치를 늦게 얻었으면 앱을 연 뒤에 걸어 들어왔을 수 있다
  if (t - opened.at > MAX_FIX_AGE_MS) return null;
  // 반경을 바꾼 뒤 아직 다시 등록하지 못했다
  if (repo.getSettings().radiusM !== watched.radiusM) return null;

  const inside = watched.placeIds
    .map((id) => repo.getPlace(id))
    .filter((p) => p != null)
    // 위치 오차를 더해도 반경 안일 때만 도착으로 본다
    .filter((p) => distanceM(fix, { latitude: p.lat, longitude: p.lng }) + accuracy <= watched.radiusM);
  if (!inside.length) return null;

  // 그 매장에 들어가서 울린 알림만 성공이다. 옆 매장 알림에 묶였거나 앱 안 토스트로 알린 것은 재알림 간격에만 남는다.
  const alerts = inside.flatMap((p) => repo.alertsSince(p.id, watched.at));
  if (alerts.some((at) => Math.abs(at - opened.at) < ORDER_MARGIN_MS)) return null;
  const before = alerts.filter((at) => at < opened.at);
  if (before.length) return t - Math.max(...before) <= RECENT_ALERT_MS ? 'near_alerted' : null;
  if (alerts.length) return 'near_missed';
  const gate = gateInput(repo, now());
  if (inside.some((p) => (gate.lastPlaceAlerts.get(p.id) ?? 0) >= watched.at)) return null;

  // 일시 중지·시간대·재알림 간격 때문에 안 울린 것은 놓친 것이 아니다.
  // 언제 들어왔는지 모르므로 30분 전에도 울릴 수 있었던 매장만 센다. 그보다 전에 들어와 머문 경우는 가려내지 못한다.
  const earlier = { ...gate, now: new Date(t - RECENT_ALERT_MS) };
  const expected = inside.some((p) => [gate, earlier].every((g) => shouldNotify(p.id, p.brandNorm, g).ok));
  return expected ? 'near_missed' : null;
}
