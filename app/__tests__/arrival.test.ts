import { createRepo } from '@/db/repo';
import { migrate } from '@/db/schema';
import { countArrival, noteOpened, MAX_FIX_AGE_MS, RECENT_ALERT_MS } from '@/geofence/arrival';
import { handleRegionEvent, INITIAL_ENTER_GRACE_MS, refreshRegions } from '@/geofence/engine';
import { placeRegionId } from '@/geofence/select';

import { memoryDb, memoryRepo } from './helpers/memoryDb';

const T0 = new Date(2026, 11, 24, 18, 0).getTime();
const HOUR = 60 * 60 * 1000;
const STORE = { latitude: 37.5, longitude: 127 };
/** 매장에서 북쪽으로 m미터 */
const north = (m: number) => ({ latitude: 37.5 + m / 111_195, longitude: 127 });

/** meters 떨어진 곳에서 등록까지 마친 상태 */
async function setup(meters = 800) {
  const repo = memoryRepo();
  const { brandId } = repo.addBrandWithItems('다이소', [{ name: '건전지' }], T0);
  let now = T0;
  const deps = { repo, now: () => new Date(now) };
  const sync = (fail = false, from = meters) =>
    refreshRegions(north(from), {
      ...deps,
      fetchNearby: async () => ({
        places: [
          {
            id: 'd1',
            brand_norm: '다이소',
            name: '다이소 가상점',
            category: null,
            phone: null,
            road_address: null,
            lat: STORE.latitude,
            lng: STORE.longitude,
          },
        ],
        failed: [],
        cell: '',
      }),
      startGeofencing: async () => {
        if (fail) throw new Error('native');
      },
      stopGeofencing: async () => {},
    });
  await sync();
  const open = (
    at: number,
    m = 10,
    fix: { accuracy?: number | null; timestamp?: number } = {},
    during = () => {},
    wait = 0,
  ) => {
    now = at;
    const near = () => repo.pendingMetrics(at, 30, 60).filter((r) => r.event.startsWith('near_'));
    const total = (e: string) => near().find((r) => r.event === e)?.count ?? 0;
    const was = total('near_alerted');
    const missed = total('near_missed');
    const opened = { at: at - wait, alertsOn: true };
    during();
    now = at;
    countArrival({ ...north(m), accuracy: 20, timestamp: at, ...fix }, opened, deps);
    return total('near_alerted') > was ? 'near_alerted' : total('near_missed') > missed ? 'near_missed' : null;
  };
  const alert = (at: number) => {
    now = at;
    const o = handleRegionEvent(placeRegionId('d1'), true, deps);
    if (o.kind !== 'notify') throw new Error(JSON.stringify(o));
    o.commit();
  };
  return { repo, brandId, sync, open, alert };
}

const LATER = T0 + 20 * 60 * 1000;

it('알림이 먼저 왔으면 near_alerted, 안 왔으면 near_missed', async () => {
  expect((await setup()).open(LATER)).toBe('near_missed');
  const t = await setup();
  t.alert(LATER);
  expect(t.open(LATER + 60_000)).toBe('near_alerted');
});

it('알림을 받고 다 샀어도 성공으로 센다', async () => {
  const t = await setup();
  t.alert(LATER);
  t.repo.checkAllItems(t.brandId, LATER + 1000);
  expect(t.open(LATER + 60_000)).toBe('near_alerted');
});

it('알림이 온 지 오래됐으면 성공으로도 놓침으로도 세지 않는다', async () => {
  const t = await setup();
  t.repo.setSetting('cooldown', 'hour');
  t.alert(LATER);
  const watched = t.repo.getWatched();
  expect(t.open(LATER + RECENT_ALERT_MS + 1)).toBeNull();
  t.repo.setWatched(watched);
  // 재알림 간격이 지난 뒤에도 매장에 머문 것일 수 있다
  expect(t.open(LATER + 2 * HOUR)).toBeNull();
});

it('등록할 때 이미 매장 근처였거나 등록한 지 얼마 안 됐으면 세지 않는다', async () => {
  expect((await setup(50)).open(LATER)).toBeNull();
  expect((await setup(250)).open(LATER)).toBeNull();
  expect((await setup()).open(T0 + INITIAL_ENTER_GRACE_MS - 1)).toBeNull();
});

it('위치가 부정확하거나 오래됐거나 반경 밖이면 세지 않는다', async () => {
  expect((await setup()).open(LATER, 10, { accuracy: 95 })).toBeNull();
  expect((await setup()).open(LATER, 10, { accuracy: null })).toBeNull();
  expect((await setup()).open(LATER, 10, { timestamp: LATER - MAX_FIX_AGE_MS - 1 })).toBeNull();
  expect((await setup()).open(LATER, 150)).toBeNull();
});

