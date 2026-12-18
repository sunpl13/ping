import { MAX_PLACE_REGIONS, nearestInside, placeIdFromRegion, REFRESH_ID, selectRegions } from '@/geofence/select';

const me = { latitude: 37.5, longitude: 127 };
const place = (i: number, brandNorm = '다이소') => ({ id: `p${i}`, brandNorm, lat: 37.5 + i * 0.001, lng: 127 });

describe('selectRegions', () => {
  it(`가까운 순 ${MAX_PLACE_REGIONS}개 + 재조회 영역 1개 = 최대 20개`, () => {
    const places = Array.from({ length: 30 }, (_, i) => place(30 - i));
    const r = selectRegions(me, places, {
      mutedPlaceIds: new Set(),
      activeBrandNorms: new Set(['다이소']),
      radiusM: 100,
    });
    expect(r).toHaveLength(20);
    expect(r[0].identifier).toBe('place:p1');
    expect(r[18].identifier).toBe('place:p19');
    expect(r[19]).toMatchObject({ identifier: REFRESH_ID, notifyOnEnter: false, notifyOnExit: true, radius: 1000 });
    expect(r.slice(0, 19).every((x) => x.radius === 100 && x.notifyOnEnter && !x.notifyOnExit)).toBe(true);
  });
  it('그만 알린 지점·다 산 브랜드는 뺀다', () => {
    const r = selectRegions(me, [place(1), place(2), place(3, '올리브영')], {
      mutedPlaceIds: new Set(['p1']),
      activeBrandNorms: new Set(['다이소']),
      radiusM: 300,
    });
    expect(r.map((x) => x.identifier)).toEqual(['place:p2', REFRESH_ID]);
    expect(r[0].radius).toBe(300);
  });
  it('살 브랜드가 없으면 아무것도 등록하지 않는다', () => {
    expect(selectRegions(me, [], { mutedPlaceIds: new Set(), activeBrandNorms: new Set(), radiusM: 100 })).toEqual([]);
  });
  it('지점이 0개여도 재조회 영역은 남긴다', () => {
    const r = selectRegions(me, [], { mutedPlaceIds: new Set(), activeBrandNorms: new Set(['다이소']), radiusM: 100 });
    expect(r.map((x) => x.identifier)).toEqual([REFRESH_ID]);
  });
  it('지역 ID ↔ 지점 ID', () => {
    expect(placeIdFromRegion('place:abc')).toBe('abc');
    expect(placeIdFromRegion(REFRESH_ID)).toBeNull();
    expect(placeIdFromRegion(undefined)).toBeNull();
  });
});

describe('nearestInside (등록 직후 근처 안내)', () => {
  const here = { latitude: 37.5, longitude: 127 };
  const at = (id: string, dLat: number) => ({ id, brandNorm: '다이소', lat: 37.5 + dLat, lng: 127 });

  it('반경 안 지점 중 가장 가까운 곳을 고른다', () => {
    const r = nearestInside(here, [at('far', 0.0008), at('near', 0.0003), at('out', 0.01)], {
      mutedPlaceIds: new Set(),
      radiusM: 100,
    });
    expect(r?.place.id).toBe('near');
    expect(Math.round(r!.distanceM)).toBe(33);
  });

  it('반경 밖뿐이면 null', () => {
    expect(nearestInside(here, [at('out', 0.01)], { mutedPlaceIds: new Set(), radiusM: 100 })).toBeNull();
  });

  it('그만 알리기 한 지점은 뺀다', () => {
    const r = nearestInside(here, [at('muted', 0.0001), at('ok', 0.0005)], {
      mutedPlaceIds: new Set(['muted']),
      radiusM: 100,
    });
    expect(r?.place.id).toBe('ok');
  });
});
