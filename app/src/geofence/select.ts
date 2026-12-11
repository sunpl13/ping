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
    .map(
      ({ p }): Region => ({
        identifier: placeRegionId(p.id),
        latitude: p.lat,
        longitude: p.lng,
        radius: opts.radiusM,
        notifyOnEnter: true,
        notifyOnExit: false,
      }),
    );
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
