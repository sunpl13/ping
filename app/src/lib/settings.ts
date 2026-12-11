export type RadiusM = 100 | 300;
export type Cooldown = 'hour' | 'day';

export interface Settings {
  radiusM: RadiusM;
  cooldown: Cooldown;
  /** 알림 허용 시작·끝(자정부터 분). 끝이 시작보다 작으면 자정을 넘는 시간대 */
  windowStartMin: number;
  windowEndMin: number;
  onboarded: boolean;
}

// spec.md §5-1-3, §8: 기본 100m, 하루 1번, 오전 8시~오후 10시(추정 기본값)
export const DEFAULT_SETTINGS: Settings = {
  radiusM: 100,
  cooldown: 'day',
  windowStartMin: 8 * 60,
  windowEndMin: 22 * 60,
  onboarded: false,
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
    radiusM: radius === 300 ? 300 : 100,
    cooldown: cooldown === 'hour' ? 'hour' : 'day',
    windowStartMin: clampMin(num('windowStartMin', DEFAULT_SETTINGS.windowStartMin)),
    windowEndMin: clampMin(num('windowEndMin', DEFAULT_SETTINGS.windowEndMin)),
    onboarded: m.get('onboarded') === '1',
  };
}

export function serializeSetting<K extends keyof Settings>(key: K, value: Settings[K]): string {
  if (typeof value === 'boolean') return value ? '1' : '0';
  return String(value);
}

function clampMin(v: number) {
  return Math.min(24 * 60 - 1, Math.max(0, Math.round(v)));
}

export function formatClock(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const period = h < 12 ? '오전' : '오후';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${period} ${h12}시` : `${period} ${h12}시 ${m}분`;
}
