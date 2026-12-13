import type { Brand, CachedPlace } from '@/db/repo';
import { distanceM, type LatLng } from '@/lib/geo';

// 같은 건물(복합몰)로 볼 거리. 이 안의 지점은 핀 하나·시트 하나로 묶는다(spec.md §5-5).
export const SAME_SPOT_M = 25;

export interface SpotEntry {
  place: CachedPlace;
  brand: Brand; // 다 사지 않은 브랜드. items에는 체크한 품목도 있다(줄 그어 보여 줌)
}

export interface Spot {
  key: string;
  lat: number;
  lng: number;
  entries: SpotEntry[];
  label: string;
  remaining: number;
  /** 모든 지점을 그만 알리기 했으면 흐리게 */
  muted: boolean;
  distanceM: number | null;
}

export function pinLabel(brandNames: string[]): string {
  if (brandNames.length <= 2) return brandNames.join('·');
  return `${brandNames[0]} 외 ${brandNames.length - 1}`;
}

export function buildSpots(
  places: CachedPlace[],
  activeBrands: Brand[],
  mutedIds: Set<string>,
  me: LatLng | null,
): Spot[] {
  const byNorm = new Map(activeBrands.map((b) => [b.normName, b]));
  const spots: { lat: number; lng: number; entries: SpotEntry[] }[] = [];
  const sorted = [...places].sort((a, b) => a.id.localeCompare(b.id) || a.brandNorm.localeCompare(b.brandNorm));
  for (const place of sorted) {
    const brand = byNorm.get(place.brandNorm);
    if (!brand) continue;
    const near = spots.find(
      (s) =>
        distanceM({ latitude: s.lat, longitude: s.lng }, { latitude: place.lat, longitude: place.lng }) <= SAME_SPOT_M,
    );
    if (near) {
      if (!near.entries.some((e) => e.brand.normName === brand.normName)) near.entries.push({ place, brand });
    } else {
      spots.push({ lat: place.lat, lng: place.lng, entries: [{ place, brand }] });
    }
  }
  return spots.map((s) => {
    const names = s.entries.map((e) => e.brand.name);
    return {
      key: s.entries.map((e) => `${e.place.id}:${e.brand.normName}`).join('|'),
      lat: s.lat,
      lng: s.lng,
      entries: s.entries,
      label: pinLabel(names),
      remaining: s.entries.reduce((n, e) => n + e.brand.items.filter((i) => i.checkedAt == null).length, 0),
      muted: s.entries.every((e) => mutedIds.has(e.place.id)),
      distanceM: me ? distanceM(me, { latitude: s.lat, longitude: s.lng }) : null,
    };
  });
}

/** 브랜드별 가장 가까운 지점까지 거리(목록 탭). 지점이 없으면 null */
export function nearestByBrand(
  places: CachedPlace[],
  me: LatLng | null,
): Map<string, { place: CachedPlace; d: number }> {
  const out = new Map<string, { place: CachedPlace; d: number }>();
  if (!me) return out;
  for (const p of places) {
    const d = distanceM(me, { latitude: p.lat, longitude: p.lng });
    const prev = out.get(p.brandNorm);
    if (!prev || d < prev.d) out.set(p.brandNorm, { place: p, d });
  }
  return out;
}

/** 지점명에서 브랜드를 뺀 짧은 이름("다이소 가상역점" → "가상역점") */
export function branchName(placeName: string, brandName: string): string {
  const t = placeName.trim();
  if (t.startsWith(brandName)) {
    const rest = t.slice(brandName.length).trim();
    if (rest) return rest;
  }
  return t;
}

export function naverMapUrls(place: { name: string; lat: number; lng: number }) {
  // [미확인] nmap:// 형식은 시험판에서 확인한다(spec.md §10).
  const name = encodeURIComponent(place.name);
  return {
    app: `nmap://place?lat=${place.lat}&lng=${place.lng}&name=${name}&appname=app.pingnear.ping`,
    web: `https://map.naver.com/p/search/${name}`,
  };
}
