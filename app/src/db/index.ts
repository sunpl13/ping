import { openDatabaseSync } from 'expo-sqlite';

import { migrate } from './schema';
import { createRepo, type Repo } from './repo';
import type { Db } from './types';

let repo: Repo | null = null;

function expoDb(): Db {
  const db = openDatabaseSync('ping.db');
  return {
    exec: (sql) => db.execSync(sql),
    run: (sql, ...params) => {
      const r = db.runSync(sql, params);
      return { changes: r.changes, lastInsertRowId: r.lastInsertRowId };
    },
    all: (sql, ...params) => db.getAllSync(sql, params),
    first: (sql, ...params) => db.getFirstSync(sql, params),
    tx: (fn) => db.withTransactionSync(fn),
  };
}

// 화면과 백그라운드 작업이 같은 저장소를 쓴다. 지오펜스 작업은 앱이 꺼진 상태에서도 돌기 때문에
// 메모리 상태(zustand)가 아니라 항상 여기서 읽는다.
export function getRepo(): Repo {
  if (!repo) {
    const db = expoDb();
    migrate(db);
    repo = createRepo(db);
  }
  return repo;
}
