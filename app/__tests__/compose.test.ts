import { eulReul, eulReulOnly, iGa } from '@/lib/josa';
import { bundleNearby, composeNotification, composeToast } from '@/notify/compose';

describe('josa', () => {
  it.each([
    ['다이소 가상역점', '다이소 가상역점이'],
    ['다이소', '다이소가'],
    ['다이소·올리브영', '다이소·올리브영이'],
    ['GS25', 'GS25가'],
  ])('%s', (w, out) => expect(iGa(w)).toBe(out));
});

it('을/를', () => {
  expect(eulReul('다이소')).toBe('다이소를');
  expect(eulReul('올리브영')).toBe('올리브영을');
  expect(eulReulOnly('이마트')).toBe('를');
});

describe('composeNotification (spec.md §6 문구)', () => {
  const daiso = {
    brandNorm: '다이소',
    brandName: '다이소',
    placeId: 'p1',
    placeName: '다이소 가상역점',
    remainingItems: ['건전지 AA', '수세미'],
  };
  const olive = {
    brandNorm: '올리브영',
    brandName: '올리브영',
    placeId: 'p2',
    placeName: '올리브영 가상점',
    remainingItems: ['선크림'],
  };
  it('한 브랜드', () => {
    expect(composeNotification([daiso], 100)).toEqual({
      title: '🔔 다이소 가상역점이 100m 안에 있어요',
      body: '사려던 건전지 AA 외 1개, 지금 들러볼까요?',
      headline: '다이소 가상역점이 100m 안에 있어요',
      summary: '사려던 건전지 AA 외 1개',
    });
    expect(composeNotification([{ ...daiso, remainingItems: ['수세미'] }], 300).body).toBe(
      '사려던 수세미, 지금 들러볼까요?',
    );
  });
  it('여러 브랜드 묶음', () => {
    expect(composeNotification([daiso, olive], 100)).toMatchObject({
      title: '🔔 근처에 다이소·올리브영이 있어요',
      body: '사려던 것 3개, 지금 들러볼까요?',
    });
  });
  it('앱 안 토스트', () => {
    expect(composeToast([daiso])).toBe('다이소 가상역점이 근처에 있어요');
  });
});

describe('bundleNearby', () => {
  const p = (id: string, brandNorm: string, dLat: number) => ({ id, brandNorm, lat: 37.5 + dLat, lng: 127 });
  it('반경 안의 다른 브랜드는 가장 가까운 지점 하나씩 묶는다', () => {
    const entered = p('a', '다이소', 0);
    const out = bundleNearby(
      entered,
      [p('b', '올리브영', 0.0005), p('c', '올리브영', 0.0003), p('d', '이마트', 0.01), p('e', '다이소', 0.0001)],
      100,
    );
    expect(out.map((x) => x.id)).toEqual(['a', 'c']);
  });
});
