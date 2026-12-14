import { cellOf, distanceM, formatDistance } from '@/lib/geo';

describe('formatDistance', () => {
  it.each([
    [48, '48m'],
    [999.4, '999m'],
    [1000, '1.0km'],
    [1349, '1.3km'],
    [1350, '1.3km'],
    [12345, '12.3km'],
  ])('%p → %p', (m, s) => expect(formatDistance(m)).toBe(s));
});

describe('distanceM', () => {
  it('위도 0.001도 ≈ 111m', () => {
    const d = distanceM({ latitude: 37.5, longitude: 127 }, { latitude: 37.501, longitude: 127 });
    expect(d).toBeGreaterThan(110);
    expect(d).toBeLessThan(112);
  });
  it('같은 점은 0', () => {
    expect(distanceM({ latitude: 37.5, longitude: 127 }, { latitude: 37.5, longitude: 127 })).toBe(0);
  });
});

describe('cellOf', () => {
  it('6자리 geohash', () => {
    expect(cellOf({ latitude: 37.5665, longitude: 126.978 })).toMatch(/^[0-9b-hjkmnp-z]{6}$/);
  });
});
