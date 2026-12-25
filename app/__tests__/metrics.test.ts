import { dayKey } from '@/metrics/events';

import { memoryRepo } from './helpers/memoryDb';

process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://example.invalid';
process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'test-anon';
// env는 모듈 로드 시점에 읽으므로 설정 뒤에 require한다.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const metrics = require('@/metrics') as typeof import('@/metrics');
const { flushMetrics, track, trackStoreVisit, SEND_MAX_COUNT } = metrics;

const T = new Date(2026, 11, 20, 18, 30).getTime();
const DAY = 24 * 60 * 60 * 1000;
const today = dayKey(T);
const alert = { placeId: 'p', placeName: '다이소 가상점', brandNorms: ['다이소'], brands: '다이소', itemsSummary: 'a' };
const pending = (repo: ReturnType<typeof memoryRepo>, now = T) => repo.pendingMetrics(now, 30, 60);

describe('앱 사용 단계 기록(휴대폰 안)', () => {
  it('기기당 한 번인 단계는 여러 번 불러도 1번만 쌓인다', () => {
    const repo = memoryRepo();
    track(repo, 'first_open', T);
    track(repo, 'first_open', T + DAY);
    track(repo, 'first_brand', T);
    expect(pending(repo, T + DAY)).toEqual([
      { day: today, event: 'first_brand', count: 1 },
      { day: today, event: 'first_open', count: 1 },
    ]);
  });

  it('알림이 오면 alert는 매번, first_alert는 처음 한 번', () => {
    const repo = memoryRepo();
    repo.recordAlert(alert, T);
    repo.recordAlert(alert, T + 1000);
    expect(pending(repo)).toEqual([
      { day: today, event: 'alert', count: 2 },
      { day: today, event: 'first_alert', count: 1 },
    ]);
  });

  it('알림의 "샀어요"는 실제로 체크된 품목이 있을 때만 매장 방문으로 센다', () => {
    const repo = memoryRepo();
    const { brandId } = repo.addBrandWithItems('다이소', [{ name: 'a' }], T);
    const norm = repo.getBrand(brandId)!.normName;
    const action = (key: string) => ({ key, brandIds: [brandId], brandNorms: [norm], firedAt: T + 5 });
    repo.checkBoughtItems(action('k1'), T + 10);
    // 이미 다 산 뒤 다른 알림의 "샀어요": 바뀐 품목이 없다
    repo.checkBoughtItems(action('k2'), T + 20);
    expect(pending(repo).filter((r) => r.event.endsWith('visit'))).toEqual([
      { day: today, event: 'first_visit', count: 1 },
      { day: today, event: 'visit', count: 1 },
    ]);
  });

  it('도착 화면 한 번 방문은 품목을 여러 개 체크해도 1번', () => {
    const repo = memoryRepo();
    const v = { tracked: false };
    trackStoreVisit(repo, v, T);
    trackStoreVisit(repo, v, T + 1);
    trackStoreVisit(repo, { tracked: false }, T + 2);
    expect(pending(repo)).toEqual([
      { day: today, event: 'first_visit', count: 1 },
      { day: today, event: 'visit', count: 2 },
    ]);
  });

  it('30일보다 오래된 줄은 버리고, "내 데이터 모두 지우기" 뒤에도 처음 단계를 다시 세지 않는다', () => {
    const repo = memoryRepo();
    track(repo, 'alert', T - 31 * DAY);
    track(repo, 'first_open', T);
    repo.wipeUserData();
    track(repo, 'first_open', T);
    expect(pending(repo)).toEqual([{ day: today, event: 'first_open', count: 1 }]);
  });
});

describe('flushMetrics', () => {
  const ok = { enabled: true, platform: 'ios', appVersion: '1.0.1' };
  const server = (status = 204) => {
    const bodies: unknown[] = [];
    const fetchFn = jest.fn(async (_u: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return new Response(null, { status });
    });
    return { bodies, fetchFn: fetchFn as unknown as typeof fetch, calls: fetchFn };
  };

  it('출시 빌드가 아니면 보내지 않는다', async () => {
    const repo = memoryRepo();
    track(repo, 'first_open', T);
    const s = server();
    await expect(flushMetrics(repo, T, { ...ok, enabled: false, fetchFn: s.fetchFn })).resolves.toBe(false);
    expect(s.calls).not.toHaveBeenCalled();
  });

  it('날짜·단계·횟수와 플랫폼·버전만 보내고, 받은 만큼 지운다', async () => {
    const repo = memoryRepo();
    track(repo, 'first_open', T);
    repo.recordAlert(alert, T);
    const s = server();
    await expect(flushMetrics(repo, T, { ...ok, fetchFn: s.fetchFn })).resolves.toBe(true);
    expect(s.bodies).toEqual([
      {
        platform: 'ios',
        appVersion: '1.0.1',
        counts: [
          { day: today, event: 'alert', count: 1 },
          { day: today, event: 'first_alert', count: 1 },
          { day: today, event: 'first_open', count: 1 },
        ],
      },
    ]);
    expect(pending(repo)).toEqual([]);
  });

  it('서버가 실패하면 남겨 두었다가 다음에 보낸다', async () => {
    const repo = memoryRepo();
    track(repo, 'first_open', T);
    await expect(flushMetrics(repo, T, { ...ok, fetchFn: server(500).fetchFn })).resolves.toBe(false);
    expect(pending(repo)).toHaveLength(1);
  });

  it('한 줄 횟수는 서버 상한까지만 보내고 나머지는 남긴다', async () => {
    const repo = memoryRepo();
    for (let i = 0; i < SEND_MAX_COUNT + 3; i++) track(repo, 'alert', T);
    await flushMetrics(repo, T, { ...ok, fetchFn: server().fetchFn });
    expect(pending(repo)).toEqual([{ day: today, event: 'alert', count: 3 }]);
  });

  it('동시에 불려도 한 번만 보낸다', async () => {
    const repo = memoryRepo();
    track(repo, 'first_open', T);
    const s = server();
    await Promise.all([
      flushMetrics(repo, T, { ...ok, fetchFn: s.fetchFn }),
      flushMetrics(repo, T, { ...ok, fetchFn: s.fetchFn }),
    ]);
    expect(s.calls).toHaveBeenCalledTimes(1);
  });
});
