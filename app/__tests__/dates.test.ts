import { formatAlertTime } from '@/lib/dates';

it('오늘·어제·그 전', () => {
  const now = new Date(2026, 11, 11, 20, 0).getTime();
  expect(formatAlertTime(new Date(2026, 11, 11, 18, 20).getTime(), now)).toBe('18:20');
  expect(formatAlertTime(new Date(2026, 11, 11, 0, 0).getTime(), now)).toBe('00:00');
  expect(formatAlertTime(new Date(2026, 11, 10, 12, 5).getTime(), now)).toBe('어제 12:05');
  expect(formatAlertTime(new Date(2026, 11, 8, 9, 0).getTime(), now)).toBe('12.08');
});
