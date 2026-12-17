import type { Cooldown, Settings } from '@/lib/settings';

const HOUR_MS = 60 * 60 * 1000;
// 같은 브랜드의 다른 지점은 이 간격만 지나면 다시 알린다. 붙어 있는 두 지점에서 연달아 울리지 않게 하는 용도.
// ponytail: 30분은 추정값(목동→고속터미널 지하철 30~40분 기준). 실측 뒤 조정.
export const BRAND_GAP_MS = 30 * 60 * 1000;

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
  /** 브랜드(정규화 이름)별 마지막 알림 시각 */
  lastAlerts: Map<string, number>;
  /** 지점별 마지막 알림 시각 */
  lastPlaceAlerts: Map<string, number>;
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
  // 재알림 간격(1시간/하루)은 지점 단위. 같은 브랜드라도 다른 지점이면 BRAND_GAP_MS만 지나면 울린다.
  // 브랜드 단위로 막으면 지나가다 받은 알림 하나 때문에 정작 들를 수 있는 지점에서 하루 종일 안 울린다.
  const lastBrand = g.lastAlerts.get(brandNorm);
  if (lastBrand != null && g.now.getTime() - lastBrand < BRAND_GAP_MS) return { ok: false, reason: 'cooldown' };
  if (!cooldownPassed(g.now, g.lastPlaceAlerts.get(placeId), g.settings.cooldown))
    return { ok: false, reason: 'cooldown' };
  return { ok: true };
}
