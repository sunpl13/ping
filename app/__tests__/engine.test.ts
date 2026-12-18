import { handleRegionEvent, INITIAL_ENTER_GRACE_MS, refreshRegions } from '@/geofence/engine';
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
