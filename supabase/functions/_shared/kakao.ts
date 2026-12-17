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
const NARROW_RADIUS_M = 1000;

// 브랜드 이름으로 검색해도 섞여 나오는 업종(예: "다이소 앞 주차장"). 실데이터를 보며 다듬는다.
export const EXCLUDED_GROUPS = new Set(['PK6', 'SW8', 'AG2', 'OL7']);
const EXCLUDED_NAME_PARTS = ['주차장', '정류장', '출구', 'atm'];

export function isBrandMatch(brandNorm: string, doc: KakaoDocument): boolean {
  if (EXCLUDED_GROUPS.has(doc.category_group_code)) return false;
  const name = normalizeBrand(doc.place_name);
  if (EXCLUDED_NAME_PARTS.some((part) => name.includes(part))) return false;
  const lastCategory = normalizeBrand(doc.category_name.split('>').pop() ?? '');

  // 1) 분류의 마지막 단계가 브랜드면 통과("… > 다이소"). "약국"처럼 업종 이름으로 등록해도 여기서 통과한다.
  if (lastCategory === brandNorm) return true;
  // 2) 분류가 같은 이름으로 시작하는 다른 브랜드면 거른다("이마트24", "이마트에브리데이").
  if (lastCategory.startsWith(brandNorm)) return false;
  // 4) 분류 중간 단계가 브랜드와 같으면 통과한다("편의점 > GS25"에서 "편의점"으로 등록). 규칙 2가 먼저라 "이마트 > 이마트24"는 위에서 걸러진다.
  if (doc.category_name.split('>').some((step) => normalizeBrand(step) === brandNorm)) return true;
  // 3) 분류에 브랜드가 없으면 이름으로 본다. 브랜드 뒤가 비었거나 "…점"이고 숫자로 시작하지 않아야 한다.
  if (!name.startsWith(brandNorm)) return false;
  const rest = name.slice(brandNorm.length);
  return rest === '' || (rest.endsWith('점') && !/^[0-9]/.test(rest));
}

export function toPlaceRow(brandNorm: string, doc: KakaoDocument): PlaceRow | null {
  const lat = Number(doc.y);
  const lng = Number(doc.x);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {
    brand_norm: brandNorm,
    name: doc.place_name,
    category: doc.category_name.trim() || null,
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

async function searchPages(
  fetchFn: FetchLike,
  restKey: string,
  query: string,
  center: { lat: number; lng: number },
  radiusM: number,
): Promise<{ docs: KakaoDocument[]; truncated: boolean }> {
  const out: KakaoDocument[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const params = new URLSearchParams({
      query,
      x: String(center.lng),
      y: String(center.lat),
      radius: String(radiusM),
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
    if (body.meta.is_end) return { docs: out, truncated: false };
  }
  return { docs: out, truncated: true };
}

// 2km에서 45건이 넘어 잘리면 가까운 1km를 한 번 더 묻고 합친다(먼 곳은 빠질 수 있음).
export async function searchKakao(
  fetchFn: FetchLike,
  restKey: string,
  query: string,
  center: { lat: number; lng: number },
): Promise<{ docs: KakaoDocument[]; truncated: boolean }> {
  const wide = await searchPages(fetchFn, restKey, query, center, KAKAO_RADIUS_M);
  if (!wide.truncated) return wide;
  const near = await searchPages(fetchFn, restKey, query, center, NARROW_RADIUS_M);
  const byId = new Map<string, KakaoDocument>();
  for (const d of [...near.docs, ...wide.docs]) if (!byId.has(d.id)) byId.set(d.id, d);
  return { docs: [...byId.values()], truncated: near.truncated };
}
