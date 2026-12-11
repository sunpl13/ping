// expo-sqlite(앱)와 node:sqlite(테스트)를 같은 모양으로 쓰기 위한 얇은 인터페이스
export type Param = string | number | null;

export interface Db {
  exec(sql: string): void;
  run(sql: string, ...params: Param[]): { changes: number; lastInsertRowId: number };
  all<T>(sql: string, ...params: Param[]): T[];
  first<T>(sql: string, ...params: Param[]): T | null;
  tx(fn: () => void): void;
}
