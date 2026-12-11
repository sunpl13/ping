import { cooldownPassed, inWindow, shouldNotify } from '@/geofence/gate';

const at = (h: number, m = 0, d = 11) => new Date(2026, 11, d, h, m);

describe('inWindow', () => {
  it('오전 8시~오후 10시: 끝 시각은 포함하지 않는다', () => {
    expect(inWindow(at(7, 59), 480, 1320)).toBe(false);
    expect(inWindow(at(8, 0), 480, 1320)).toBe(true);
    expect(inWindow(at(21, 59), 480, 1320)).toBe(true);
    expect(inWindow(at(22, 0), 480, 1320)).toBe(false);
  });
  it('자정을 넘는 시간대(22시~2시)', () => {
    expect(inWindow(at(23, 30), 1320, 120)).toBe(true);
    expect(inWindow(at(1, 59), 1320, 120)).toBe(true);
    expect(inWindow(at(2, 0), 1320, 120)).toBe(false);
    expect(inWindow(at(12, 0), 1320, 120)).toBe(false);
  });
  it('끝이 24:00이면 23:59까지 울린다', () => {
    expect(inWindow(at(23, 59), 480, 1440)).toBe(true);
    expect(inWindow(at(7, 59), 480, 1440)).toBe(false);
    expect(inWindow(at(3, 0), 0, 1440)).toBe(true);
  });
  it('시작=끝이면 하루 종일', () => {
    expect(inWindow(at(3, 0), 600, 600)).toBe(true);
  });
});

describe('cooldownPassed', () => {
  it('하루: 같은 날에는 다시 안 울리고 다음 날 0시부터 울린다', () => {
    const last = at(9).getTime();
    expect(cooldownPassed(at(23, 59), last, 'day')).toBe(false);
    expect(cooldownPassed(at(0, 0, 12), last, 'day')).toBe(true);
  });
  it('1시간', () => {
    const last = at(9).getTime();
    expect(cooldownPassed(at(9, 59), last, 'hour')).toBe(false);
    expect(cooldownPassed(at(10, 0), last, 'hour')).toBe(true);
  });
  it('처음이면 통과', () => {
    expect(cooldownPassed(at(9), undefined, 'day')).toBe(true);
  });
});

describe('shouldNotify', () => {
  const base = {
    now: at(12),
    settings: { cooldown: 'day' as const, windowStartMin: 480, windowEndMin: 1320 },
    lastAlerts: new Map<string, number>(),
    mutedPlaceIds: new Set<string>(),
    activeBrandNorms: new Set(['다이소']),
  };
  it('통과', () => expect(shouldNotify('p1', '다이소', base)).toEqual({ ok: true }));
  it('시간대 밖', () =>
    expect(shouldNotify('p1', '다이소', { ...base, now: at(23) })).toEqual({ ok: false, reason: 'window' }));
  it('그만 알린 지점', () =>
    expect(shouldNotify('p1', '다이소', { ...base, mutedPlaceIds: new Set(['p1']) })).toEqual({
      ok: false,
      reason: 'muted',
    }));
  it('다른 지점은 여전히 통과', () =>
    expect(shouldNotify('p2', '다이소', { ...base, mutedPlaceIds: new Set(['p1']) })).toEqual({ ok: true }));
  it('다 산 브랜드', () => expect(shouldNotify('p1', '올리브영', base)).toEqual({ ok: false, reason: 'done' }));
  it('오늘 이미 울림', () =>
    expect(shouldNotify('p1', '다이소', { ...base, lastAlerts: new Map([['다이소', at(9).getTime()]]) })).toEqual({
      ok: false,
      reason: 'cooldown',
    }));
});
