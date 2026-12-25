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
