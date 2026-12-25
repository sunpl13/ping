import { createRepo } from '@/db/repo';
import { migrate } from '@/db/schema';

import { memoryDb } from './helpers/memoryDb';

it('새로 깔면 마지막 버전까지 올라가고, 다시 불러도 그대로', () => {
  const db = memoryDb();
  migrate(db);
  migrate(db);
  expect(db.first<{ user_version: number }>('PRAGMA user_version')?.user_version).toBe(5);
  const cols = db.all<{ name: string }>('PRAGMA table_info(alert_log)').map((c) => c.name);
  expect(cols).toEqual(expect.arrayContaining(['title', 'summary']));
  const bcols = db.all<{ name: string }>('PRAGMA table_info(brands)').map((c) => c.name);
  expect(bcols).toEqual(
    expect.arrayContaining(['place_id', 'place_lat', 'place_lng', 'place_category', 'place_road_address']),
  );
});

it('v1에 이미 title·summary가 있던 개발 DB도 마지막 버전까지 올라간다', () => {
  const db = memoryDb();
  migrate(db);
  // v1 상태로 되돌린 것처럼: 버전만 1로 (컬럼은 이미 있음)
  db.exec('PRAGMA user_version = 1');
  expect(() => migrate(db)).not.toThrow();
  expect(db.first<{ user_version: number }>('PRAGMA user_version')?.user_version).toBe(5);
});

it('v4 데이터가 있는 DB를 v5로 올려도 기존 데이터가 남고 이벤트 표가 생긴다', () => {
  const db = memoryDb();
  migrate(db);
  // v4 상태로 되돌린다: 이벤트 표를 없애고 버전을 4로
  db.exec('DROP TABLE analytics_events');
  db.exec('PRAGMA user_version = 4');
  const repo = createRepo(db);
  repo.addBrandWithItems('다이소', [{ name: '건전지' }], 1);
  repo.setSetting('onboarded', true);
  repo.recordAlert(
    { placeId: 'p1', placeName: '다이소', brandNorms: ['다이소'], brands: '다이소', itemsSummary: '건전지' },
    2,
  );

  migrate(db);

  expect(db.first<{ user_version: number }>('PRAGMA user_version')?.user_version).toBe(5);
  const after = createRepo(db);
  expect(after.listBrands().map((b) => [b.name, b.items.map((i) => i.name)])).toEqual([['다이소', ['건전지']]]);
  expect(after.getSettings().onboarded).toBe(true);
  expect(after.listAlerts(2)).toHaveLength(1);
  expect(after.eventCounts()).toEqual([]);
  after.logEvent('register_completed', 'app', 3);
  expect(after.eventCounts()).toHaveLength(1);
});
