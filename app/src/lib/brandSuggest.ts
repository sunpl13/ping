import { normalizeBrand } from './brand';

// spec.md §5-2: 추천 칩은 고정 4개
export const SUGGESTED_BRANDS = ['다이소', '올리브영', '이마트', '약국'] as const;

/** 입력한 글자가 맞는 최근·추천 브랜드 최대 3개(서버 조회 없음). 입력과 똑같으면 빼고 최근을 먼저. */
export function suggestBrands(input: string, recent: string[], max = 3): string[] {
  const q = normalizeBrand(input);
  if (!q) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of [...recent, ...SUGGESTED_BRANDS]) {
    const n = normalizeBrand(name);
    if (seen.has(n) || n === q || !n.includes(q)) continue;
    seen.add(n);
    out.push(name);
    if (out.length >= max) break;
  }
  return out;
}
