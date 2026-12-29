import { createAnalytics, localSink } from '@/analytics/core';
import type { NotifyPayload } from '@/geofence/engine';
import { deliverArrival } from '@/geofence/deliver';

import { memoryRepo } from './helpers/memoryDb';

const T = 1_765_000_000_000;

function setup() {
  const repo = memoryRepo();
  const analytics = createAnalytics([localSink(() => repo)]);
  const o = {
    payload: {} as NotifyPayload,
    commit: () =>
      repo.recordAlert(
        { placeId: 'p1', placeName: '다이소 강남점', brandNorms: ['다이소'], brands: '다이소', itemsSummary: '건전지' },
        T,
      ),
  };
  return { repo, analytics, o };
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

describe('도착 알림 기록(deliverArrival)', () => {
  it('알림을 띄우면 알림 내역과 notification_received를 남긴다', async () => {
    const { repo, analytics, o } = setup();
    const result = await deliverArrival(o, {
      repo,
      notificationPermission: async () => 'granted',
      present: async () => {},
      track: (e) => analytics.track(e, T),
    });
    expect(result).toBe('requested');
    expect(repo.listAlerts(T)).toHaveLength(1);
    expect(repo.eventCounts()).toEqual([{ name: 'notification_received', source: null, count: 1 }]);
  });

  it('알림 예약을 기다리는 사이 데이터를 모두 지우면, 끝난 뒤에도 다시 쓰지 않는다', async () => {
    const { repo, analytics, o } = setup();
    const presenting = deferred();
    const run = deliverArrival(o, {
      repo,
      notificationPermission: async () => 'granted',
      present: () => presenting.promise,
      track: (e) => analytics.track(e, T),
    });
    await Promise.resolve();
    repo.wipeUserData();
    presenting.resolve();
    expect(await run).toBe('wiped');
    expect(repo.listAlerts(T)).toEqual([]);
    expect(repo.lastAlerts().size).toBe(0);
    expect(repo.eventCounts()).toEqual([]);
  });

  it('권한 조회를 기다리는 사이 지우면 띄우지도 쓰지도 않는다', async () => {
    const { repo, analytics, o } = setup();
    const asking = deferred();
    const present = jest.fn(async () => {});
    const run = deliverArrival(o, {
      repo,
      notificationPermission: () => asking.promise.then(() => 'granted' as const),
      present,
      track: (e) => analytics.track(e, T),
    });
    repo.wipeUserData();
    asking.resolve();
    expect(await run).toBe('wiped');
    expect(present).not.toHaveBeenCalled();
    expect(repo.listAlerts(T)).toEqual([]);
    expect(repo.eventCounts()).toEqual([]);
  });

  it('권한이 없거나 알림을 띄우지 못하면 기록하지 않는다', async () => {
    const { repo, analytics, o } = setup();
    const track = (e: Parameters<typeof analytics.track>[0]) => analytics.track(e, T);
    expect(
      await deliverArrival(o, { repo, notificationPermission: async () => 'denied', present: async () => {}, track }),
    ).toBe('no_permission');
    expect(
      await deliverArrival(o, {
        repo,
        notificationPermission: async () => 'granted',
        present: async () => {
          throw new Error('fail');
        },
        track,
      }),
    ).toBe('present_failed');
    expect(repo.listAlerts(T)).toEqual([]);
    expect(repo.eventCounts()).toEqual([]);
  });

  it('지우기 세대는 지울 때마다 올라가고, 지우기로 사라지지 않는다', () => {
    const { repo } = setup();
    expect(repo.wipeGeneration()).toBe(0);
    repo.wipeUserData();
    repo.wipeUserData();
    expect(repo.wipeGeneration()).toBe(2);
  });
});
