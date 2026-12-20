// 실행: node --test supabase/tests/  (Node 24 타입 제거로 .ts 직접 실행)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';

import { normalizeBrand as appNormalize } from '../../app/src/lib/brand.ts';
import { parseBrandRequest } from '../functions/_shared/brandRequest.ts';
import { METRIC_EVENTS, ONCE_EVENTS, parseMetrics } from '../functions/_shared/metrics.ts';
import { METRIC_EVENTS as APP_METRIC_EVENTS, ONCE_EVENTS as APP_ONCE_EVENTS } from '../../app/src/metrics/events.ts';
import { CELL_RE, decodeBounds, decodeCenter, encode } from '../functions/_shared/geohash.ts';
import { isBrandMatch, toPlaceRow, type KakaoDocument, type PlaceRow } from '../functions/_shared/kakao.ts';
import { BadRequest, CELL_TTL_MS, handleNearby, type NearbyPlace, type PlaceStore } from '../functions/_shared/nearby.ts';
import { normalizeBrand } from '../functions/_shared/normalize.ts';
import { handlePlaceSearch } from '../functions/_shared/placeSearch.ts';

const require = createRequire(import.meta.url);
const ngeohash = require('../../app/node_modules/ngeohash') as { encode(lat: number, lng: number, p: number): string };
const fixture = JSON.parse(readFileSync(new URL('./fixtures/kakao-daiso.json', import.meta.url), 'utf8'));

describe('normalizeBrand', () => {
  for (const s of ['다이소', ' 다 이 소 ', 'OliveYoung', 'ＧＳ２５', '올리브영\t강남']) {
    it(`앱과 서버 결과가 같다: ${JSON.stringify(s)}`, () => {
      assert.equal(normalizeBrand(s), appNormalize(s));
    });
  }
  it('공백 제거, 소문자, 전각→반각', () => {
    assert.equal(normalizeBrand(' 다 이 소 '), '다이소');
    assert.equal(normalizeBrand('ＧＳ２５'), 'gs25');
  });
});

describe('geohash', () => {
  const points = [[37.5665, 126.978], [35.1796, 129.0756], [33.4996, 126.5312], [-33.86, 151.2]];
  for (const [lat, lng] of points) {
    it(`ngeohash와 같은 셀: ${lat},${lng}`, () => {
      assert.equal(encode(lat, lng), ngeohash.encode(lat, lng, 6));
    });
  }
  it('중심은 셀 안에 있고 다시 인코딩하면 같은 셀', () => {
    const cell = encode(37.5665, 126.978);
    const c = decodeCenter(cell);
    const b = decodeBounds(cell);
    assert.ok(c.lat > b.latMin && c.lat < b.latMax && c.lng > b.lngMin && c.lng < b.lngMax);
    assert.equal(encode(c.lat, c.lng), cell);
    assert.match(cell, CELL_RE);
  });
});

describe('isBrandMatch', () => {
  const docs = fixture.documents as KakaoDocument[];
  it('지도에서 상위 업종을 구분할 수 있도록 카카오 분류 경로를 보존한다', () => {
    assert.equal(toPlaceRow('다이소', docs[0])?.category, '가정,생활 > 생활용품점 > 다이소');
  });
  it('지점은 통과, 주차장·다른 가게는 거른다', () => {
    const ok = docs.filter((d) => isBrandMatch('다이소', d)).map((d) => d.id);
    assert.deepEqual(ok, ['1001', '1002']);
  });
  it('같은 이름으로 시작하는 다른 브랜드는 거른다', () => {
    const base = docs[0];
    const emart = (place_name: string, cat: string) => ({ ...base, place_name, category_name: `가정,생활 > 슈퍼마켓 > ${cat}` });
    assert.ok(isBrandMatch('이마트', emart('이마트 가상점', '이마트')));
    assert.ok(!isBrandMatch('이마트', emart('이마트24 가상점', '이마트24')));
    assert.ok(!isBrandMatch('이마트', emart('이마트에브리데이 가상점', '이마트에브리데이')));
    // 분류에 브랜드가 없을 때는 이름 규칙
    const plain = (place_name: string) => ({ ...base, place_name, category_name: '가정,생활 > 생활용품점' });
    assert.ok(isBrandMatch('다이소', plain('다이소 가상점')));
    assert.ok(!isBrandMatch('다이소', plain('다이소앞약국')));
    assert.ok(!isBrandMatch('이마트', plain('이마트24 가상점')));
  });
  it('업종 이름 등록: 약국', () => {
    const doc: KakaoDocument = { ...docs[0], place_name: '가상온누리약국', category_name: '의료,건강 > 약국' };
    assert.ok(isBrandMatch('약국', doc));
    assert.ok(!isBrandMatch('약국', { ...doc, place_name: '가상약국앞 편의점', category_name: '가정,생활 > 편의점' }));
  });
  it('업종 이름 등록: 편의점은 분류 중간 단계로 통과', () => {
    const doc: KakaoDocument = { ...docs[0], place_name: 'GS25 가상점', category_name: '가정,생활 > 편의점 > GS25' };
    assert.ok(isBrandMatch('편의점', doc));
    assert.ok(isBrandMatch('편의점', { ...doc, place_name: '가상편의점', category_name: '가정,생활 > 편의점' }));
    assert.ok(!isBrandMatch('편의점', { ...doc, category_name: '가정,생활 > 슈퍼마켓', place_name: '가상마트' }));
    // 규칙 2가 먼저: 마지막 단계가 "이마트24"면 중간에 "이마트"가 있어도 거른다
    assert.ok(!isBrandMatch('이마트', { ...doc, place_name: '이마트24 가상점', category_name: '가정,생활 > 이마트 > 이마트24' }));
  });
});

