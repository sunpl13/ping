import { handleRegionEvent, INITIAL_ENTER_GRACE_MS, nearbyOnRegister, refreshRegions } from '@/geofence/engine';
import { placeIdFromRegion, REFRESH_ID } from '@/geofence/select';
import type { NearbyResult } from '@/places/api';

import { memoryRepo } from './helpers/memoryDb';

const noon = new Date(2026, 11, 11, 12, 0);
const me = { latitude: 37.5, longitude: 127 };
const serverPlace = (id: string, brand_norm: string, dLat: number) => ({
  id,
  brand_norm,
  name: `${brand_norm} 가상${id}점`,
  category: null,
  phone: null,
  road_address: null,
  lat: 37.5 + dLat,
  lng: 127,
});

function setup() {
  const repo = memoryRepo();
  repo.addBrandWithItems('다이소', [{ name: '건전지 AA' }, { name: '수세미' }], noon.getTime() - 10);
  repo.addBrandWithItems('올리브영', [{ name: '선크림' }], noon.getTime() - 5);
  const started: { identifier: string }[][] = [];
  const calls: string[][] = [];
  let stopped = 0;
  let server: NearbyResult | Error = {
    cell: 'x',
    failed: [],
    places: [
      serverPlace('d1', '다이소', 0.0002),
      serverPlace('d2', '다이소', 0.01),
      serverPlace('o1', '올리브영', 0.0003),
    ],
  };
  const deps = {
    repo,
    now: () => noon,
    fetchNearby: async (_me: unknown, names: string[]) => {
      calls.push(names);
      if (server instanceof Error) throw server;
      return server;
    },
    startGeofencing: async (r: { identifier: string }[]) => {
      started.push(r);
    },
    stopGeofencing: async () => {
      stopped++;
    },
  };
  return { repo, deps, started, calls, stopped: () => stopped, setServer: (s: NearbyResult | Error) => (server = s) };
}

describe('refreshRegions', () => {
  it('서버 지점으로 캐시를 채우고 지역을 등록한다', async () => {
    const t = setup();
    const out = await refreshRegions(me, t.deps);
    expect(out).toEqual({ status: 'ok', regions: 3, source: 'server', failedBrands: [] });
    expect(t.started[0].map((r) => r.identifier)).toEqual(['place:d1', 'place:o1', 'place:d2', REFRESH_ID]);
  });

  it('오프라인이면 캐시로 등록한다', async () => {
    const t = setup();
    await refreshRegions(me, t.deps);
    t.setServer(new Error('offline'));
    const out = await refreshRegions(me, t.deps);
    expect(out).toMatchObject({ source: 'cache', regions: 3 });
  });

  it('서버가 실패한 브랜드의 캐시는 지우지 않는다', async () => {
    const t = setup();
    await refreshRegions(me, t.deps);
    t.setServer({ cell: 'x', failed: ['올리브영'], places: [serverPlace('d1', '다이소', 0.0002)] });
    await refreshRegions(me, t.deps);
    expect(t.repo.getPlace('o1')).not.toBeNull();
    expect(t.repo.getPlace('d2')).toBeNull();
  });

  it('살 것이 없으면 감시를 멈춘다', async () => {
    const t = setup();
    for (const b of t.repo.listBrands()) t.repo.checkAllItems(b.id, noon.getTime());
    expect(await refreshRegions(me, t.deps)).toEqual({ status: 'no_brands' });
    expect(t.stopped()).toBe(1);
  });

  it('그만 알린 지점은 등록하지 않는다', async () => {
    const t = setup();
    t.repo.mutePlace('d1', '다이소 가상d1점', noon.getTime());
    await refreshRegions(me, t.deps);
    expect(t.started[0].map((r) => r.identifier)).not.toContain('place:d1');
  });
});

