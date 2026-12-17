import type { Brand, CachedPlace } from '@/db/repo';
import { buildListRows, countSummary } from '@/features/list/model';

const brand = (id: number, name: string, checked: boolean[] = [false]): Brand => ({
  id,
  name,
  normName: name,
  createdAt: id,
  allDoneAt: checked.every(Boolean) ? 1 : null,
  place: null,
  items: checked.map((c, i) => ({
    id: id * 10 + i,
    brandId: id,
    name: `품목${i}`,
    photoUri: null,
    checkedAt: c ? 1 : null,
  })),
});
const place = (brandNorm: string, dLat: number): CachedPlace => ({
  id: brandNorm + dLat,
  brandNorm,
  name: brandNorm,
  category: null,
  phone: null,
  roadAddress: null,
  lat: 37.5 + dLat,
  lng: 127,
});

it('가까운 순, 지점 없는 브랜드는 뒤(최근 등록 먼저)', () => {
  const rows = buildListRows(
    [brand(1, '다이소'), brand(2, '올리브영'), brand(3, '무인양품'), brand(4, '가상가게')],
    [place('다이소', 0.01), place('올리브영', 0.001)],
    { latitude: 37.5, longitude: 127 },
  );
  expect(rows.map((r) => r.brand.name)).toEqual(['올리브영', '다이소', '가상가게', '무인양품']);
  expect(rows[2].nearest).toBeNull();
});

it('N개 중 M개 샀어요', () => {
  expect(countSummary([brand(1, 'a', [true, false]), brand(2, 'b', [true])])).toEqual({ total: 3, bought: 2 });
});
