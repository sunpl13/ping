import { chooseAdUnit } from '@/lib/adUnit';

describe('chooseAdUnit', () => {
  it('uses the real unit only outside dev/trial builds', () => {
    expect(chooseAdUnit('real', 'test', false)).toBe('real');
  });
  it('uses the test unit in dev or trial builds even when a real unit is set', () => {
    expect(chooseAdUnit('real', 'test', true)).toBe('test');
  });
  it('falls back to the test unit when no real unit is set', () => {
    expect(chooseAdUnit(undefined, 'test', false)).toBe('test');
    expect(chooseAdUnit('', 'test', false)).toBe('test');
  });
});
