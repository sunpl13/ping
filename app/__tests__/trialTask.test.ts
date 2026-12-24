// 지오펜스 작업(native.ts)이 실측 기록을 남기는 방식: 출시 빌드 무영향, 기록 실패 격리, 삭제 뒤 재기록 방지.
import { memoryRepo } from './helpers/memoryDb';

type Task = (b: { data: unknown; error: null }) => Promise<void>;
const at = new Date(2026, 11, 24, 12, 0).getTime();
const place = { id: 'd1', brandNorm: '다이소', name: '다이소 가상점', category: null, phone: null, roadAddress: null };

function setup(trial: boolean) {
  const repo = memoryRepo();
  repo.addBrandWithItems('다이소', [{ name: '건전지' }], at - 1000);
  repo.replacePlaces(['다이소'], [{ ...place, lat: 37.5, lng: 127 }], at);
  const files = new Map<string, string>();
  const present = jest.fn(async () => {});
  const lastKnown = jest.fn(async (): Promise<unknown> => ({
    coords: { latitude: 37.5005, longitude: 127, accuracy: 10 },
    timestamp: at,
  }));
  const start = jest.fn(async () => {});
  let task!: Task;
  let sync!: typeof import('@/geofence/native').syncGeofences;
  let log!: typeof import('@/geofence/trialLog');
  jest.isolateModules(() => {
    jest.doMock('@/lib/flags', () => ({ SHOW_TRIAL_TOOLS: trial }));
    jest.doMock('@/db', () => ({ getRepo: () => repo }));
    jest.doMock('@/places/api', () => ({
      fetchNearby: async () => {
        throw new Error('offline');
      },
    }));
    jest.doMock('@/notify', () => ({ notificationPermission: async () => 'granted', presentArrival: present }));
    jest.doMock('expo-location', () => ({
      LocationGeofencingEventType: { Enter: 1, Exit: 2 },
      getCurrentPositionAsync: lastKnown,
      getForegroundPermissionsAsync: async () => ({ granted: true }),
      getBackgroundPermissionsAsync: async () => ({ granted: true }),
      hasStartedGeofencingAsync: async () => false,
      startGeofencingAsync: start,
      getLastKnownPositionAsync: lastKnown,
    }));
    jest.doMock('expo-task-manager', () => ({
      isTaskDefined: () => false,
      defineTask: (_n: string, fn: Task) => (task = fn),
    }));
    jest.doMock('expo-file-system', () => ({
      Paths: { document: 'doc', cache: 'cache' },
      File: class {
        uri: string;
        constructor(...p: string[]) {
          this.uri = p.join('/');
        }
        get exists() {
          return files.has(this.uri);
        }
        writeSync(s: string) {
          files.set(this.uri, (files.get(this.uri) ?? '') + s);
        }
        textSync() {
          return files.get(this.uri) ?? '';
        }
        delete() {
          files.delete(this.uri);
        }
      },
    }));
    /* eslint-disable @typescript-eslint/no-require-imports */
    log = require('@/geofence/trialLog');
    sync = require('@/geofence/native').syncGeofences;
    /* eslint-enable @typescript-eslint/no-require-imports */
  });
  const enter = () => task({ data: { eventType: 1, region: { identifier: 'place:d1' } }, error: null });
  const refresh = () => task({ data: { eventType: 2, region: { identifier: 'refresh' } }, error: null });
  return {
    refresh,
    repo,
    files,
    present,
    lastKnown,
    start,
    sync,
    enter,
    log,
    entries: () => log.parseLog(log.readTrialLog()),
  };
}

beforeEach(() => jest.useFakeTimers({ now: at, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] }));
afterEach(() => jest.useRealTimers());

it('시험판: 이벤트, 결과, 거리를 같은 id로 남긴다', async () => {
  const t = setup(true);
  await t.enter();
  const [event, result, distance] = t.entries();
  expect(event).toMatchObject({ t: 'event', region: 'place:d1', enter: true });
  expect(result).toMatchObject({ t: 'result', outcome: 'requested', place: '다이소 가상점' });
  expect(distance).toMatchObject({ t: 'distance', distanceM: 56, fixDelayMs: 0 });
  expect(new Set([event, result, distance].map((e) => 'id' in e && e.id)).size).toBe(1);
});

it('출시 빌드: 알림은 그대로 띄우고 파일 쓰기와 위치 조회는 하지 않는다', async () => {
  const t = setup(false);
  await t.enter();
  expect(t.present).toHaveBeenCalledTimes(1);
  expect(t.files.size).toBe(0);
  expect(t.lastKnown).not.toHaveBeenCalled();
});

it('알림 요청이 실패하면 실패로 남긴다', async () => {
  const t = setup(true);
  t.present.mockRejectedValueOnce(new Error('x'));
  await t.enter();
  expect(t.entries()[1]).toMatchObject({ outcome: 'present_failed' });
});

it('기록용 조회가 실패해도 작업은 끝까지 돈다', async () => {
  const t = setup(true);
  const getPlace = t.repo.getPlace.bind(t.repo);
  let n = 0;
  t.repo.getPlace = (id) => {
    if (++n > 1) throw new Error('db'); // 첫 호출은 알림 판단, 그 뒤는 기록용
    return getPlace(id);
  };
  await expect(t.enter()).resolves.toBeUndefined();
  expect(t.present).toHaveBeenCalledTimes(1);
});

it('거리를 읽는 동안 기록을 지우면 이전 매장 이름을 다시 쓰지 않는다', async () => {
  const t = setup(true);
  t.lastKnown.mockImplementationOnce(async () => {
    t.log.clearTrialLog();
    return { coords: { latitude: 37.5, longitude: 127, accuracy: 10 }, timestamp: at };
  });
  await t.enter();
  expect(t.entries()).toEqual([]);
});

it('알림을 요청하는 동안 기록을 지우면 결과도 거리도 다시 쓰지 않는다', async () => {
  const t = setup(true);
  t.present.mockImplementationOnce(async () => t.log.clearTrialLog());
  await t.enter();
  expect(t.entries()).toEqual([]);
  expect(t.lastKnown).not.toHaveBeenCalled();
});

it('지역을 등록하는 동안 기록을 지우면 매장 목록을 다시 쓰지 않는다', async () => {
  const t = setup(true);
  const me = { latitude: 37.51, longitude: 127 };
  await t.sync(me);
  expect(t.entries()).toMatchObject([{ t: 'sync', status: 'ok', places: [{ id: 'd1', name: '다이소 가상점' }] }]);
  t.start.mockImplementationOnce(async () => t.log.clearTrialLog());
  await expect(t.sync(me)).resolves.toMatchObject({ status: 'ok' });
  expect(t.entries()).toEqual([]);
});

it('데이터를 모두 지운 뒤 처리된 재조회는 매장 이름을 남기지 않는다', async () => {
  const t = setup(true);
  // 매장 알림을 처리하는 동안 재조회 이벤트가 줄을 서고, 그 사이 모두 지운다
  let release!: () => void;
  t.present.mockImplementationOnce(() => new Promise<void>((r) => (release = r)));
  const entering = t.enter();
  while (!release) await Promise.resolve();
  const refreshing = t.refresh();
  t.repo.wipeUserData();
  t.log.clearTrialLog();
  release();
  await Promise.all([entering, refreshing]);
  expect(t.entries()).toMatchObject([{ t: 'sync', status: 'no_brands', places: [] }]);
  expect([...t.files.values()].join()).not.toContain('다이소');
});
