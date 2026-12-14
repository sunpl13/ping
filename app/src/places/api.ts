import { cellOf, type LatLng } from '@/lib/geo';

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

async function call(path: string, body: unknown, fetchFn: typeof fetch = fetch): Promise<Response> {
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