describe('특정 장소', () => {
  const pick = (t: ReturnType<typeof setup>) =>
    t.repo.addPlaceWithItems(
      { kakaoId: '9', name: '대성철물', category: null, roadAddress: null, lat: 37.5001, lng: 127 },
      [{ name: '못' }],
      noon.getTime(),
    );
  const has9 = (t: ReturnType<typeof setup>) =>
    t.started.at(-1)!.some((r) => placeIdFromRegion(r.identifier) === 'kakao:9');

  it('서버에 묻지 않고, 그 한 곳에 지오펜스를 건다', async () => {
    const t = setup();
    pick(t);
    await refreshRegions(me, t.deps);
    expect(t.calls.at(-1)).not.toContain('대성철물');
    expect([...t.calls.at(-1)!].sort()).toEqual(['다이소', '올리브영']);
    expect(has9(t)).toBe(true);
  });

  it('특정 장소만 있으면 서버를 부르지 않는다', async () => {
    const t = setup();
    t.repo.deleteBrands(t.repo.listBrands().map((b) => b.id));
    pick(t);
    const out = await refreshRegions(me, t.deps);
    expect(t.calls).toHaveLength(0);
    expect(out).toMatchObject({ status: 'ok', regions: 1, source: 'server' });
    expect(t.started.at(-1)).toHaveLength(2); // 장소 + 갱신 영역
  });

  it('특정 장소 브랜드를 지우면 지오펜스에서 빠진다', async () => {
    const t = setup();
    pick(t);
    await refreshRegions(me, t.deps);
    expect(has9(t)).toBe(true);
    t.repo.deleteBrands([t.repo.listBrands().find((x) => x.place)!.id]);
    await refreshRegions(me, t.deps);
    expect(has9(t)).toBe(false);
  });

  it('오프라인이어도 특정 장소 캐시가 비었으면 다시 채운다', async () => {
    const t = setup();
    pick(t);
    t.repo.replacePlaces(['place:9'], [], noon.getTime()); // 캐시만 비운다
    t.setServer(new Error('offline'));
    await refreshRegions(me, t.deps);
    expect(has9(t)).toBe(true);
  });
});

// 등록 직후 무시 시간이 지난 뒤
const later = <D extends { now: () => Date }>(d: D): D => ({
  ...d,
  now: () => new Date(noon.getTime() + INITIAL_ENTER_GRACE_MS + 1000),
});

describe('등록 직후 진입·지점 0개', () => {
  it('등록할 때 이미 반경 안인 지점의 진입은 잠시 무시한다(OS 초기 진입 이벤트)', async () => {
    const t = setup();
    await refreshRegions(me, t.deps); // d1(약 22m), o1(약 33m)이 100m 안
    expect(handleRegionEvent('place:d1', true, t.deps)).toEqual({ kind: 'ignored', reason: 'initial_inside' });
    expect(handleRegionEvent('place:d2', true, t.deps).kind).toBe('notify');
    expect(handleRegionEvent('place:d1', true, later(t.deps)).kind).toBe('notify');
  });

  it('알림을 띄우지 못해 commit하지 않으면 기록·간격이 남지 않는다', async () => {
    const t = setup();
    await refreshRegions(me, t.deps);
    const a = handleRegionEvent('place:d2', true, t.deps);
    expect(a.kind).toBe('notify');
    expect(t.repo.lastAlerts().size).toBe(0);
    expect(handleRegionEvent('place:d2', true, t.deps).kind).toBe('notify');
  });

  it('주변 지점이 0개여도 재조회 영역은 등록한다', async () => {
    const t = setup();
    t.setServer({ cell: 'x', failed: [], places: [] });
    const out = await refreshRegions(me, t.deps);
    expect(out).toMatchObject({ status: 'ok', regions: 0 });
    expect(t.started[0].map((r) => r.identifier)).toEqual([REFRESH_ID]);
  });
});