it('앱을 연 뒤 위치를 기다리는 동안 온 알림은 놓침이고, 연 시각과 5초 안이면 세지 않는다', async () => {
  const late = await setup();
  expect(late.open(LATER, 10, {}, () => late.alert(LATER - 1000), 10_000)).toBe('near_missed');
  for (const alertAt of [LATER - 14_000, LATER - 6_000]) {
    const t = await setup();
    expect(t.open(LATER, 10, {}, () => t.alert(alertAt), 10_000)).toBeNull();
  }
});

it('늦게 온 권한 응답은 그때 연 기록에만 적힌다', async () => {
  let answer!: (p: string) => void;
  const first = noteOpened(1, new Promise((r) => (answer = r)));
  const second = noteOpened(2, new Promise(() => {}));
  answer('granted');
  await Promise.resolve();
  expect([first.alertsOn, second.alertsOn]).toEqual([true, false]);
  const failed = noteOpened(3, Promise.reject(new Error('x')));
  await Promise.resolve();
  expect(failed.alertsOn).toBe(false);
});

it('감시 목록을 지우지 못하면 남은 예전 목록을 쓰지 않는다', () => {
  const db = memoryDb();
  migrate(db);
  const repo = createRepo(db);
  const run = db.run;
  repo.setWatched({ placeIds: ['d1'], radiusM: 100, at: T0 });
  expect(repo.getWatched()).not.toBeNull();
  db.run = () => {
    throw new Error('busy');
  };
  repo.setWatched(null);
  db.run = run;
  expect(repo.getWatched()).toBeNull();
  repo.setWatched({ placeIds: ['d2'], radiusM: 100, at: T0 });
  expect(repo.takeWatched()?.placeIds).toEqual(['d2']);
  expect(repo.getWatched()).toBeNull();
});

it('앱을 열고 한참 뒤에 얻은 위치는 세지 않는다', async () => {
  const t = await setup();
  expect(t.open(LATER, 10, {}, undefined, MAX_FIX_AGE_MS + 1)).toBeNull();
});

it('빠르게 다시 열어도 한 번만 센다', async () => {
  const t = await setup();
  expect(t.open(LATER)).toBe('near_missed');
  expect(t.open(LATER + 1000)).toBeNull();
});

it('옆 매장 알림에 묶였거나 토스트로 알린 매장은 어느 쪽으로도 세지 않는다', async () => {
  const t = await setup();
  t.repo.setSetting('cooldown', 'hour');
  t.repo.markAnnounced('d1', '다이소', LATER);
  const watched = t.repo.getWatched();
  expect(t.open(LATER + 60_000)).toBeNull();
  t.repo.setWatched(watched);
  expect(t.open(LATER + 2 * HOUR)).toBeNull();
});

it('알림 시간대가 막 시작됐으면 세지 않는다', async () => {
  const t = await setup();
  t.repo.setSetting('windowStartMin', 18 * 60 + 10); // LATER는 18:20
  expect(t.open(LATER)).toBeNull();
});

it('반경을 바꾸고 아직 다시 등록하지 못했으면 세지 않는다', async () => {
  const t = await setup();
  t.repo.setSetting('radiusM', 300);
  expect(t.open(LATER)).toBeNull();
});

it('앱 규칙 때문에 울리지 않은 것은 놓침이 아니다', async () => {
  const paused = await setup();
  paused.repo.setSetting('pausedUntil', LATER + HOUR);
  expect(paused.open(LATER)).toBeNull();
  const muted = await setup();
  muted.repo.mutePlace('d1', '다이소 가상점', T0);
  expect(muted.open(LATER)).toBeNull();
  const done = await setup();
  done.repo.checkAllItems(done.brandId, T0 + 1);
  expect(done.open(LATER)).toBeNull();
});

it('재등록이 실패했거나 데이터를 지웠으면 세지 않는다', async () => {
  const failed = await setup();
  await expect(failed.sync(true)).rejects.toThrow('native');
  expect(failed.repo.getWatched()).toBeNull();
  const wiped = await setup();
  wiped.repo.wipeUserData();
  expect(wiped.repo.getWatched()).toBeNull();
});

it('앱을 연 뒤 매장 안에서 다시 등록하면 같은 방문을 두 번 세지 않는다', async () => {
  const t = await setup();
  expect(t.open(LATER)).toBe('near_missed');
  await t.sync(false, 10);
  expect(t.open(LATER + HOUR)).toBeNull();
});
