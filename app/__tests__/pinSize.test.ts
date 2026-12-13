import { PIN_HEIGHT, pinWidth } from '@/features/map/pinSize';

describe('pinWidth', () => {
  it('grows with label and count length', () => {
    expect(pinWidth('다이소', 3)).toBeLessThan(pinWidth('다이소 강서점', 3));
    expect(pinWidth('다이소', 3)).toBeLessThan(pinWidth('다이소', 12));
  });

  it('stays a pin, not a full-width bar', () => {
    const w = pinWidth('다이소', 3);
    expect(w).toBeGreaterThan(60);
    expect(w).toBeLessThan(120);
    expect(PIN_HEIGHT).toBe(30);
  });
});