describe('handleRegionEvent', () => {
  it('진입하면 근처 브랜드를 묶어 알림 하나, 같은 날 다시 진입하면 안 울린다', async () => {
    const t = setup();
    await refreshRegions(me, t.deps);
    const out = handleRegionEvent('place:d1', true, later(t.deps));
    expect(out.kind).toBe('notify');
    if (out.kind !== 'notify') return;
    expect(t.repo.listAlerts(noon.getTime())).toHaveLength(0);
    out.commit();
    expect(out.payload.title).toBe('🔔 근처에 다이소·올리브영이 있어요');
    expect(out.payload.body).toBe('사려던 것 3개, 지금 들러볼까요?');
    expect(out.payload.data).toEqual({
      placeId: 'd1',
      kind: 'arrival',
      brandIds: out.payload.bundle.map((b) => t.repo.listBrands().find((x) => x.normName === b.brandNorm)!.id),
    });
    expect(out.payload.data.brandIds).toHaveLength(2);
    expect(t.repo.listAlerts(noon.getTime())).toHaveLength(1);

    expect(handleRegionEvent('place:d1', true, later(t.deps))).toEqual({ kind: 'ignored', reason: 'cooldown' });
    // 묶여서 함께 울린 올리브영 지점도 오늘은 다시 안 울린다
    expect(handleRegionEvent('place:o1', true, later(t.deps))).toEqual({ kind: 'ignored', reason: 'cooldown' });
  });

  it('같은 날이어도 같은 브랜드의 다른 지점은 30분 뒤에 울린다(지나가다 받은 알림이 하루를 막지 않게)', async () => {
    const t = setup();
    await refreshRegions(me, t.deps);
    const first = handleRegionEvent('place:d1', true, later(t.deps));
    if (first.kind === 'notify') first.commit();
    const at = (min: number) => ({ ...t.deps, now: () => new Date(later(t.deps).now().getTime() + min * 60 * 1000) });
    expect(handleRegionEvent('place:d2', true, at(29))).toEqual({ kind: 'ignored', reason: 'cooldown' });
    expect(handleRegionEvent('place:d2', true, at(30)).kind).toBe('notify');
    expect(handleRegionEvent('place:d1', true, at(30))).toEqual({ kind: 'ignored', reason: 'cooldown' });
  });

  it('1시간 설정이면 1시간 뒤 다시 울린다', async () => {
    const t = setup();
    t.repo.setSetting('cooldown', 'hour');
    await refreshRegions(me, t.deps);
    const first = handleRegionEvent('place:d2', true, t.deps);
    if (first.kind === 'notify') first.commit();
    const hourLater = { ...t.deps, now: () => new Date(noon.getTime() + 60 * 60 * 1000) };
    expect(handleRegionEvent('place:d2', true, hourLater).kind).toBe('notify');
  });

  it('시간대 밖이면 안 울린다', async () => {
    const t = setup();
    await refreshRegions(me, t.deps);
    const night = { ...t.deps, now: () => new Date(2026, 11, 11, 23, 0) };
    expect(handleRegionEvent('place:d2', true, night)).toEqual({ kind: 'ignored', reason: 'window' });
  });

  it('재조회 영역을 벗어나면 refresh, 이탈·모르는 지역은 무시', () => {
    const t = setup();
    expect(handleRegionEvent(REFRESH_ID, false, t.deps)).toEqual({ kind: 'refresh' });
    expect(handleRegionEvent('place:d1', false, t.deps).kind).toBe('ignored');
    expect(handleRegionEvent('place:none', true, t.deps)).toEqual({ kind: 'ignored', reason: 'unknown_place' });
    expect(handleRegionEvent('weird', true, t.deps)).toEqual({ kind: 'ignored', reason: 'unknown_region' });
  });
});

