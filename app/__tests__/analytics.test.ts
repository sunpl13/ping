import { createAnalytics, localSink } from '@/analytics/core';
import { createRepo, EVENT_KEEP_MS } from '@/db/repo';
import { migrate } from '@/db/schema';
import { registerSource } from '@/quickAction/route';

import { memoryDb } from './helpers/memoryDb';

const T = 1_765_000_000_000;

function setup() {
  const db = memoryDb();
  migrate(db);
  const repo = createRepo(db);
  const analytics = createAnalytics([localSink(() => repo)]);
  return { db, repo, analytics };
}

describe('분석 이벤트', () => {
  it('등록 완료에 출처(source)를 남긴다', () => {
    const { repo, analytics } = setup();
    analytics.track({ name: 'register_completed', source: registerSource('quick_action') }, T);
    analytics.track({ name: 'register_completed', source: registerSource(undefined) }, T + 1);
    analytics.track({ name: 'register_completed', source: 'app' }, T + 2);
    analytics.track({ name: 'notification_received' }, T + 3);
    analytics.track({ name: 'arrival_opened', source: 'notification' }, T + 4);
    expect(repo.eventCounts()).toEqual([
      { name: 'arrival_opened', source: 'notification', count: 1 },
      { name: 'notification_received', source: null, count: 1 },
      { name: 'register_completed', source: 'app', count: 2 },
      { name: 'register_completed', source: 'quick_action', count: 1 },
    ]);
  });

  it('이벤트 표에는 이름·출처·시각만 있다(품목·위치·기기 식별자 칸이 없다)', () => {
    const { db, analytics } = setup();
    // 호출하는 쪽이 필드를 더 얹어 보내도 저장하지 않는다
    analytics.track({ name: 'register_completed', source: 'app', brand: '다이소', lat: 37.5 } as never, T);
    const cols = db.all<{ name: string }>('PRAGMA table_info(analytics_events)').map((c) => c.name);
    expect(cols).toEqual(['id', 'name', 'source', 'at']);
    expect(db.all('SELECT name, source, at FROM analytics_events')).toEqual([
      { name: 'register_completed', source: 'app', at: T },
    ]);
  });

  it('"내 데이터 모두 지우기"를 하면 이벤트도 지워진다', () => {
    const { repo, analytics } = setup();
    repo.addBrandWithItems('다이소', [{ name: '건전지' }], T);
    analytics.track({ name: 'register_completed', source: 'quick_action' }, T);
    analytics.track({ name: 'notification_received' }, T);
    repo.wipeUserData();
    expect(repo.eventCounts()).toEqual([]);
  });

  it('보관 기간이 지난 이벤트만 지운다', () => {
    const { repo, analytics } = setup();
    analytics.track({ name: 'notification_received' }, T);
    analytics.track({ name: 'arrival_opened', source: 'app' }, T + EVENT_KEEP_MS);
    repo.purgeOldEvents(T + EVENT_KEEP_MS + 1);
    expect(repo.eventCounts()).toEqual([{ name: 'arrival_opened', source: 'app', count: 1 }]);
  });

  it('sink 하나가 실패해도 나머지에는 남고 앱은 멈추지 않는다', () => {
    const { repo } = setup();
    const broken = {
      track: () => {
        throw new Error('down');
      },
    };
    const analytics = createAnalytics([broken, localSink(() => repo)]);
    expect(() => analytics.track({ name: 'notification_received' }, T)).not.toThrow();
    const extra = jest.fn();
    analytics.addSink({ track: extra });
    analytics.track({ name: 'arrival_opened', source: 'app' }, T);
    expect(extra).toHaveBeenCalledWith({ name: 'arrival_opened', source: 'app' }, T);
    expect(repo.eventCounts()).toHaveLength(2);
  });
});
