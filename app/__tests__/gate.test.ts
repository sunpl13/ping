import { BRAND_GAP_MS, cooldownPassed, inWindow, shouldNotify } from '@/geofence/gate';
import { pauseUntilTomorrow } from '@/lib/settings';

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
    settings: { cooldown: 'day' as const, windowStartMin: 480, windowEndMin: 1320, pausedUntil: 0 },
    lastAlerts: new Map<string, number>(),
    lastPlaceAlerts: new Map<string, number>(),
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
  it('같은 지점이 오늘 이미 울림', () =>
    expect(
      shouldNotify('p1', '다이소', {
        ...base,
        lastAlerts: new Map([['다이소', at(9).getTime()]]),
        lastPlaceAlerts: new Map([['p1', at(9).getTime()]]),
      }),
    ).toEqual({ ok: false, reason: 'cooldown' }));
  it('같은 브랜드 다른 지점: 30분 안에는 막고, 30분이 지나면 같은 날이어도 울린다', () => {
    const last = at(11, 30).getTime();
    const g = { ...base, lastAlerts: new Map([['다이소', last]]), lastPlaceAlerts: new Map([['p1', last]]) };
    expect(shouldNotify('p2', '다이소', { ...g, now: new Date(last + BRAND_GAP_MS - 1) })).toEqual({
      ok: false,
      reason: 'cooldown',
    });
    expect(shouldNotify('p2', '다이소', { ...g, now: new Date(last + BRAND_GAP_MS) })).toEqual({ ok: true });
    expect(shouldNotify('p1', '다이소', { ...g, now: new Date(last + BRAND_GAP_MS) })).toEqual({
      ok: false,
      reason: 'cooldown',
    });
  });
  it('오늘은 알림 끄기: 다음 날 0시 전까지는 울리지 않고, 0시부터 다시 울린다', () => {
    const settings = { ...base.settings, pausedUntil: pauseUntilTomorrow(at(9)) };
    expect(shouldNotify('p1', '다이소', { ...base, settings })).toEqual({ ok: false, reason: 'paused' });
    expect(shouldNotify('p1', '다이소', { ...base, settings, now: at(23, 59) })).toEqual({
      ok: false,
      reason: 'paused',
    });
    // 0시는 시간대(8시~22시) 밖이라 시간대를 하루 종일로 두고 경계만 본다
    const allDay = { ...settings, windowStartMin: 0, windowEndMin: 1440 };
    expect(
      shouldNotify('p1', '다이소', { ...base, settings: allDay, now: new Date(2026, 11, 11, 23, 59, 59, 999) }),
    ).toEqual({
      ok: false,
      reason: 'paused',
    });
    expect(shouldNotify('p1', '다이소', { ...base, settings: allDay, now: at(0, 0, 12) })).toEqual({ ok: true });
    expect(shouldNotify('p1', '다이소', { ...base, settings, now: at(12, 0, 12) })).toEqual({ ok: true });
  });
});

describe('pauseUntilTomorrow', () => {
  it('기기 시간대 기준 다음 날 0시', () => {
    expect(pauseUntilTomorrow(at(0, 0))).toBe(at(0, 0, 12).getTime());
    expect(pauseUntilTomorrow(at(23, 59))).toBe(at(0, 0, 12).getTime());
  });
  it('달·해가 바뀌는 날', () => {
    expect(pauseUntilTomorrow(new Date(2026, 11, 31, 15))).toBe(new Date(2027, 0, 1).getTime());
    expect(pauseUntilTomorrow(new Date(2026, 1, 28, 15))).toBe(new Date(2026, 2, 1).getTime());
  });
});
