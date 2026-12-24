import { distanceM, type LatLng } from '@/lib/geo';

// iOS는 앱 하나당 20개 지역까지 감시한다. 지점 19개 + 재조회 영역 1개(설계 문서 7.2절)
export const MAX_PLACE_REGIONS = 19;
export const REFRESH_RADIUS_M = 1000;
export const REFRESH_ID = 'refresh';
const PLACE_PREFIX = 'place:';

export interface Region {
  identifier: string;
  latitude: number;
  longitude: number;
  radius: number;
  notifyOnEnter: boolean;
  notifyOnExit: boolean;
}

export interface SelectablePlace {
  id: string;
  brandNorm: string;
  lat: number;
  lng: number;
}

export const placeRegionId = (placeId: string) => `${PLACE_PREFIX}${placeId}`;
export const placeIdFromRegion = (identifier: string | undefined) =>
  identifier?.startsWith(PLACE_PREFIX) ? identifier.slice(PLACE_PREFIX.length) : null;

export function selectRegions(
  me: LatLng,
  places: SelectablePlace[],
  opts: { mutedPlaceIds: Set<string>; activeBrandNorms: Set<string>; radiusM: number },
): Region[] {
  const picked = places
    .filter((p) => !opts.mutedPlaceIds.has(p.id) && opts.activeBrandNorms.has(p.brandNorm))
    .map((p) => ({ p, d: distanceM(me, { latitude: p.lat, longitude: p.lng }) }))
    .sort((a, b) => a.d - b.d || a.p.id.localeCompare(b.p.id))
    .slice(0, MAX_PLACE_REGIONS)
    .map(({ p }): Region => ({
      identifier: placeRegionId(p.id),
      latitude: p.lat,
      longitude: p.lng,
      radius: opts.radiusM,
      notifyOnEnter: true,
      notifyOnExit: false,
    }));
  // 지점이 0개여도 재조회 영역은 둔다. 그래야 새 동네로 가면 다시 받는다.
  if (!opts.activeBrandNorms.size) return [];
  return [
    ...picked,
    {
      identifier: REFRESH_ID,
      latitude: me.latitude,
      longitude: me.longitude,
      radius: REFRESH_RADIUS_M,
      notifyOnEnter: false,
      notifyOnExit: true,
    },
  ];
}

/**
 * 반경 안에 있는 가장 가까운 지점. 등록 직후에는 OS 진입 이벤트를 무시하므로(engine.ts) 앱 안에서 대신 알릴 때 쓴다.
 * 그만 알리기 한 지점은 뺀다.
 */
export function nearestInside<P extends SelectablePlace>(
  me: LatLng,
  places: P[],
  opts: { mutedPlaceIds: Set<string>; radiusM: number },
): { place: P; distanceM: number } | null {
  let best: { place: P; distanceM: number } | null = null;
  for (const p of places) {
    if (opts.mutedPlaceIds.has(p.id)) continue;
    const d = distanceM(me, { latitude: p.lat, longitude: p.lng });
    if (d > opts.radiusM) continue;
    if (!best || d < best.distanceM || (d === best.distanceM && p.id < best.place.id))
      best = { place: p, distanceM: d };
  }
  return best;
}

// ponytail: 200m는 추정값. 시험판 실측과 비교한 뒤 조정한다.
export const WATCH_MARGIN_M = 200;

/**
 * 방금 등록한 지역 가운데 충분히 멀리 있던 매장. 알림 성공률(arrival.ts)은 이 매장만 센다.
 * 집이 매장 근처거나 방금 등록한 경우, 경계에서 위치가 흔들린 경우를 뺀다.
 */
export function watchedPlaceIds(me: LatLng, regions: Region[]): string[] {
  return regions.flatMap((r) => {
    const id = placeIdFromRegion(r.identifier);
    return id && distanceM(me, r) > r.radius + WATCH_MARGIN_M ? [id] : [];
  });
}
