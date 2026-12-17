import { CELL_RE, decodeCenter, isKoreanCell } from './geohash.ts';
import { EXCLUDED_GROUPS, type FetchLike, type KakaoDocument } from './kakao.ts';
import { BadRequest } from './nearby.ts';

export const MAX_QUERY_LEN = 40;
const SEARCH_RADIUS_M = 20000;
const PAGE_SIZE = 15; // 한 페이지만 부른다

// 장소 하나를 고르기 위한 검색 결과. 서버에 저장하지 않는다. id는 카카오 id.
export interface SearchPlace {
  id: string;
  name: string;
  category: string | null;
  road_address: string | null;
  lat: number;
  lng: number;
}

export function parsePlaceSearchInput(body: unknown): { query: string; cell: string | null } {
  if (typeof body !== 'object' || body == null) throw new BadRequest('body');
  const { query, cell } = body as { query?: unknown; cell?: unknown };
  const q = typeof query === 'string' ? query.trim() : '';
  if (!q || q.length > MAX_QUERY_LEN) throw new BadRequest('query');
  if (cell == null) return { query: q, cell: null };
  if (typeof cell !== 'string' || !CELL_RE.test(cell) || !isKoreanCell(cell)) throw new BadRequest('cell');
  return { query: q, cell };
}

export async function handlePlaceSearch(
  body: unknown,
  deps: { fetch: FetchLike; kakaoKey: string },
): Promise<{ places: SearchPlace[] }> {
  const { query, cell } = parsePlaceSearchInput(body);
  const params = new URLSearchParams({ query, size: String(PAGE_SIZE), sort: cell ? 'distance' : 'accuracy' });
  if (cell) {
    const c = decodeCenter(cell);
    params.set('x', String(c.lng));
    params.set('y', String(c.lat));
    params.set('radius', String(SEARCH_RADIUS_M));
  }
  const res = await deps.fetch(`https://dapi.kakao.com/v2/local/search/keyword.json?${params}`, {
    headers: { Authorization: `KakaoAK ${deps.kakaoKey}` },
  });
  if (!res.ok) throw new Error(`kakao ${res.status}`);
  const { documents } = (await res.json()) as { documents: KakaoDocument[] };

  const places: SearchPlace[] = [];
  for (const d of documents) {
    if (EXCLUDED_GROUPS.has(d.category_group_code)) continue;
    const lat = Number(d.y);
    const lng = Number(d.x);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    places.push({
      id: d.id,
      name: d.place_name,
      category: d.category_name?.trim() || null,
      road_address: d.road_address_name?.trim() || d.address_name?.trim() || null,
      lat,
      lng,
    });
  }
  return { places };
}
