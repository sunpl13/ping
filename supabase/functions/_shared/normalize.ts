// 브랜드 이름 정규화. 앱의 app/src/lib/brand.ts 와 같은 규칙이어야 한다(테스트로 대조).
export function normalizeBrand(raw: string): string {
  return raw.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
}