class MemoryStore implements PlaceStore {
  cells = new Map<string, Date>();
  rows = new Map<string, PlaceRow>();
  async cellFetchedAt(cell: string, brands: string[]) {
    const m = new Map<string, Date>();
    for (const b of brands) {
      const at = this.cells.get(`${cell}|${b}`);
      if (at) m.set(b, at);
    }
    return m;
  }
  async upsertPlaces(rows: PlaceRow[]) {
    for (const r of rows) this.rows.set(`${r.source}|${r.source_place_id}|${r.brand_norm}`, r);
  }
  async markCell(cell: string, brand: string, at: Date) {
    this.cells.set(`${cell}|${brand}`, at);
  }
  async placesNear(_c: unknown, _r: number, brands: string[]): Promise<NearbyPlace[]> {
    return [...this.rows.values()]
      .filter((r) => brands.includes(r.brand_norm))
      .map((r) => ({ id: r.source_place_id, brand_norm: r.brand_norm, name: r.name, category: r.category, phone: r.phone, road_address: r.road_address, lat: r.lat, lng: r.lng }));
  }
}

function fakeKakao() {
  const calls: string[] = [];
  const fn = async (url: string, init: { headers: Record<string, string> }) => {
    calls.push(url);
    assert.equal(init.headers.Authorization, 'KakaoAK test-key');
    return { ok: true, status: 200, json: async () => fixture };
  };
  return { fn, calls };
}

describe('handleNearby', () => {
  const cell = encode(37.5001, 127.0001);
  const t0 = new Date('2026-12-11T00:00:00Z');

  it('처음엔 카카오를 부르고, 두 번째는 캐시만 쓴다', async () => {
    const store = new MemoryStore();
    const k = fakeKakao();
    const deps = { store, fetch: k.fn, kakaoKey: 'test-key', now: () => t0 };
    const first = await handleNearby({ cell, brands: ['다이소'] }, deps);
    assert.equal(k.calls.length, 1);
    assert.deepEqual(first.places.map((p) => p.id).sort(), ['1001', '1002']);
    assert.equal(first.places.find((p) => p.id === '1002')?.phone, null);
    assert.equal(first.places.find((p) => p.id === '1002')?.road_address, '서울 가상구 가상동 2');
    await handleNearby({ cell, brands: [' 다 이 소'] }, deps);
    assert.equal(k.calls.length, 1, '정규화한 이름이 같으면 캐시를 쓴다');
  });

  it('30일이 지나면 다시 부른다', async () => {
    const store = new MemoryStore();
    const k = fakeKakao();
    let now = t0;
    const deps = { store, fetch: k.fn, kakaoKey: 'test-key', now: () => now };
    await handleNearby({ cell, brands: ['다이소'] }, deps);
    now = new Date(t0.getTime() + CELL_TTL_MS - 1000);
    await handleNearby({ cell, brands: ['다이소'] }, deps);
    assert.equal(k.calls.length, 1);
    now = new Date(t0.getTime() + CELL_TTL_MS + 1000);
    await handleNearby({ cell, brands: ['다이소'] }, deps);
    assert.equal(k.calls.length, 2);
  });

  it('카카오 실패는 failed에 담고 캐시는 돌려준다, 셀은 기록하지 않는다', async () => {
    const store = new MemoryStore();
    const deps = {
      store,
      fetch: async () => ({ ok: false, status: 500, json: async () => ({}) }),
      kakaoKey: 'test-key',
      now: () => t0,
    };
    const res = await handleNearby({ cell, brands: ['다이소'] }, deps);
    assert.deepEqual(res.failed, ['다이소']);
    assert.equal(store.cells.size, 0);
  });

  it('카카오 URL에 셀 중심 좌표와 반경 2km가 들어간다', async () => {
    const k = fakeKakao();
    await handleNearby({ cell, brands: ['다이소'] }, { store: new MemoryStore(), fetch: k.fn, kakaoKey: 'test-key', now: () => t0 });
    const u = new URL(k.calls[0]);
    const c = decodeCenter(cell);
    assert.equal(u.searchParams.get('radius'), '2000');
    assert.equal(Number(u.searchParams.get('y')), c.lat);
    assert.equal(Number(u.searchParams.get('x')), c.lng);
  });

  for (const bad of [null, {}, { cell: 'abc', brands: ['다이소'] }, { cell: encode(48.85, 2.35), brands: ['다이소'] }, { cell, brands: [] }, { cell, brands: [' '] }, { cell, brands: ['가'.repeat(41)] }, { cell, brands: Array(31).fill('a') }]) {
    it(`잘못된 입력 거부: ${JSON.stringify(bad)?.slice(0, 60)}`, async () => {
      await assert.rejects(
        handleNearby(bad, { store: new MemoryStore(), fetch: fakeKakao().fn, kakaoKey: 'test-key', now: () => t0 }),
        BadRequest,
      );
    });
  }
});

