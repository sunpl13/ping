import type { PickedPlace } from '@/db/repo';
import { cellOf, distanceM, type LatLng } from '@/lib/geo';

export interface ServerPlace {
  id: string;
  brand_norm: string;
  name: string;
  category: string | null;
  phone: string | null;
  road_address: string | null;
  lat: number;
  lng: number;
}

export interface NearbyResult {
  cell: string;
  places: ServerPlace[];
  failed: string[];
}

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
const TIMEOUT_MS = 10000;

export class PlacesUnavailable extends Error {}

/** Ping 서버(Supabase Edge Function)를 부른다. 설정이 없거나 실패하면 PlacesUnavailable */
export async function call(path: string, body: unknown, fetchFn: typeof fetch = fetch): Promise<Response> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) throw new PlacesUnavailable('not_configured');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetchFn(`${SUPABASE_URL}/functions/v1/${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        apikey: SUPABASE_ANON_KEY,
      },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new PlacesUnavailable(`http_${res.status}`);
    return res;
  } catch (e) {
    if (e instanceof PlacesUnavailable) throw e;
    throw new PlacesUnavailable('network');
  } finally {
    clearTimeout(timer);
  }
}

// 정확한 좌표 대신 셀 ID만 보낸다(설계 문서 6절).
export async function fetchNearby(pos: LatLng, brands: string[], fetchFn?: typeof fetch): Promise<NearbyResult> {
  const res = await call('nearby-places', { cell: cellOf(pos), brands }, fetchFn);
  try {
    return (await res.json()) as NearbyResult;
  } catch {
    throw new PlacesUnavailable('bad_json');
  }
}

export async function sendBrandRequest(name: string, fetchFn?: typeof fetch): Promise<void> {
  await call('brand-request', { name }, fetchFn);
}

export interface SearchResult extends PickedPlace {
  distanceM: number | null;
}

interface SearchPlace {
  id: string;
  name: string;
  category: string | null;
  road_address: string | null;
  lat: number;
  lng: number;
}

// 위치가 있으면 셀만 보내고(정확한 좌표는 보내지 않는다), 거리는 앱에서 계산해 가까운 순으로 정렬한다.
export async function searchPlaces(query: string, me: LatLng | null, fetchFn?: typeof fetch): Promise<SearchResult[]> {
  const res = await call('place-search', { query: query.trim(), cell: me ? cellOf(me) : null }, fetchFn);
  let places: SearchPlace[];
  try {
    places = ((await res.json()) as { places: SearchPlace[] }).places;
    if (!Array.isArray(places)) throw new PlacesUnavailable('bad_json');
  } catch {
    throw new PlacesUnavailable('bad_json');
  }
  const out = places.map((p) => ({
    kakaoId: p.id,
    name: p.name,
    category: p.category,
    roadAddress: p.road_address,
    lat: p.lat,
    lng: p.lng,
    distanceM: me ? distanceM(me, { latitude: p.lat, longitude: p.lng }) : null,
  }));
  return me ? out.sort((a, b) => a.distanceM! - b.distanceM!) : out;
}
