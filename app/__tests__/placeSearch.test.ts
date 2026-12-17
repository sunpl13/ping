import { cellOf } from '@/lib/geo';

process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://example.invalid';
process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'test-anon';
// env는 모듈 로드 시점에 읽으므로 설정 뒤에 require한다.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { searchPlaces, PlacesUnavailable } = require('@/places/api') as typeof import('@/places/api');

const me = { latitude: 37.5, longitude: 127.0 };
const mk = (id: string, lat: number) => ({ id, name: id, category: null, road_address: 'addr', lat, lng: 127.0 });
const near = mk('near', 37.5005);
const far = mk('far', 37.52);

describe('searchPlaces', () => {
  it('셀만 보내고, 내 위치로 거리를 계산해 가까운 순으로 정렬한다', async () => {
    let sent: unknown;
    const fetchFn = async (_u: string, init: RequestInit) => {
      sent = JSON.parse(String(init.body));
      return new Response(JSON.stringify({ places: [far, near] }));
    };
    const r = await searchPlaces(' 철물점 ', me, fetchFn as unknown as typeof fetch);
    expect(sent).toEqual({ query: '철물점', cell: cellOf(me) });
    expect(r.map((p) => p.kakaoId)).toEqual(['near', 'far']);
    expect(r[0].roadAddress).toBe('addr');
    expect(r[0].distanceM).toBeGreaterThan(0);
  });

  it('위치가 없으면 cell: null, 거리 null, 서버 순서 유지', async () => {
    let sent: unknown;
    const fetchFn = async (_u: string, init: RequestInit) => {
      sent = JSON.parse(String(init.body));
      return new Response(JSON.stringify({ places: [far, near] }));
    };
    const r = await searchPlaces('철물점', null, fetchFn as unknown as typeof fetch);
    expect(sent).toEqual({ query: '철물점', cell: null });
    expect(r.map((p) => p.kakaoId)).toEqual(['far', 'near']);
    expect(r.every((p) => p.distanceM === null)).toBe(true);
  });

  it('서버 오류는 PlacesUnavailable', async () => {
    const fetchFn = async () => new Response('boom', { status: 500 });
    await expect(searchPlaces('철물점', me, fetchFn as unknown as typeof fetch)).rejects.toBeInstanceOf(PlacesUnavailable);
  });

  it.each([['places 없음', {}], ['places가 배열 아님', { places: 'x' }]])('200이어도 %s이면 PlacesUnavailable', async (_n, body) => {
    const fetchFn = async () => new Response(JSON.stringify(body));
    await expect(searchPlaces('철물점', me, fetchFn as unknown as typeof fetch)).rejects.toBeInstanceOf(PlacesUnavailable);
  });
});
