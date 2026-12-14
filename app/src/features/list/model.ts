import type { Brand, CachedPlace } from '@/db/repo';
import type { LatLng } from '@/lib/geo';
import { nearestByBrand } from '@/places/groups';

export interface ListRow {
  brand: Brand;
  nearest: { place: CachedPlace; d: number } | null;
  done: boolean;
}

/** 목록 탭: 가까운 순(지점이 없는 브랜드는 뒤, 그 안에서는 최근 등록 순) */
export function buildListRows(brands: Brand[], places: CachedPlace[], me: LatLng | null): ListRow[] {
  const nearest = nearestByBrand(places, me);
  return brands
    .map((brand) => ({
      brand,
      nearest: nearest.get(brand.normName) ?? null,
      done: brand.allDoneAt != null,
    }))
    .sort((a, b) => {
      if (a.nearest && b.nearest) return a.nearest.d - b.nearest.d;
      if (a.nearest) return -1;
      if (b.nearest) return 1;
      return b.brand.createdAt - a.brand.createdAt;
    });
}

export function countSummary(brands: Brand[]): { total: number; bought: number } {
  let total = 0;
  let bought = 0;
  for (const b of brands) {
    total += b.items.length;
    bought += b.items.filter((i) => i.checkedAt != null).length;
  }
  return { total, bought };
}
