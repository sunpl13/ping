const pad = (n: number) => String(n).padStart(2, '0');

/** 알림 내역 시각: 오늘은 18:20, 어제는 "어제 12:05", 그 전은 12.08 */
export function formatAlertTime(at: number, now: number): string {
  const d = new Date(at);
  const n = new Date(now);
  const startOfToday = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (at >= startOfToday) return hm;
  if (at >= startOfToday - 24 * 60 * 60 * 1000) return `어제 ${hm}`;
  return `${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
}
