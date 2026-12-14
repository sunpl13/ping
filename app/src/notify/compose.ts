import { distanceM } from '@/lib/geo';
import { iGa } from '@/lib/josa';

export interface BundleBrand {
  brandNorm: string;
  brandName: string;
  placeId: string;
  placeName: string;
  remainingItems: string[];
}

/** 진입한 지점 근처(반경 안)에 있는 다른 브랜드 지점도 한 알림으로 묶는다(spec.md §5-6). */
export function bundleNearby<P extends { id: string; brandNorm: string; lat: number; lng: number }>(
  entered: P,
  candidates: P[],
  radiusM: number,
): P[] {
  const byBrand = new Map<string, { p: P; d: number }>();
  byBrand.set(entered.brandNorm, { p: entered, d: 0 });
  for (const c of candidates) {
    if (c.brandNorm === entered.brandNorm) continue;
    const d = distanceM({ latitude: entered.lat, longitude: entered.lng }, { latitude: c.lat, longitude: c.lng });
    if (d > radiusM) continue;
    const prev = byBrand.get(c.brandNorm);
    if (!prev || d < prev.d) byBrand.set(c.brandNorm, { p: c, d });
  }
  return [...byBrand.values()].map((v) => v.p);
}

function itemsPhrase(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items[0]} 외 ${items.length - 1}개`;
}

// spec.md §6 알림 문구(초안). headline·summary는 알림 내역에 쓴다.
export function composeNotification(
  bundle: BundleBrand[],
  radiusM: number,
): { title: string; body: string; headline: string; summary: string } {
  let headline: string;
  let summary: string;
  if (bundle.length === 1) {
    const b = bundle[0];
    headline = `${iGa(b.placeName)} ${radiusM}m 안에 있어요`;
    summary = `사려던 ${itemsPhrase(b.remainingItems)}`;
  } else {
    const total = bundle.reduce((n, b) => n + b.remainingItems.length, 0);
    headline = `근처에 ${iGa(bundle.map((b) => b.brandName).join('·'))} 있어요`;
    summary = `사려던 것 ${total}개`;
  }
  return { title: `🔔 ${headline}`, body: `${summary}, 지금 들러볼까요?`, headline, summary };
}

export function composeToast(bundle: BundleBrand[]): string {
  if (bundle.length === 1) return `${iGa(bundle[0].placeName)} 근처에 있어요`;
  return `${iGa(bundle.map((b) => b.brandName).join('·'))} 근처에 있어요`;
}
