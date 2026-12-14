// 브랜드 이름 정규화. 서버의 supabase/functions/_shared/normalize.ts 와 같은 규칙(테스트로 대조).
export function normalizeBrand(raw: string): string {
  return raw.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
}
