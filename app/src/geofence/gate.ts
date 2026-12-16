import type { Cooldown, Settings } from '@/lib/settings';

const HOUR_MS = 60 * 60 * 1000;

/** 알림 시간대 안인가. 끝이 시작보다 작으면 자정을 넘는 시간대(예: 22시~2시). 끝 시각은 포함하지 않는다. */
export function inWindow(now: Date, startMin: number, endMin: number): boolean {
  const m = now.getHours() * 60 + now.getMinutes();
  if (startMin === endMin || (startMin === 0 && endMin >= 24 * 60)) return true; // 하루 종일
  if (endMin >= 24 * 60) return m >= startMin;
  if (startMin < endMin) return m >= startMin && m < endMin;
  return m >= startMin || m < endMin;
}

/** 재알림 간격이 지났나. 하루 = 같은 날(기기 시간대 기준)에는 한 번만, 1시간 = 마지막 알림 뒤 60분 */
export function cooldownPassed(now: Date, lastFiredAt: number | undefined, cooldown: Cooldown): boolean {
  if (lastFiredAt == null) return true;
  if (cooldown === 'hour') return now.getTime() - lastFiredAt >= HOUR_MS;
  const last = new Date(lastFiredAt);
  return (
    last.getFullYear() !== now.getFullYear() || last.getMonth() !== now.getMonth() || last.getDate() !== now.getDate()
  );
}

export interface GateInput {
  now: Date;
  settings: Pick<Settings, 'cooldown' | 'windowStartMin' | 'windowEndMin' | 'pausedUntil'>;
  lastAlerts: Map<string, number>;
  mutedPlaceIds: Set<string>;
  /** 남은 품목이 있는 브랜드(정규화 이름) */
  activeBrandNorms: Set<string>;
}

export type GateResult = { ok: true } | { ok: false; reason: 'paused' | 'window' | 'cooldown' | 'muted' | 'done' };

// 지오펜스 진입은 항상 받고, 알림을 띄우기 직전에 검사한다(spec.md §10).
export function shouldNotify(placeId: string, brandNorm: string, g: GateInput): GateResult {
  if (g.now.getTime() < g.settings.pausedUntil) return { ok: false, reason: 'paused' };
  if (!inWindow(g.now, g.settings.windowStartMin, g.settings.windowEndMin)) return { ok: false, reason: 'window' };
  if (g.mutedPlaceIds.has(placeId)) return { ok: false, reason: 'muted' };
  if (!g.activeBrandNorms.has(brandNorm)) return { ok: false, reason: 'done' };
  if (!cooldownPassed(g.now, g.lastAlerts.get(brandNorm), g.settings.cooldown))
    return { ok: false, reason: 'cooldown' };
  return { ok: true };
}
