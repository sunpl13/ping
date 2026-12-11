import { CELL_RE, decodeCenter } from './geohash.ts';
import { type FetchLike, isBrandMatch, KAKAO_RADIUS_M, type PlaceRow, searchKakao, toPlaceRow } from './kakao.ts';
import { normalizeBrand } from './normalize.ts';

export const CELL_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 셀별 30일(설계 문서 6절)
export const MAX_BRANDS = 30;
export const MAX_BRAND_LEN = 40;

export interface NearbyPlace {
  id: string;
  brand_norm: string;
  name: string;
  category: string | null;
  phone: string | null;
  road_address: string | null;
  lat: number;
  lng: number;
}

// 서버 저장소. Edge Function에서는 Supabase로, 테스트에서는 메모리로 구현한다.
export interface PlaceStore {
  cellFetchedAt(cell: string, brandNorms: string[]): Promise<Map<string, Date>>;
  upsertPlaces(rows: PlaceRow[]): Promise<void>;
  markCell(cell: string, brandNorm: string, at: Date): Promise<void>;
  placesNear(center: { lat: number; lng: number }, radiusM: number, brandNorms: string[]): Promise<NearbyPlace[]>;
}

export interface NearbyDeps {
  store: PlaceStore;
  fetch: FetchLike;
  kakaoKey: string;
  now: () => Date;
}

export class BadRequest extends Error {}

export function parseNearbyInput(body: unknown): { cell: string; brands: { raw: string; norm: string }[] } {
  if (typeof body !== 'object' || body == null) throw new BadRequest('body');
  const { cell, brands } = body as { cell?: unknown; brands?: unknown };
  if (typeof cell !== 'string' || !CELL_RE.test(cell)) throw new BadRequest('cell');
  if (!Array.isArray(brands) || brands.length === 0 || brands.length > MAX_BRANDS) throw new BadRequest('brands');
  const seen = new Map<string, string>();
  for (const b of brands) {
    if (typeof b !== 'string') throw new BadRequest('brands');
    const raw = b.trim();
    const norm = normalizeBrand(raw);
    if (!norm || raw.length > MAX_BRAND_LEN) throw new BadRequest('brands');
    if (!seen.has(norm)) seen.set(norm, raw);
  }
  return { cell, brands: [...seen].map(([norm, raw]) => ({ raw, norm })) };
}

export async function handleNearby(body: unknown, deps: NearbyDeps) {
  const { cell, brands } = parseNearbyInput(body);
  const center = decodeCenter(cell);
  const now = deps.now();
  const fetched = await deps.store.cellFetchedAt(cell, brands.map((b) => b.norm));

  const stale = brands.filter((b) => {
    const at = fetched.get(b.norm);
    return !at || now.getTime() - at.getTime() > CELL_TTL_MS;
  });

  // 카카오 실패는 브랜드 단위로 넘어간다. 남은 캐시는 그대로 돌려준다.
  const failed: string[] = [];
  for (const b of stale) {
    try {
      const docs = await searchKakao(deps.fetch, deps.kakaoKey, b.raw, center);
      const rows = docs
        .filter((d) => isBrandMatch(b.norm, d))
        .map((d) => toPlaceRow(b.norm, d))
        .filter((r): r is PlaceRow => r != null);
      if (rows.length) await deps.store.upsertPlaces(rows);
      await deps.store.markCell(cell, b.norm, now);
    } catch {
      failed.push(b.norm);
    }
  }

  const places = await deps.store.placesNear(center, KAKAO_RADIUS_M, brands.map((b) => b.norm));
  return { cell, places, failed };
}