describe('카카오 페이지·잘림', () => {
  const cell = encode(37.5001, 127.0001);
  const t0 = new Date('2026-12-11T00:00:00Z');
  const page = (ids: string[], isEnd: boolean) => ({
    documents: ids.map((id) => ({ ...fixture.documents[0], id, place_name: `다이소 가상${id}점` })),
    meta: { is_end: isEnd },
  });

  it('is_end까지 페이지를 넘기고, 3페이지에서 안 끝나면 1km로 다시 묻고 합친다', async () => {
    const calls: URL[] = [];
    const fetchFn = async (url: string) => {
      const u = new URL(url);
      calls.push(u);
      const p = Number(u.searchParams.get('page'));
      const r = u.searchParams.get('radius');
      const body = r === '2000' ? page([`w${p}`, 'dup'], false) : page([`n${p}`, 'dup'], p === 2);
      return { ok: true, status: 200, json: async () => body };
    };
    const store = new MemoryStore();
    const res = await handleNearby({ cell, brands: ['다이소'] }, { store, fetch: fetchFn, kakaoKey: 'test-key', now: () => t0 });
    assert.deepEqual(calls.map((u) => `${u.searchParams.get('radius')}:${u.searchParams.get('page')}`), ['2000:1', '2000:2', '2000:3', '1000:1', '1000:2']);
    const ids = res.places.map((p) => p.id).sort();
    assert.deepEqual(ids, ['dup', 'n1', 'n2', 'w1', 'w2', 'w3']);
    // 1km에서는 끝났으므로 잘리지 않은 것으로 30일 기록
    assert.equal(store.cells.get(`${cell}|다이소`)?.getTime(), t0.getTime());
  });

  it('1km에서도 잘리면 하루 뒤 다시 받게 기록한다', async () => {
    const fetchFn = async (url: string) => {
      const p = Number(new URL(url).searchParams.get('page'));
      return { ok: true, status: 200, json: async () => page([`x${url.length}${p}`], false) };
    };
    const store = new MemoryStore();
    let now = t0;
    const deps = { store, fetch: fetchFn, kakaoKey: 'test-key', now: () => now };
    await handleNearby({ cell, brands: ['다이소'] }, deps);
    const at = store.cells.get(`${cell}|다이소`)!;
    assert.equal(t0.getTime() - at.getTime(), CELL_TTL_MS - 24 * 60 * 60 * 1000);
  });

  it('한 요청에서 새로 받는 브랜드는 8개까지, 동시 4개까지', async () => {
    let inFlight = 0;
    let peak = 0;
    const queries = new Set<string>();
    const fetchFn = async (url: string) => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      queries.add(new URL(url).searchParams.get('query')!);
      await new Promise((r) => setTimeout(r, 5));
      inFlight--;
      return { ok: true, status: 200, json: async () => ({ documents: [], meta: { is_end: true } }) };
    };
    const brands = Array.from({ length: 12 }, (_, i) => `가상브랜드${i}`);
    await handleNearby({ cell, brands }, { store: new MemoryStore(), fetch: fetchFn, kakaoKey: 'test-key', now: () => t0 });
    assert.equal(queries.size, 8);
    assert.ok(peak <= 4, `peak ${peak}`);
  });
});

