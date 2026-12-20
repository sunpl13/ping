import { RECENT_BRANDS_MAX } from '@/db/repo';
import { parseSettings } from '@/lib/settings';

import { memoryRepo } from './helpers/memoryDb';

const T = 1_765_000_000_000;

describe('repo: 브랜드·품목', () => {
  it('같은 브랜드를 다시 적으면 품목이 합쳐진다', () => {
    const repo = memoryRepo();
    const a = repo.addBrandWithItems('다이소', [{ name: '건전지 AA' }], T);
    const b = repo.addBrandWithItems(' 다 이소 ', [{ name: '수세미' }, { name: ' ' }], T + 1);
    expect(b).toEqual({ brandId: a.brandId, merged: true });
    const list = repo.listBrands();
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('다이소');
    expect(list[0].items.map((i) => i.name)).toEqual(['건전지 AA', '수세미']);
  });

  it('빈 브랜드·빈 품목은 저장하지 않는다', () => {
    const repo = memoryRepo();
    expect(() => repo.addBrandWithItems(' ', [{ name: 'x' }], T)).toThrow('brand_required');
    expect(() => repo.addBrandWithItems('다이소', [{ name: ' ' }], T)).toThrow('item_required');
    expect(repo.listBrands()).toHaveLength(0);
  });

  it('모두 체크하면 다 산 브랜드가 되고 활성 목록에서 빠진다, 품목을 더하면 다시 활성', () => {
    const repo = memoryRepo();
    const { brandId } = repo.addBrandWithItems('다이소', [{ name: 'a' }, { name: 'b' }], T);
    const [i1, i2] = repo.getBrand(brandId)!.items;
    expect(repo.setItemChecked(i1.id, true, T)).toEqual({ brandId, brandDone: false });
    expect(repo.activeBrands()[0].items.map((i) => i.name)).toEqual(['b']);
    expect(repo.setItemChecked(i2.id, true, T)).toEqual({ brandId, brandDone: true });
    expect(repo.activeBrands()).toHaveLength(0);
    expect(repo.getBrand(brandId)!.allDoneAt).toBe(T);
    repo.setItemChecked(i2.id, false, T);
    expect(repo.getBrand(brandId)!.allDoneAt).toBeNull();
    repo.checkAllItems(brandId, T);
    repo.addBrandWithItems('다이소', [{ name: 'c' }], T + 5);
    expect(repo.getBrand(brandId)!.allDoneAt).toBeNull();
    expect(repo.activeBrands()[0].items.map((i) => i.name)).toEqual(['c']);
  });

  it('모두 체크는 실제로 체크된 품목 수를 돌려주고, 이미 다 샀으면 0', () => {
    const repo = memoryRepo();
    const { brandId } = repo.addBrandWithItems('다이소', [{ name: 'a' }, { name: 'b' }, { name: 'c' }], T);
    repo.setItemChecked(repo.getBrand(brandId)!.items[0].id, true, T);
    expect(repo.checkAllItems(brandId, T + 1)).toBe(2);
    expect(repo.checkAllItems(brandId, T + 2)).toBe(0);
  });

  it('마지막 품목을 지우면 브랜드도 지운다', () => {
    const repo = memoryRepo();
    const { brandId } = repo.addBrandWithItems('다이소', [{ name: 'a' }], T);
    repo.removeItem(repo.getBrand(brandId)!.items[0].id, T);
    expect(repo.listBrands()).toHaveLength(0);
  });

  it('여러 브랜드 삭제', () => {
    const repo = memoryRepo();
    const a = repo.addBrandWithItems('다이소', [{ name: 'a' }], T);
    const b = repo.addBrandWithItems('올리브영', [{ name: 'b' }], T + 1);
    repo.addBrandWithItems('이마트', [{ name: 'c' }], T + 2);
    repo.deleteBrands([a.brandId, b.brandId]);
    expect(repo.listBrands().map((x) => x.name)).toEqual(['이마트']);
  });

  it(`최근 입력은 ${RECENT_BRANDS_MAX}개, 최신이 맨 앞`, () => {
    const repo = memoryRepo();
    for (let i = 0; i < 17; i++) repo.addBrandWithItems(`브랜드${i}`, [{ name: 'x' }], T + i);
    repo.addBrandWithItems('브랜드3', [{ name: 'y' }], T + 100);
    const recent = repo.recentBrands();
    expect(recent).toHaveLength(RECENT_BRANDS_MAX);
    expect(recent[0]).toBe('브랜드3');
    expect(recent).not.toContain('브랜드0');
    expect(recent).not.toContain('브랜드1');
  });
});

describe('repo: 지점 캐시', () => {
  const place = (id: string, brandNorm: string) => ({
    id,
    brandNorm,
    name: `${brandNorm} 가상점`,
    category: null,
    phone: null,
    roadAddress: null,
    lat: 37.5,
    lng: 127,
  });
  it('같은 지점이 두 브랜드로 와도 서로 덮어쓰지 않는다', () => {
    const repo = memoryRepo();
    repo.replacePlaces(['다이소', '약국'], [place('k1', '다이소'), place('k1', '약국')], T);
    expect(repo.placesForBrands(['다이소'])).toHaveLength(1);
    expect(repo.placesForBrands(['약국'])).toHaveLength(1);
    repo.replacePlaces(['다이소'], [], T);
    expect(repo.placesForBrands(['약국'])).toHaveLength(1);
    expect(repo.placesForBrands(['다이소'])).toHaveLength(0);
  });
  it('설정의 끝 시각은 24:00까지', () => {
    const repo = memoryRepo();
    repo.setSetting('windowEndMin', 1440);
    expect(repo.getSettings().windowEndMin).toBe(1440);
  });
  it('오늘은 알림 끄기 시각을 저장하고, 숫자가 아니면 0(꺼짐 아님)으로 읽는다', () => {
    const repo = memoryRepo();
    repo.setSetting('pausedUntil', T);
    expect(repo.getSettings().pausedUntil).toBe(T);
    repo.setSetting('pausedUntil', 0);
    expect(repo.getSettings().pausedUntil).toBe(0);
    expect(parseSettings([{ key: 'pausedUntil', value: 'abc' }]).pausedUntil).toBe(0);
    expect(parseSettings([{ key: 'pausedUntil', value: '' }]).pausedUntil).toBe(0);
    expect(parseSettings([]).pausedUntil).toBe(0);
  });
});

