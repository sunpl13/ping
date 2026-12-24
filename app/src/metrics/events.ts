// 앱 사용 단계 익명 집계의 단계 이름(docs/marketing/tracking-plan.md).
// 서버도 이 목록을 쓴다: supabase/functions/_shared/metrics.ts (테스트가 둘이 같은지 확인한다)

/** 기기당 처음 한 번만 보내는 단계(퍼널). 순서가 퍼널 순서다 */
export const ONCE_EVENTS = ['first_open', 'location_always', 'first_brand', 'first_alert', 'first_visit'] as const;
/** 일어날 때마다 세는 사건 */
export const REPEAT_EVENTS = ['alert', 'visit', 'near_alerted', 'near_missed'] as const;
export const METRIC_EVENTS: readonly string[] = [...ONCE_EVENTS, ...REPEAT_EVENTS];

export type OnceEvent = (typeof ONCE_EVENTS)[number];
export type RepeatEvent = (typeof REPEAT_EVENTS)[number];
export type MetricEvent = OnceEvent | RepeatEvent;

/** 기기 시간대 기준 날짜 YYYY-MM-DD */
export function dayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
