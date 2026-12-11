// 테스트용: Node 내장 node:sqlite로 앱의 Db 인터페이스를 흉내 낸다.
import { migrate } from '@/db/schema';
import { createRepo } from '@/db/repo';
import type { Db, Param } from '@/db/types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (path: string) => {
    exec(sql: string): void;
    prepare(sql: string): {
      run(...p: Param[]): { changes: number | bigint; lastInsertRowid: number | bigint };
      all(...p: Param[]): unknown[];
      get(...p: Param[]): unknown;
    };
  };
};

export function memoryDb(): Db {
  const db = new DatabaseSync(':memory:');
  let depth = 0;
  const plain = <T>(row: unknown) => (row == null ? null : ({ ...(row as object) } as T));
  return {
    exec: (sql) => db.exec(sql),
    run: (sql, ...params) => {
      const r = db.prepare(sql).run(...params);
      return { changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) };
    },
    all: <T>(sql: string, ...params: Param[]) =>
      db
        .prepare(sql)
        .all(...params)
        .map((r) => plain<T>(r) as T),
    first: <T>(sql: string, ...params: Param[]) => plain<T>(db.prepare(sql).get(...params)),
    tx: (fn) => {
      if (depth > 0) return fn();
      depth++;
      db.exec('BEGIN');
      try {
        fn();
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      } finally {
        depth--;
      }
    },
  };
}

export function memoryRepo() {
  const db = memoryDb();
  migrate(db);
  return createRepo(db);
}
