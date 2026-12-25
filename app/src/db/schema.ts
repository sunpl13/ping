import type { Db } from './types';

// PRAGMA user_version 으로 순서대로 올린다. 이미 배포한 단계는 고치지 말고 새 단계를 붙인다.
const MIGRATIONS: (string | ((db: Db) => void))[] = [
  `
  CREATE TABLE brands (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    norm_name TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL,
    all_done_at INTEGER
  );
  CREATE TABLE items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    brand_id INTEGER NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    photo_uri TEXT,
    checked_at INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX items_brand_idx ON items(brand_id);
  CREATE TABLE recent_brands (
    name TEXT PRIMARY KEY,
    used_at INTEGER NOT NULL
  );
  CREATE TABLE places_cache (
    id TEXT NOT NULL,
    brand_norm TEXT NOT NULL,
    name TEXT NOT NULL,
    category TEXT,
    phone TEXT,
    road_address TEXT,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    fetched_at INTEGER NOT NULL,
    PRIMARY KEY (id, brand_norm)
  );
  CREATE INDEX places_cache_brand_idx ON places_cache(brand_norm);
  CREATE TABLE muted_places (
    place_id TEXT PRIMARY KEY,
    place_name TEXT NOT NULL,
    muted_at INTEGER NOT NULL
  );
  CREATE TABLE alert_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    place_id TEXT NOT NULL,
    place_name TEXT NOT NULL,
    brands TEXT NOT NULL,
    items_summary TEXT NOT NULL,
    fired_at INTEGER NOT NULL
  );
  CREATE TABLE last_alert (
    brand_norm TEXT PRIMARY KEY,
    fired_at INTEGER NOT NULL
  );
  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE sent_brand_requests (
    norm_name TEXT PRIMARY KEY,
    sent_at INTEGER NOT NULL
  );
  `,
  // 2: 알림 내역에 제목·요약 저장
  (db) => {
    // 단계 4 개발 빌드는 v1에 이미 이 컬럼이 있었다. 있으면 건너뛴다.
    const cols = new Set(db.all<{ name: string }>('PRAGMA table_info(alert_log)').map((c) => c.name));
    if (!cols.has('title')) db.exec("ALTER TABLE alert_log ADD COLUMN title TEXT NOT NULL DEFAULT ''");
    if (!cols.has('summary')) db.exec("ALTER TABLE alert_log ADD COLUMN summary TEXT NOT NULL DEFAULT ''");
  },
  // 3: 특정 장소 브랜드(설계 2026-12-17 7절)
  (db) => {
    // 2단계처럼 이미 열이 있으면 건너뛴다(버전만 되돌린 DB 대비).
    const cols = new Set(db.all<{ name: string }>('PRAGMA table_info(brands)').map((c) => c.name));
    for (const [col, type] of [
      ['place_id', 'TEXT'],
      ['place_lat', 'REAL'],
      ['place_lng', 'REAL'],
      ['place_category', 'TEXT'],
      ['place_road_address', 'TEXT'],
    ]) {
      if (!cols.has(col)) db.exec(`ALTER TABLE brands ADD COLUMN ${col} ${type}`);
    }
  },
  // 4: 재알림 간격을 지점 단위로 검사
  `
  CREATE TABLE IF NOT EXISTS last_place_alert (
    place_id TEXT PRIMARY KEY,
    fired_at INTEGER NOT NULL
  );
  `,
  // 5: 앱 사용 단계 익명 집계(src/metrics). 보내기 전 날짜·단계별 횟수와, 한 번만 보내는 단계의 기록
  `
  CREATE TABLE IF NOT EXISTS metric_queue (
    day TEXT NOT NULL,
    event TEXT NOT NULL,
    count INTEGER NOT NULL,
    PRIMARY KEY (day, event)
  );
  CREATE TABLE IF NOT EXISTS metric_once (
    event TEXT PRIMARY KEY,
    at INTEGER NOT NULL
  );
  `,
];

export function migrate(db: Db): void {
  db.exec('PRAGMA foreign_keys = ON;');
  const row = db.first<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    const step = MIGRATIONS[version];
    const next = version + 1;
    db.tx(() => {
      if (typeof step === 'string') db.exec(step);
      else step(db);
      db.exec(`PRAGMA user_version = ${next}`);
    });
    version = next;
  }
}
