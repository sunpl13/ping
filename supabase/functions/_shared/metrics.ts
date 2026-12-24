// 앱 사용 단계 익명 집계(docs/marketing/tracking-plan.md). 기기 ID·위치·브랜드·품목 이름은 받지 않는다.
// 앱과 서버가 같은 목록을 쓴다: app/src/metrics/events.ts

/** 기기당 처음 한 번만 오는 단계(퍼널) */
export const ONCE_EVENTS = ['first_open', 'location_always', 'first_brand', 'first_alert', 'first_visit'] as const;
/** 일어날 때마다 세는 사건 */
export const REPEAT_EVENTS = ['alert', 'visit', 'near_alerted', 'near_missed'] as const;
export const METRIC_EVENTS: readonly string[] = [...ONCE_EVENTS, ...REPEAT_EVENTS];

export const MAX_ROWS = 60;
/** 한 줄의 횟수 상한. 하루에 알림이 이보다 많이 올 수는 없다 */
export const MAX_COUNT = 100;
/** 이보다 오래된 날짜는 받지 않는다(앱이 오래 오프라인이었던 경우) */
export const MAX_AGE_DAYS = 30;

export interface MetricRow {
  day: string;
  event: string;
  platform: 'ios' | 'android';
  appVersion: string;
  count: number;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const VERSION_RE = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
const DAY_MS = 86_400_000;

/** 요청 본문을 검사한다. 하나라도 이상하면 전체를 거절한다(null). today는 서버의 UTC 기준 날짜(ms) */
export function parseMetrics(body: unknown, today: number): MetricRow[] | null {
  if (typeof body !== 'object' || body == null) return null;
  const { platform, appVersion, counts } = body as Record<string, unknown>;
  if (platform !== 'ios' && platform !== 'android') return null;
  if (typeof appVersion !== 'string' || !VERSION_RE.test(appVersion)) return null;
  if (!Array.isArray(counts) || counts.length === 0 || counts.length > MAX_ROWS) return null;
  const rows: MetricRow[] = [];
  for (const c of counts) {
    if (typeof c !== 'object' || c == null) return null;
    const { day, event, count } = c as Record<string, unknown>;
    if (typeof day !== 'string' || !DAY_RE.test(day)) return null;
    const t = Date.parse(`${day}T00:00:00Z`);
    // 기기 시간대(한국 +9시간) 차이를 감안해 내일까지 받는다
    if (!Number.isFinite(t) || t > today + DAY_MS || t < today - MAX_AGE_DAYS * DAY_MS) return null;
    if (typeof event !== 'string' || !METRIC_EVENTS.includes(event)) return null;
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > MAX_COUNT) return null;
    if ((ONCE_EVENTS as readonly string[]).includes(event) && count !== 1) return null;
    rows.push({ day, event, platform, appVersion, count });
  }
  return rows;
}
