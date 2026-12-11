import { normalizeBrand } from '@/lib/brand';

it('공백 제거·소문자·전각→반각', () => {
  expect(normalizeBrand(' 다 이 소 ')).toBe('다이소');
  expect(normalizeBrand('ＧＳ２５')).toBe('gs25');
  expect(normalizeBrand('Olive Young')).toBe('oliveyoung');
});