describe('parseBrandRequest', () => {
  it('정규화하고 빈 값은 거부', () => {
    assert.deepEqual(parseBrandRequest({ name: ' 노 브랜드 ' }), { norm: '노브랜드', raw: '노 브랜드' });
    assert.equal(parseBrandRequest({ name: '  ' }), null);
    assert.equal(parseBrandRequest(null), null);
  });
});

describe('handlePlaceSearch', () => {
  const doc = (id: string, group: string, name = `가상철물${id}`): KakaoDocument => ({
    id, place_name: name, category_name: '가정,생활 > 철물점', category_group_code: group, phone: '',
    road_address_name: '서울 가상로 1', address_name: '', x: '127.0', y: '37.5',
  });
  const fake = (docs: unknown[]) => {
    const urls: string[] = [];
    return { urls, fetch: async (u: string) => { urls.push(u); return { ok: true, status: 200, json: async () => ({ documents: docs, meta: { is_end: true } }) }; } };
  };
  it('셀이 있으면 셀 중심·20km·거리순으로 한 페이지만 부른다', async () => {
    const f = fake([doc('1', ''), doc('2', 'PK6')]);
    const cell = encode(37.5665, 126.978);
    const r = await handlePlaceSearch({ query: ' 철물점 ', cell }, { fetch: f.fetch, kakaoKey: 'k' });
    assert.equal(f.urls.length, 1);
    const q = new URL(f.urls[0]).searchParams;
    assert.equal(q.get('query'), '철물점'); assert.equal(q.get('radius'), '20000'); assert.equal(q.get('sort'), 'distance'); assert.equal(q.get('size'), '15');
    assert.deepEqual(r.places.map((p) => p.id), ['1']); // 주차장(PK6) 제외
  });
  it('셀이 없으면 좌표 없이 정확도순', async () => {
    const f = fake([]);
    await handlePlaceSearch({ query: '대성철물', cell: null }, { fetch: f.fetch, kakaoKey: 'k' });
    const q = new URL(f.urls[0]).searchParams;
    assert.equal(q.get('x'), null); assert.equal(q.get('sort'), 'accuracy');
  });
  for (const bad of [null, {}, { query: ' ' }, { query: 'x'.repeat(41) }, { query: 'a', cell: 'zzzzzz' }, { query: 'a', cell: 123 }]) {
    it(`잘못된 입력 거부: ${JSON.stringify(bad)}`, async () => {
      await assert.rejects(handlePlaceSearch(bad, { fetch: fake([]).fetch, kakaoKey: 'k' }), BadRequest);
    });
  }
});

describe('parseMetrics', () => {
  const today = Date.UTC(2026, 11, 20);
  const ok = { platform: 'ios', appVersion: '1.0.1', counts: [{ day: '2026-12-20', event: 'alert', count: 3 }] };

  it('정상 요청은 줄마다 플랫폼·버전을 붙여 돌려준다', () => {
    assert.deepEqual(parseMetrics(ok, today), [
      { day: '2026-12-20', event: 'alert', platform: 'ios', appVersion: '1.0.1', count: 3 },
    ]);
  });

  it('앱과 서버의 단계 목록이 같다', () => {
    assert.deepEqual([...APP_METRIC_EVENTS], [...METRIC_EVENTS]);
    assert.deepEqual([...APP_ONCE_EVENTS], [...ONCE_EVENTS]);
  });

  const row = (r: Record<string, unknown>) => ({ ...ok, counts: [{ ...ok.counts[0], ...r }] });
  for (const [why, bad] of [
    ['본문 없음', null],
    ['모르는 플랫폼', { ...ok, platform: 'web' }],
    ['버전 형식', { ...ok, appVersion: '1.0' }],
    ['빈 목록', { ...ok, counts: [] }],
    ['줄이 너무 많음', { ...ok, counts: Array.from({ length: 61 }, () => ok.counts[0]) }],
    ['모르는 단계', row({ event: 'brand_name:다이소' })],
    ['기기당 한 번인 단계가 2', row({ event: 'first_open', count: 2 })],
    ['횟수 0', row({ count: 0 })],
    ['횟수 상한 초과', row({ count: 101 })],
    ['소수 횟수', row({ count: 1.5 })],
    ['31일 전', row({ day: '2026-11-19' })],
    ['모레', row({ day: '2026-12-22' })],
    ['날짜 형식', row({ day: '20261220' })],
  ] as const) {
    it(`거부: ${why}`, () => assert.equal(parseMetrics(bad, today), null));
  }

  it('어제·내일(시간대 차이)은 받는다', () => {
    assert.ok(parseMetrics(row({ day: '2026-12-19' }), today));
    assert.ok(parseMetrics(row({ day: '2026-12-21' }), today));
  });
});
