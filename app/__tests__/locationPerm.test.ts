import { locationAccess, locationStripText } from '@/lib/locationPerm';

describe('locationAccess', () => {
  it('앞쪽(foreground)을 거부하면 denied', () => {
    expect(locationAccess('denied', 'denied')).toBe('denied');
    expect(locationAccess('denied', 'unknown')).toBe('denied');
  });
  it('"앱 사용 중"만 있으면 whileInUse(온보딩 안내 화면·홈 띠)', () => {
    expect(locationAccess('granted', 'denied')).toBe('whileInUse');
  });
  it('"항상 허용"이거나 아직 읽지 않았으면 ok', () => {
    expect(locationAccess('granted', 'granted')).toBe('ok');
    expect(locationAccess('unknown', 'unknown')).toBe('ok');
    expect(locationAccess('granted', 'unknown')).toBe('ok');
  });
});

describe('locationStripText', () => {
  it('거부와 "앱 사용 중"을 다른 문구로 보여 준다', () => {
    expect(locationStripText('denied')).toBe('위치를 허용해야 알림이 와요');
    expect(locationStripText('whileInUse')).toBe("앱을 닫아도 알림을 받으려면 위치를 '항상 허용'으로 바꿔 주세요");
    expect(locationStripText('ok')).toBeNull();
  });
});