describe('nearbyOnRegister', () => {
  // 반경 100m. 다이소 d0(약 55m)·d9(약 11m)는 안, d5(약 133m)는 밖. id 순서와 거리 순서를 일부러 엇갈리게 둔다.
  async function setupNear() {
    const t = setup();
    t.setServer({
      cell: 'x',
      failed: [],
      places: [
        serverPlace('d0', '다이소', 0.0005),
        serverPlace('d9', '다이소', 0.0001),
        serverPlace('d5', '다이소', 0.0012),
        serverPlace('o1', '올리브영', 0.0003),
      ],
    });
    await refreshRegions(me, t.deps);
    return t;
  }
  const after = (t: ReturnType<typeof setup>, min: number) => ({
    ...t.deps,
    now: () => new Date(later(t.deps).now().getTime() + min * 60 * 1000),
  });

  it('반경 안 가장 가까운 지점을 고르고, 알림 기록에는 남기지 않는다', async () => {
    const t = await setupNear();
    expect(nearbyOnRegister(me, '다이소', later(t.deps))?.place.id).toBe('d9');
    expect(t.repo.listAlerts(noon.getTime())).toHaveLength(0);
  });

  it('알리면 같은 브랜드는 30분, 알린 지점은 재알림 간격 동안 다시 알리지 않는다', async () => {
    const t = await setupNear();
    nearbyOnRegister(me, '다이소', later(t.deps));
    // 다른 브랜드 알림에 다이소가 묶이지 않는다
    const o = handleRegionEvent('place:o1', true, after(t, 1));
    expect(o.kind).toBe('notify');
    if (o.kind === 'notify') expect(o.payload.bundle.map((b) => b.brandNorm)).toEqual(['올리브영']);
    // 반경 밖이던 같은 브랜드 지점도 30분 동안은 안 울리고, 그 뒤에는 울린다(하루 막지 않음)
    expect(handleRegionEvent('place:d5', true, after(t, 29))).toEqual({ kind: 'ignored', reason: 'cooldown' });
    expect(handleRegionEvent('place:d5', true, after(t, 30)).kind).toBe('notify');
    expect(handleRegionEvent('place:d0', true, after(t, 30)).kind).toBe('notify');
    // 토스트로 알린 지점은 재알림 간격(기본 하루)
    expect(handleRegionEvent('place:d9', true, after(t, 30))).toEqual({ kind: 'ignored', reason: 'cooldown' });
  });

  it('OS 알림이 막히는 조건이면 토스트도 띄우지 않는다', async () => {
    const t = await setupNear();
    expect(nearbyOnRegister(me, '다이소', { ...t.deps, now: () => new Date(2026, 11, 11, 23, 0) })).toBeNull();
    t.repo.setSetting('pausedUntil', later(t.deps).now().getTime() + 60_000);
    expect(nearbyOnRegister(me, '다이소', later(t.deps))).toBeNull();
  });
});

describe('처리하는 도중에 "내 데이터 모두 지우기"', () => {
  it('늦게 온 매장 목록을 다시 저장하지 않는다', async () => {
    const t = setup();
    const places = () => t.repo.placesForBrands(['다이소', '올리브영']);
    const out = await refreshRegions(me, {
      ...t.deps,
      fetchNearby: async (m, names) => {
        const r = await t.deps.fetchNearby(m, names);
        t.repo.wipeUserData();
        return r;
      },
    });
    expect(places()).toEqual([]);
    expect(out).toMatchObject({ regions: 0 });
  });

  it('띄우던 알림을 알림 내역과 재알림 간격에 남기지 않는다', async () => {
    const t = setup();
    await refreshRegions(me, t.deps);
    t.repo.setSuppressedEnters([], 0);
    const o = handleRegionEvent('place:d1', true, t.deps);
    if (o.kind !== 'notify') throw new Error(JSON.stringify(o));
    t.repo.wipeUserData();
    o.commit();
    expect(t.repo.listAlerts(noon.getTime())).toEqual([]);
    expect(t.repo.lastPlaceAlerts().size).toBe(0);
    expect(t.repo.lastAlerts().size).toBe(0);
  });
});
