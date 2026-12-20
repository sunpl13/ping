import Constants from 'expo-constants';
import { Platform } from 'react-native';

import type { Repo } from '@/db/repo';
import { call } from '@/places/api';

import type { MetricEvent } from './events';

// 앱 사용 단계 익명 집계(docs/marketing/tracking-plan.md).
// 보내는 값: 날짜, 단계 이름, 횟수, iOS/Android, 앱 버전. 기기 ID·위치·브랜드·품목 이름은 보내지 않는다.
// 기록은 휴대폰 안 줄(metric_queue)에 먼저 쌓고, 앱이 켜질 때 모아서 보낸다(백그라운드 작업에서는 보내지 않는다).

/** 서버(supabase/functions/_shared/metrics.ts)와 같은 한도 */
export const SEND_MAX_ROWS = 60;
export const SEND_MAX_COUNT = 100;
export const SEND_MAX_AGE_DAYS = 30;

/** 출시 빌드에서만 보낸다. 개발 빌드·시험판(EXPO_PUBLIC_TRIAL=1)·웹은 숫자를 흐리지 않도록 보내지 않는다 */
export const METRICS_ENABLED = !__DEV__ && process.env.EXPO_PUBLIC_TRIAL !== '1' && Platform.OS !== 'web';

/** 단계를 기록한다. 실패해도 앱 동작을 막지 않는다 */
export function track(repo: Repo, event: MetricEvent, now = Date.now()) {
  try {
    repo.recordMetric(event, now);
  } catch {
    // 측정은 부가 기능이다
  }
}

/** 도착 화면 한 번 방문. 처음 품목을 체크하면 매장 방문 1번으로 센다 */
export interface StoreVisit {
  tracked: boolean;
}

export function trackStoreVisit(repo: Repo, v: StoreVisit, now = Date.now()) {
  if (v.tracked) return;
  v.tracked = true;
  track(repo, 'visit', now);
  track(repo, 'first_visit', now);
}

export interface FlushOptions {
  enabled?: boolean;
  platform?: string;
  appVersion?: string | null;
  fetchFn?: typeof fetch;
}

let inFlight: Promise<boolean> | null = null;

/** 쌓인 기록을 서버로 보낸다. 보냈으면 true. 동시에 여러 번 불려도 한 번만 보낸다 */
export function flushMetrics(repo: Repo, now = Date.now(), opts: FlushOptions = {}): Promise<boolean> {
  if (!inFlight) inFlight = send(repo, now, opts).finally(() => (inFlight = null));
  return inFlight;
}

async function send(repo: Repo, now: number, opts: FlushOptions): Promise<boolean> {
  const enabled = opts.enabled ?? METRICS_ENABLED;
  const platform = opts.platform ?? Platform.OS;
  const appVersion = opts.appVersion === undefined ? Constants.expoConfig?.version : opts.appVersion;
  if (!enabled || (platform !== 'ios' && platform !== 'android') || !appVersion) return false;
  try {
    const rows = repo
      .pendingMetrics(now, SEND_MAX_AGE_DAYS, SEND_MAX_ROWS)
      .map((r) => ({ ...r, count: Math.min(r.count, SEND_MAX_COUNT) }));
    if (rows.length === 0) return false;
    await call('metrics', { platform, appVersion, counts: rows }, opts.fetchFn);
    repo.ackMetrics(rows);
    return true;
  } catch {
    // 오프라인·서버 오류면 다음에 다시 보낸다
    return false;
  }
}
