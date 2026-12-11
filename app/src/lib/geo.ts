import ngeohash from 'ngeohash';

export interface LatLng {
  latitude: number;
  longitude: number;
}

// 서버와 같은 셀 크기(geohash 6자리 ≈ 1.2km × 0.6km). 서버에는 이 셀 ID만 보낸다.
export const CELL_PRECISION = 6;

export function cellOf(p: LatLng): string {
  return ngeohash.encode(p.latitude, p.longitude, CELL_PRECISION);
}

const EARTH_R = 6371000;
const rad = (d: number) => (d * Math.PI) / 180;

export function distanceM(a: LatLng, b: LatLng): number {
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// spec.md §5-5: 1km 이상은 소수점 한 자리 km(예: 1.3km), 그 아래는 m
export function formatDistance(m: number): string {
  if (m >= 1000) return `${(Math.floor(m / 100) / 10).toFixed(1)}km`;
  return `${Math.round(m)}m`;
}
