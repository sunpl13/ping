import type { Brand, CachedPlace } from '@/db/repo';
import { isShoppingCategory, placeCategoryLabel } from '@/places/category';
import { branchName, buildSpots, nearestByBrand, pinLabel } from '@/places/groups';

it('쇼핑 핀은 상위 분류도 확인하고 화면에는 마지막 분류만 표시한다', () => {
  expect(isShoppingCategory('가정,생활 > 편의점 > 가상브랜드')).toBe(true);
  expect(isShoppingCategory('올리브영')).toBe(true);
  expect(isShoppingCategory('의료,건강 > 약국')).toBe(false);
  expect(isShoppingCategory(null)).toBe(false);
  expect(placeCategoryLabel('가정,생활 > 편의점 > 가상브랜드')).toBe('가상브랜드');
});

const brand = (name: string, items: string[]): Brand => ({
  id: name.length,
  name,
  normName: name,
  createdAt: 0,
  allDoneAt: null,
  items: items.map((n, i) => ({ id: i, brandId: 0, name: n, photoUri: null, checkedAt: null })),
});
const place = (id: string, brandNorm: string, dLat: number): CachedPlace => ({
  id,
  brandNorm,
  name: `${brandNorm} 가상${id}점`,
  category: null,
  phone: null,
  roadAddress: null,
  lat: 37.5 + dLat,
  lng: 127,
});

describe('buildSpots', () => {
  const daiso = brand('다이소', ['건전지', '수세미']);
  const olive = brand('올리브영', ['선크림']);
  it('같은 건물(25m 안)의 다른 브랜드는 핀 하나로 묶는다', () => {
    const spots = buildSpots(
      [place('a', '다이소', 0), place('b', '올리브영', 0.0001), place('c', '다이소', 0.01)],
      [daiso, olive],
      new Set(),
      {
        latitude: 37.5,
        longitude: 127,
      },
    );
    expect(spots).toHaveLength(2);
    const mall = spots.find((s) => s.entries.length === 2)!;
    expect(mall.label).toBe('다이소·올리브영');
    expect(mall.remaining).toBe(3);
    expect(mall.distanceM).toBeLessThan(1);
  });
  it('다 산 브랜드 지점은 빼고, 모두 그만 알린 핀은 흐리게', () => {
    const spots = buildSpots([place('a', '다이소', 0), place('b', '올리브영', 0.01)], [daiso], new Set(['a']), null);
    expect(spots).toHaveLength(1);
    expect(spots[0].muted).toBe(true);
    expect(spots[0].distanceM).toBeNull();
  });
});

describe('helpers', () => {
  it('pinLabel', () => {
    expect(pinLabel(['다이소'])).toBe('다이소');
    expect(pinLabel(['다이소', '올리브영', '이마트'])).toBe('다이소 외 2');
  });
  it('nearestByBrand', () => {
    const m = nearestByBrand([place('a', '다이소', 0.01), place('b', '다이소', 0.001)], {
      latitude: 37.5,
      longitude: 127,
    });
    expect(m.get('다이소')?.place.id).toBe('b');
  });
  it('branchName', () => {
    expect(branchName('다이소 가상역점', '다이소')).toBe('가상역점');
    expect(branchName('가상온누리약국', '약국')).toBe('가상온누리약국');
  });
});
