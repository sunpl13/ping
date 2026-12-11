import { normalizeBrand } from './normalize.ts';

// 카카오 로컬 키워드 검색 응답 중 쓰는 필드(카카오 개발자 문서 기준: id·이름·분류·전화·주소·좌표·place_url)
export interface KakaoDocument {
  id: string;
  place_name: string;
  category_name: string;
  category_group_code: string;
  phone: string;
  road_address_name: string;
  address_name: string;
  x: string; // 경도
  y: string; // 위도
}

interface KakaoResponse {
  documents: KakaoDocument[];
  meta: { is_end: boolean };
}

export interface PlaceRow {
  brand_norm: string;
  name: string;
  category: string | null;
  phone: string | null;
  road_address: string | null;
  lat: number;
  lng: number;
  source: 'kakao';
  source_place_id: string;
}

export const KAKAO_RADIUS_M = 2000;
// [미확인] 한 페이지 15건. 페이지 한도는 시험판에서 확인한다. 시험판은 3페이지(45건)까지만 부른다.
const PAGE_SIZE = 15;
const MAX_PAGES = 3;

// 브랜드 이름으로 검색해도 섞여 나오는 업종(예: "다이소 앞 주차장"). 실데이터를 보며 다듬는다.
const EXCLUDED_GROUPS = new Set(['PK6', 'SW8', 'AG2', 'OL7']);
const EXCLUDED_NAME_PARTS = ['주차장', '정류장', '출구', 'atm'];

export function isBrandMatch(brandNorm: string, doc: KakaoDocument): boolean {
  if (EXCLUDED_GROUPS.has(doc.category_group_code)) return false;
  const name = normalizeBrand(doc.place_name);
  if (EXCLUDED_NAME_PARTS.some((part) => name.includes(part))) return false;
  if (name.startsWith(brandNorm)) return true;
  // "약국"처럼 업종 이름으로 등록한 경우: 분류의 마지막 단계가 같으면 통과("온누리약국")
  const lastCategory = doc.category_name.split('>').pop() ?? '';
  return normalizeBrand(lastCategory) === brandNorm && name.endsWith(brandNorm);
}

export function toPlaceRow(brandNorm: string, doc: KakaoDocument): PlaceRow | null {
  const lat = Number(doc.y);
  const lng = Number(doc.x);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {
    brand_norm: brandNorm,
    name: doc.place_name,
    category: doc.category_name.split('>').pop()?.trim() || null,
    phone: doc.phone?.trim() || null,
    road_address: doc.road_address_name?.trim() || doc.address_name?.trim() || null,
    lat,
    lng,
    source: 'kakao',
    source_place_id: doc.id,
  };
}

export type FetchLike = (url: string, init: { headers: Record<string, string> }) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

export async function searchKakao(
  fetchFn: FetchLike,
  restKey: string,
  query: string,
  center: { lat: number; lng: number },
): Promise<KakaoDocument[]> {
  const out: KakaoDocument[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const params = new URLSearchParams({
      query,
      x: String(center.lng),
      y: String(center.lat),
      radius: String(KAKAO_RADIUS_M),
      size: String(PAGE_SIZE),
      page: String(page),
      sort: 'distance',
    });
    const res = await fetchFn(`https://dapi.kakao.com/v2/local/search/keyword.json?${params}`, {
      headers: { Authorization: `KakaoAK ${restKey}` },
    });
    if (!res.ok) throw new Error(`kakao ${res.status}`);
    const body = (await res.json()) as KakaoResponse;
    out.push(...body.documents);
    if (body.meta.is_end) break;
  }
  return out;
}
