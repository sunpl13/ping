import { suggestBrands } from '@/lib/brandSuggest';

describe('suggestBrands', () => {
  it('최근 입력을 먼저, 추천 칩을 다음으로, 최대 3개', () => {
    expect(suggestBrands('다', ['다이소몰', '가상다방', '다이소', '가상다리'])).toEqual([
      '다이소몰',
      '가상다방',
      '다이소',
    ]);
  });
  it('입력과 같은 이름·중복은 뺀다, 빈 입력은 없음', () => {
    expect(suggestBrands('다이소', ['다이소'])).toEqual([]);
    expect(suggestBrands(' ', ['다이소'])).toEqual([]);
    expect(suggestBrands('올리', [])).toEqual(['올리브영']);
  });
});