describe('repo: 설정·알림·데이터 지우기', () => {
  it('설정 기본값과 저장', () => {
    const repo = memoryRepo();
    expect(repo.getSettings()).toEqual({
      radiusM: 100,
      cooldown: 'day',
      windowStartMin: 480,
      windowEndMin: 1320,
      onboarded: false,
      pausedUntil: 0,
    });
    repo.setSetting('radiusM', 300);
    repo.setSetting('cooldown', 'hour');
    repo.setSetting('onboarded', true);
    expect(repo.getSettings()).toMatchObject({ radiusM: 300, cooldown: 'hour', onboarded: true });
  });

  it('알림 반경은 100~300m, 50m 단위로 맞춘다', () => {
    const r = (v: string) => parseSettings([{ key: 'radiusM', value: v }]).radiusM;
    expect(['100', '150', '200', '250', '300'].map(r)).toEqual([100, 150, 200, 250, 300]);
    expect(r('50')).toBe(100);
    expect(r('120')).toBe(100);
    expect(r('130')).toBe(150);
    expect(r('900')).toBe(300);
    expect(r('abc')).toBe(100);
    const repo = memoryRepo();
    repo.setSetting('radiusM', 150);
    expect(repo.getSettings().radiusM).toBe(150);
  });

  it('알림 내역은 30일만 보이고 오래된 것은 지운다', () => {
    const repo = memoryRepo();
    const day = 24 * 60 * 60 * 1000;
    const e = { placeId: 'p', placeName: '다이소 가상점', brandNorms: ['다이소'], brands: '다이소', itemsSummary: 'a' };
    repo.recordAlert(e, T - 31 * day);
    repo.recordAlert(e, T - 1 * day);
    expect(repo.listAlerts(T)).toHaveLength(1);
    expect(repo.lastAlerts().get('다이소')).toBe(T - day);
    expect(repo.lastPlaceAlerts().get('p')).toBe(T - day);
    repo.purgeOldAlerts(T);
    expect(repo.listAlerts(T + 100 * day)).toHaveLength(0);
  });

  it('내 데이터 지우기는 설정을 남긴다', () => {
    const repo = memoryRepo();
    repo.addBrandWithItems('다이소', [{ name: 'a' }], T);
    repo.mutePlace('p1', '다이소 가상점', T);
    repo.setSetting('onboarded', true);
    repo.wipeUserData();
    expect(repo.listBrands()).toHaveLength(0);
    expect(repo.mutedPlaces()).toHaveLength(0);
    expect(repo.recentBrands()).toHaveLength(0);
    expect(repo.getSettings().onboarded).toBe(true);
  });
});

const P = { kakaoId: '555', name: '대성철물', category: '가정,생활 > 철물점', roadAddress: '서울 가상로 1', lat: 37.5, lng: 127 };
describe('repo: 특정 장소', () => {
  it('장소 한 곳짜리 브랜드로 저장하고 캐시에 그 한 곳을 넣는다', () => {
    const repo = memoryRepo();
    const { brandId } = repo.addPlaceWithItems(P, [{ name: '실리콘' }], T);
    const b = repo.getBrand(brandId)!;
    expect(b.name).toBe('대성철물');
    expect(b.normName).toBe('place:555');
    expect(b.place).toEqual(P);
    expect(repo.placesForBrands(['place:555'])).toEqual([
      { id: 'kakao:555', brandNorm: 'place:555', name: '대성철물', category: P.category, phone: null, roadAddress: P.roadAddress, lat: 37.5, lng: 127 },
    ]);
    expect(repo.recentBrands()).not.toContain('대성철물');
  });
  it('같은 장소를 다시 등록하면 품목이 합쳐진다', () => {
    const repo = memoryRepo();
    const a = repo.addPlaceWithItems(P, [{ name: '실리콘' }], T);
    expect(repo.addPlaceWithItems(P, [{ name: '못' }], T + 1)).toEqual({ brandId: a.brandId, merged: true });
    expect(repo.getBrand(a.brandId)!.items.map((i) => i.name)).toEqual(['실리콘', '못']);
  });
  it('같은 이름의 근처 브랜드와 따로 산다', () => {
    const repo = memoryRepo();
    repo.addBrandWithItems('대성철물', [{ name: 'a' }], T);
    repo.addPlaceWithItems(P, [{ name: 'b' }], T);
    expect(repo.listBrands()).toHaveLength(2);
  });
  it('캐시가 비어도 restoreFixedPlaces가 다시 채운다', () => {
    const repo = memoryRepo();
    repo.addPlaceWithItems(P, [{ name: 'a' }], T);
    repo.replacePlaces(['place:555'], [], T); // 캐시만 지운 상황
    repo.restoreFixedPlaces(T + 1);
    expect(repo.placesForBrands(['place:555'])).toHaveLength(1);
  });
  it('근처 브랜드의 place는 null', () => {
    const repo = memoryRepo();
    const { brandId } = repo.addBrandWithItems('다이소', [{ name: 'a' }], T);
    expect(repo.getBrand(brandId)!.place).toBeNull();
  });
});
