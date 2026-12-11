import { CELL_RE, decodeCenter, isKoreanCell } from './geohash.ts';
import { type FetchLike, isBrandMatch, KAKAO_RADIUS_M, type PlaceRow, searchKakao, toPlaceRow } from './kakao.ts';
import { normalizeBrand } from './normalize.ts';

export const CELL_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 셀별 30일(설계 문서 6절)
export const MAX_BRANDS = 30;
export const MAX_BRAND_LEN = 40;
// 한 요청에서 카카오로 새로 받는 브랜드 수와 동시 호출 수. 나머지는 다음 요청에서 받는다.
export const MAX_REFRESH_PER_REQUEST = 8;
export const KAKAO_CONCURRENCY = 4;
// 45건에서 잘린 셀은 하루 뒤 다시 받는다.
export const TRUNCATED_TTL_MS = 24 * 60 * 60 * 1000;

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
  if (typeof cell !== 'string' || !CELL_RE.test(cell) || !isKoreanCell(cell)) throw new BadRequest('cell');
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

  const stale = brands
    .filter((b) => {
      const at = fetched.get(b.norm);
      return !at || now.getTime() - at.getTime() > CELL_TTL_MS;
    })
    .slice(0, MAX_REFRESH_PER_REQUEST);

  // 카카오 실패는 브랜드 단위로 넘어간다. 남은 캐시는 그대로 돌려준다.
  const failed: string[] = [];
  const refreshOne = async (b: { raw: string; norm: string }) => {
    let result: Awaited<ReturnType<typeof searchKakao>>;
    try {
      result = await searchKakao(deps.fetch, deps.kakaoKey, b.raw, center);
    } catch {
      failed.push(b.norm);
      return;
    }
    const rows = result.docs
      .filter((d) => isBrandMatch(b.norm, d))
      .map((d) => toPlaceRow(b.norm, d))
      .filter((r): r is PlaceRow => r != null);
    // 한 번의 upsert에 같은 키가 두 번 들어가면 Postgres가 거부하므로 id로 한 번 거른다.
    const unique = [...new Map(rows.map((r) => [r.source_place_id, r])).values()];
    if (unique.length) await deps.store.upsertPlaces(unique);
    // 잘렸으면 fetched_at을 앞당겨 기록해 하루 뒤 다시 받게 한다.
    const at = result.truncated ? new Date(now.getTime() - CELL_TTL_MS + TRUNCATED_TTL_MS) : now;
    await deps.store.markCell(cell, b.norm, at);
  };
  for (let i = 0; i < stale.length; i += KAKAO_CONCURRENCY) {
    await Promise.all(stale.slice(i, i + KAKAO_CONCURRENCY).map(refreshOne));
  }

  const places = await deps.store.placesNear(center, KAKAO_RADIUS_M, brands.map((b) => b.norm));
  return { cell, places, failed };
}
