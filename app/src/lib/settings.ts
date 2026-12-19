/** 알림 반경(m). RADIUS_STEPS 중 하나 */
export type RadiusM = number;

// 설정 슬라이더가 고를 수 있는 반경. 50m 단위.
// 100m 미만은 도심 위치 오차로 알림이 늦거나 빠질 수 있어 뺀다(spec.md 결정 표).
export const RADIUS_MIN = 100;
export const RADIUS_MAX = 300;
export const RADIUS_STEP = 50;
export const RADIUS_STEPS: readonly RadiusM[] = Array.from(
  { length: (RADIUS_MAX - RADIUS_MIN) / RADIUS_STEP + 1 },
  (_, i) => RADIUS_MIN + i * RADIUS_STEP,
);

/** 저장된 값이 범위 밖이거나 단위에 맞지 않으면 가장 가까운 칸으로 맞춘다 */
export function snapRadius(v: number): RadiusM {
  if (!Number.isFinite(v)) return DEFAULT_SETTINGS.radiusM;
  const clamped = Math.min(RADIUS_MAX, Math.max(RADIUS_MIN, v));
  return RADIUS_MIN + Math.round((clamped - RADIUS_MIN) / RADIUS_STEP) * RADIUS_STEP;
}
export type Cooldown = 'hour' | 'day';

export interface Settings {
  radiusM: RadiusM;
  cooldown: Cooldown;
  /** 알림 허용 시작·끝(자정부터 분). 끝이 시작보다 작으면 자정을 넘는 시간대 */
  windowStartMin: number;
  windowEndMin: number;
  onboarded: boolean;
  /** 이 시각(ms) 전까지 알림을 띄우지 않는다. 0이면 끄지 않음 */
  pausedUntil: number;
}

// spec.md §5-1-3, §8: 기본 100m, 하루 1번, 오전 8시~오후 10시(추정 기본값)
export const DEFAULT_SETTINGS: Settings = {
  radiusM: 100,
  cooldown: 'day',
  windowStartMin: 8 * 60,
  windowEndMin: 22 * 60,
  onboarded: false,
  pausedUntil: 0,
};

export function parseSettings(rows: { key: string; value: string }[]): Settings {
  const m = new Map(rows.map((r) => [r.key, r.value]));
  const num = (k: string, d: number) => {
    const v = Number(m.get(k));
    return Number.isFinite(v) && m.has(k) ? v : d;
  };
  const radius = num('radiusM', DEFAULT_SETTINGS.radiusM);
  const cooldown = m.get('cooldown');
  return {
    radiusM: snapRadius(radius),
    cooldown: cooldown === 'hour' ? 'hour' : 'day',
    windowStartMin: clampMin(num('windowStartMin', DEFAULT_SETTINGS.windowStartMin), 24 * 60 - 1),
    // 끝은 24:00(1440)까지 허용. 끝 시각은 포함하지 않으므로 1440이면 자정 직전까지 울린다.
    windowEndMin: clampMin(num('windowEndMin', DEFAULT_SETTINGS.windowEndMin), 24 * 60),
    onboarded: m.get('onboarded') === '1',
    pausedUntil: num('pausedUntil', DEFAULT_SETTINGS.pausedUntil),
  };
}

/** "오늘은 알림 끄기": 기기 시간대 기준 다음 날 0시 */
export function pauseUntilTomorrow(now: Date): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
}

export function serializeSetting<K extends keyof Settings>(key: K, value: Settings[K]): string {
  if (typeof value === 'boolean') return value ? '1' : '0';
  return String(value);
}

function clampMin(v: number, max: number) {
  return Math.min(max, Math.max(0, Math.round(v)));
}

/** 08:00 형식 */
export function formatHHMM(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

export function formatClock(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const period = h < 12 ? '오전' : '오후';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${period} ${h12}시` : `${period} ${h12}시 ${m}분`;
}
