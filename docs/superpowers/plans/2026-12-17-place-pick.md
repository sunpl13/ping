# 특정 장소 등록 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 등록 화면에서 [근처 아무 곳 | 특정 장소]를 골라, 업종 이름으로 근처 어디서든 또는 검색해 고른 한 곳에서 알림을 받게 한다.

**Architecture:** 서버에 카카오 키워드 검색을 감싼 `place-search` Edge Function을 더하고, `isBrandMatch`가 분류 경로 중간 단계도 보게 고친다. 앱은 특정 장소를 "장소 한 곳짜리 브랜드"(`norm_name = place:<카카오 id>`)로 저장하고 그 한 곳을 `places_cache`에 직접 넣어, 기존 지오펜스·알림·지도 흐름을 그대로 쓴다.

**Tech Stack:** Expo SDK 58, expo-router, expo-sqlite, `@mj-studio/react-native-naver-map`, Jest(jest-expo, node:sqlite), Supabase Edge Functions(Deno), `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-17-place-pick-design.md`

## Global Constraints

- 서버에는 정확한 좌표를 보내지 않는다. 앱은 `cellOf(me)`(geohash 6자리)만 보낸다. 서버는 요청 본문을 로그에 남기지 않는다.
- `place-search` 결과는 서버 DB에 저장하지 않는다.
- 검색어는 trim 뒤 1~40자. 카카오는 한 페이지 15건만 부른다. 셀이 있으면 `radius=20000`, `sort=distance`.
- 특정 장소 브랜드: `norm_name = 'place:' + 카카오 id`, `places_cache.id = 'kakao:' + 카카오 id`. 최근 브랜드에 넣지 않는다.
- 검색은 입력을 멈추고 350ms 뒤에 한다.
- 화면 문구는 프로토타입 그대로 쓴다(각 태스크에 적음).
- Expo API를 쓰기 전에 `app/AGENTS.md`의 규칙대로 v58 문서를 확인한다. 새 의존성은 넣지 않는다.
- 끝나기 전 `app/`에서 `npx expo lint`와 `npx tsc --noEmit`이 통과해야 한다.
- 커밋 메시지는 레포 관례(`feat(app): …`, 영어)를 따르고 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`를 붙인다.
- 운영 DB(`cells` 삭제)와 함수 배포는 Task 8에서 사람의 승인을 받은 뒤에만 한다.

## Review Focus

1. **위치 권한이 없을 때(`me = null`) 검색:** 셀 없이 검색되고, 결과에 거리가 없어도 목록이 보여야 한다. → Task 5 테스트.
2. **오프라인·서버 오류 중 검색:** "찾는 중…"에 멈추지 않고 오류 문구가 보여야 한다. → Task 5 테스트(`PlacesUnavailable`), Task 6 수동 확인.
3. **빠르게 타이핑할 때 늦게 온 옛 응답:** 새 검색어의 결과를 덮어쓰면 안 된다. → Task 6 `latestOnly` 테스트.
4. **같은 장소를 두 번 등록:** 브랜드가 하나로 합쳐지고 품목이 더해져야 한다. → Task 3 테스트.
5. **특정 장소 브랜드를 지우거나 다 샀을 때:** 그 장소의 지오펜스가 빠져야 한다. → Task 4 테스트.

---

### Task 1: `isBrandMatch`가 분류 경로 중간 단계도 본다

**Files:**
- Modify: `supabase/functions/_shared/kakao.ts` (`isBrandMatch`, 규칙 2 다음)
- Test: `supabase/tests/server.test.ts` (`describe('isBrandMatch')`)

**Interfaces:**
- Produces: `isBrandMatch(brandNorm, doc)`의 동작 변화만. `EXCLUDED_GROUPS`를 `export`한다(Task 2가 씀).

- [ ] **Step 1: 실패하는 테스트 추가**

```ts
it('업종 이름 등록: 편의점은 분류 중간 단계로 통과', () => {
  const doc: KakaoDocument = { ...docs[0], place_name: 'GS25 가상점', category_name: '가정,생활 > 편의점 > GS25' };
  assert.ok(isBrandMatch('편의점', doc));
  assert.ok(isBrandMatch('편의점', { ...doc, place_name: '가상편의점', category_name: '가정,생활 > 편의점' }));
  assert.ok(!isBrandMatch('편의점', { ...doc, category_name: '가정,생활 > 슈퍼마켓' , place_name: '가상마트' }));
  // 규칙 2가 먼저: 마지막 단계가 "이마트24"면 중간에 "이마트"가 있어도 거른다
  assert.ok(!isBrandMatch('이마트', { ...doc, place_name: '이마트24 가상점', category_name: '가정,생활 > 이마트 > 이마트24' }));
});
```

- [ ] **Step 2:** `npm run test:server` (레포 루트) → 새 테스트 FAIL.
- [ ] **Step 3:** 규칙 2 다음에 "`category_name`을 `>`로 나눈 단계 중 하나라도 `normalizeBrand(단계) === brandNorm`이면 `true`"를 넣는다. 주석은 규칙 번호 4로 단다.
- [ ] **Step 4:** `npm run test:server` → 전부 PASS(기존 다이소·이마트·약국 테스트 포함).
- [ ] **Step 5:** 커밋 `fix(server): match category names anywhere in the Kakao category path`

### Task 2: `place-search` Edge Function

**Files:**
- Create: `supabase/functions/_shared/placeSearch.ts`
- Create: `supabase/functions/place-search/index.ts` (`nearby-places/index.ts`와 같은 모양, DB 클라이언트 없음)
- Modify: `supabase/config.toml` (`[functions.place-search] verify_jwt = true`)
- Modify: `supabase/README.md` (함수 표에 한 줄, 배포 명령에 `supabase functions deploy place-search`)
- Test: `supabase/tests/server.test.ts` (`describe('handlePlaceSearch')`)

**Interfaces:**
- Consumes: `FetchLike`, `KakaoDocument`, `EXCLUDED_GROUPS`(Task 1), `CELL_RE`, `isKoreanCell`, `decodeCenter`, `BadRequest`(`nearby.ts`에서 import).
- Produces:
  - `export interface SearchPlace { id: string; name: string; category: string | null; road_address: string | null; lat: number; lng: number }` (`id`는 카카오 id)
  - `export const MAX_QUERY_LEN = 40`
  - `export function parsePlaceSearchInput(body: unknown): { query: string; cell: string | null }`
  - `export async function handlePlaceSearch(body: unknown, deps: { fetch: FetchLike; kakaoKey: string }): Promise<{ places: SearchPlace[] }>`

- [ ] **Step 1: 실패하는 테스트 추가** (가상 fetch로 URL을 기록)

```ts
describe('handlePlaceSearch', () => {
  const doc = (id: string, group: string, name = `가상철물${id}`) =>
    ({ id, place_name: name, category_name: '가정,생활 > 철물점', category_group_code: group, phone: '', road_address_name: '서울 가상로 1', address_name: '', x: '127.0', y: '37.5', place_url: '' });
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
```

- [ ] **Step 2:** `npm run test:server` → FAIL(모듈 없음).
- [ ] **Step 3:** `placeSearch.ts` 구현. `cell`은 없거나 `null`이면 `null`, 있으면 `CELL_RE`·`isKoreanCell` 검사. 카카오 응답이 `ok`가 아니면 `Error('kakao <status>')`. 좌표가 숫자가 아닌 문서는 뺀다. 주소는 `toPlaceRow`처럼 도로명 → 지번 순.
- [ ] **Step 4:** `place-search/index.ts` 작성: `nearby-places`와 같이 OPTIONS·405·`KAKAO_REST_KEY` 없음 500·`BadRequest` 400·그 밖 500(본문 로그 금지).
- [ ] **Step 5:** `npm run test:server` PASS, 레포 루트에서 `deno check --no-lock --node-modules-dir=none supabase/functions/place-search/index.ts` 통과(deno가 없으면 그 사실을 보고).
- [ ] **Step 6:** 커밋 `feat(server): place-search function for picking one place`

### Task 3: 앱 DB에 특정 장소 브랜드 저장

**Files:**
- Modify: `app/src/db/schema.ts` (MIGRATIONS에 3단계 추가)
- Modify: `app/src/db/repo.ts` (`Brand`, `BrandRow`, `loadBrands`, 새 메서드)
- Test: `app/__tests__/repo.test.ts`, `app/__tests__/schema.test.ts`(이미 있는 마이그레이션 테스트 방식에 맞춰 v3 열 확인)

**Interfaces:**
- Produces:
  - `export interface PickedPlace { kakaoId: string; name: string; category: string | null; roadAddress: string | null; lat: number; lng: number }`
  - `Brand`에 `place: PickedPlace | null` 추가(근처 브랜드는 `null`)
  - `export const placeNorm = (kakaoId: string) => \`place:${kakaoId}\``
  - `repo.addPlaceWithItems(place: PickedPlace, items: { name: string; photoUri?: string | null }[], now: number): { brandId: number; merged: boolean }`
  - `repo.restoreFixedPlaces(now: number): void` — 특정 장소 브랜드마다 `places_cache` 행(`id = 'kakao:'+kakaoId`, `brand_norm = placeNorm(kakaoId)`)을 `INSERT OR REPLACE`

- [ ] **Step 1: 실패하는 테스트 추가**

```ts
const P = { kakaoId: '555', name: '대성철물', category: '가정,생활 > 철물점', roadAddress: '서울 가상로 1', lat: 37.5, lng: 127 };
describe('repo: 특정 장소', () => {
  it('장소 한 곳짜리 브랜드로 저장하고 캐시에 그 한 곳을 넣는다', () => {
    const repo = memoryRepo();
    const { brandId } = repo.addPlaceWithItems(P, [{ name: '실리콘' }], T);
    const b = repo.getBrand(brandId)!;
    expect(b.name).toBe('대성철물');
    expect(b.normName).toBe('place:555');
    expect(b.place).toEqual(P);
    expect(repo.placesForBrands(['place:555'])).toEqual([
      { id: 'kakao:555', brandNorm: 'place:555', name: '대성철물', category: P.category, phone: null, roadAddress: P.roadAddress, lat: 37.5, lng: 127 },
    ]);
    expect(repo.recentBrands()).not.toContain('대성철물');
  });
  it('같은 장소를 다시 등록하면 품목이 합쳐진다', () => {
    const repo = memoryRepo();
    const a = repo.addPlaceWithItems(P, [{ name: '실리콘' }], T);
    expect(repo.addPlaceWithItems(P, [{ name: '못' }], T + 1)).toEqual({ brandId: a.brandId, merged: true });
    expect(repo.getBrand(a.brandId)!.items.map((i) => i.name)).toEqual(['실리콘', '못']);
  });
  it('같은 이름의 근처 브랜드와 따로 산다', () => {
    const repo = memoryRepo();
    repo.addBrandWithItems('대성철물', [{ name: 'a' }], T);
    repo.addPlaceWithItems(P, [{ name: 'b' }], T);
    expect(repo.listBrands()).toHaveLength(2);
  });
  it('캐시가 비어도 restoreFixedPlaces가 다시 채운다', () => {
    const repo = memoryRepo();
    repo.addPlaceWithItems(P, [{ name: 'a' }], T);
    repo.replacePlaces(['place:555'], [], T); // 캐시만 지운 상황
    repo.restoreFixedPlaces(T + 1);
    expect(repo.placesForBrands(['place:555'])).toHaveLength(1);
  });
  it('근처 브랜드의 place는 null', () => {
    const repo = memoryRepo();
    const { brandId } = repo.addBrandWithItems('다이소', [{ name: 'a' }], T);
    expect(repo.getBrand(brandId)!.place).toBeNull();
  });
});
```

- [ ] **Step 2:** `cd app && npx jest __tests__/repo.test.ts` → FAIL.
- [ ] **Step 3:** 마이그레이션 3: `ALTER TABLE brands ADD COLUMN` 으로 `place_id TEXT`, `place_lat REAL`, `place_lng REAL`, `place_category TEXT`, `place_road_address TEXT`. 주석 `// 3: 특정 장소 브랜드(설계 2026-12-17 7절)`.
- [ ] **Step 4:** repo 구현. `addPlaceWithItems`는 `addBrandWithItems`의 품목 저장·병합·`refreshDone` 흐름을 함께 쓰도록 내부 함수로 묶고(복사 금지), 새 브랜드면 place 열을 채우고, 같은 트랜잭션에서 캐시 행을 넣는다. `touchRecent`는 부르지 않는다.
- [ ] **Step 5:** `npx jest` 전체 PASS.
- [ ] **Step 6:** 커밋 `feat(app): store a picked place as a single-place brand`

### Task 4: 지오펜스 갱신이 특정 장소를 서버에 묻지 않는다

**Files:**
- Modify: `app/src/geofence/engine.ts` (`updatePlaceCache`)
- Test: `app/__tests__/engine.test.ts`

**Interfaces:**
- Consumes: `Brand.place`, `repo.restoreFixedPlaces`(Task 3).
- Produces: `updatePlaceCache`의 반환 `norms`는 특정 장소 브랜드를 포함한 모든 활성 브랜드 norm(지금과 같은 뜻).

- [ ] **Step 1: 실패하는 테스트 추가** (`setup()`의 가상 서버를 그대로 씀)

```ts
it('특정 장소는 서버에 묻지 않고, 그 한 곳에 지오펜스를 건다', async () => {
  const { repo, deps, calls, started } = setup();          // setup이 fetchNearby 호출 인자를 calls에 기록하도록 확장
  repo.addPlaceWithItems({ kakaoId: '9', name: '대성철물', category: null, roadAddress: null, lat: 37.5001, lng: 127 }, [{ name: '못' }], noon.getTime());
  await refreshRegions(me, deps);
  expect(calls.at(-1)).not.toContain('대성철물');
  expect(started.at(-1)!.map((r) => r.identifier).some((id) => id.includes('kakao:9'))).toBe(true);
});
it('특정 장소만 있으면 서버를 부르지 않는다', async () => { /* 근처 브랜드 없이 addPlaceWithItems만, calls 길이 0, 지역 1개 + 갱신 영역 */ });
it('특정 장소 브랜드를 지우면 지오펜스에서 빠진다', async () => { /* deleteBrands 뒤 refreshRegions, identifier에 kakao:9 없음 */ });
it('오프라인이어도 특정 장소 캐시가 비었으면 다시 채운다', async () => { /* server = Error, 캐시 비운 뒤 refreshRegions, kakao:9 있음 */ });
```

`select.ts`의 지역 identifier 형식을 확인해 `includes('kakao:9')` 대신 `placeIdFromRegion(id) === 'kakao:9'`로 쓴다.

- [ ] **Step 2:** `npx jest __tests__/engine.test.ts` → FAIL.
- [ ] **Step 3:** `updatePlaceCache`: 맨 앞에서 `repo.restoreFixedPlaces(now)`. 서버에 보내는 목록은 `brands.filter((b) => !b.place)`. 그 목록이 비면 서버를 부르지 않고 `{ source: 'cache', failedBrands: [], norms }`. `replacePlaces`에 넘기는 norm도 서버에 물은 것만.
- [ ] **Step 4:** `npx jest` 전체 PASS.
- [ ] **Step 5:** 커밋 `feat(app): watch picked places without asking the server`

### Task 5: 앱의 장소 검색 호출

**Files:**
- Modify: `app/src/places/api.ts`
- Test: `app/__tests__/placeSearch.test.ts` (새 파일)

**Interfaces:**
- Consumes: `call()`(같은 파일), `cellOf`, `distanceM`, `PickedPlace`(Task 3).
- Produces:
  - `export interface SearchResult extends PickedPlace { distanceM: number | null }`
  - `export async function searchPlaces(query: string, me: LatLng | null, fetchFn?: typeof fetch): Promise<SearchResult[]>` — 서버 `SearchPlace`를 `PickedPlace`로 바꾸고(`id`→`kakaoId`, `road_address`→`roadAddress`), `me`가 있으면 거리를 넣어 가까운 순으로 다시 정렬한다. 실패는 `PlacesUnavailable`.

- [ ] **Step 1: 실패하는 테스트**

```ts
it('셀만 보내고, 내 위치로 거리를 계산해 가까운 순으로 정렬한다', async () => {
  let sent: unknown;
  const fetchFn = async (_u: string, init: RequestInit) => { sent = JSON.parse(String(init.body)); return new Response(JSON.stringify({ places: [far, near] })); };
  const r = await searchPlaces(' 철물점 ', me, fetchFn as typeof fetch);
  expect(sent).toEqual({ query: '철물점', cell: cellOf(me) });
  expect(r.map((p) => p.kakaoId)).toEqual(['near', 'far']);
  expect(r[0].distanceM).toBeGreaterThan(0);
});
it('위치가 없으면 cell: null, 거리 null, 서버 순서 유지', async () => { /* … */ });
it('서버 오류는 PlacesUnavailable', async () => { /* 500 응답 → rejects.toBeInstanceOf(PlacesUnavailable) */ });
```

`SUPABASE_URL`·`SUPABASE_ANON_KEY`가 테스트에서 비어 있으면 `call()`이 `not_configured`를 던진다. 기존 `fetchNearby` 테스트가 있다면 그 방식을 따르고, 없으면 `jest.mock`으로 설정 모듈을 채운다.

- [ ] **Step 2:** `npx jest __tests__/placeSearch.test.ts` → FAIL.
- [ ] **Step 3:** 구현.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** 커밋 `feat(app): searchPlaces client for place-search`

### Task 6: 등록 화면 모드 나누기와 장소 고르기 UI

**Files:**
- Create: `app/src/ui/Segmented.tsx` (`settings.tsx`의 `Segmented`를 그대로 옮기고 settings는 import)
- Create: `app/src/features/register/PlacePicker.tsx`
- Create: `app/src/lib/latestOnly.ts`
- Modify: `app/src/features/register/BrandPicker.tsx` (제목 줄을 빼고 안내 문구 추가)
- Modify: `app/src/app/register.tsx` (제목·모드 버튼·저장 분기)
- Modify: `app/src/app/(tabs)/settings.tsx` (import만)
- Test: `app/__tests__/latestOnly.test.ts`

**Interfaces:**
- Consumes: `searchPlaces`, `SearchResult`(Task 5), `repo.addPlaceWithItems`, `PickedPlace`(Task 3), `useLocationStore((s) => s.me)`, `repo.getSettings().radiusM`, `formatDistance`류(`lib/geo.ts` 아래쪽 spec §5-5 함수 이름을 확인해 그대로 씀).
- Produces:
  - `export function latestOnly<A extends unknown[], R>(fn: (...a: A) => Promise<R>): (...a: A) => Promise<{ stale: boolean; value: R }>` — 나중 호출이 시작되면 먼저 호출의 결과는 `stale: true`.
  - `PlacePicker({ picked, setPicked }: { picked: SearchResult | null; setPicked: (p: SearchResult | null) => void })`

- [ ] **Step 1: `latestOnly` 실패 테스트**

```ts
it('늦게 끝난 옛 호출은 stale', async () => {
  let resolveA!: (v: string) => void;
  const fn = latestOnly((x: string) => (x === 'a' ? new Promise<string>((r) => (resolveA = r)) : Promise.resolve(x)));
  const a = fn('a');
  const b = await fn('b');
  resolveA('a');
  expect(b).toEqual({ stale: false, value: 'b' });
  expect(await a).toEqual({ stale: true, value: 'a' });
});
```

- [ ] **Step 2:** FAIL 확인 → 구현 → PASS.
- [ ] **Step 3:** `Segmented`를 옮긴다. 동작·스타일은 바꾸지 않는다. 설정 화면이 전과 같은지 시뮬레이터에서 본다.
- [ ] **Step 4:** `register.tsx`: `mode: 'near' | 'place'`(처음 `'near'`), `picked: SearchResult | null` 상태. 모드를 바꿔도 각 값은 지우지 않는다. 화면 순서: 제목 "어디서 살까요?" → `Segmented` 옵션 `[{label:'근처 아무 곳', value:'near'}, {label:'특정 장소', value:'place'}]` → 모드에 따라 `BrandPicker` 또는 `PlacePicker`. `ready`는 근처면 이름, 특정 장소면 `picked`가 있고 품목이 하나 이상. 저장은 근처면 지금 코드, 특정 장소면 `addPlaceWithItems(picked, …)`. 토스트는 둘 다 `'${이름}' 등록 완료!`.
- [ ] **Step 5:** `BrandPicker`: placeholder `예: 다이소, 철물점`. 입력창 아래 안내: 비었을 때 `근처를 지나가면 같은 이름의 매장 어디서든 알려 드려요.`, 입력했을 때 `근처를 지나가면 {이름} 어디서든 알려 드려요.`(이름은 라임색 굵게). 접근성 라벨 연결(`accessibilityLabelledBy="brandLabel"`)은 제목을 옮긴 곳의 `nativeID`와 맞춘다.
- [ ] **Step 6:** `PlacePicker`:
  - 고르기 전: 입력창(돋보기 아이콘, placeholder `가게 이름이나 업종 (예: 철물점)`, 입력이 있으면 지우기 버튼) → 안내 `고른 한 곳에서만 알려 드려요. 가까운 곳부터 보여 드려요.` → 상태 하나: 입력 없음(비움) / `찾는 중…` / 결과 목록 / 0건 `근처에서 찾지 못했어요. 다른 이름으로 검색해 보세요.` / 실패 `검색하지 못했어요. 연결을 확인하고 다시 시도해 주세요.`
  - 검색: 입력이 바뀌고 350ms 동안 더 바뀌지 않으면 `latestOnly(searchPlaces)` 호출, `stale`이면 버린다.
  - 결과 줄(최소 높이 60, 누르면 `setPicked`): 이름(검색어 부분 라임색), 주소 한 줄 말줄임, 오른쪽 거리(없으면 생략).
  - 고른 뒤: 라임 테두리 카드 안에 높이 132의 `NaverMapView`(제스처 끔, 장소 중심, 반경 원 `radiusM`, 핀 하나), 오른쪽 아래 `반경 {radiusM}m` 이름표, 아래 줄에 이름·주소와 `다시 고르기` 버튼(누르면 `setPicked(null)`, 입력창에 포커스). 카드 아래 안내 `이 근처 {radiusM}m 안에 들어오면 알려 드려요. (설정의 알림 반경을 따라요)`.
  - 원 그리기 오버레이는 설치된 `@mj-studio/react-native-naver-map` 2.11의 export를 확인해 쓴다(`NaverMapCircleOverlay` 예상, 확인 필요).
- [ ] **Step 7:** `npx expo lint`, `npx tsc --noEmit`, `npx jest` 통과.
- [ ] **Step 8:** 개발 빌드로 시뮬레이터에서 확인: (a) 모드 전환, (b) 서버 없이(`EXPO_PUBLIC_SUPABASE_URL` 미설정) 검색 시 실패 문구, (c) 위치 권한 끈 상태 검색. 서버 함수는 아직 배포 전이므로 실제 결과 확인은 Task 8 뒤에 한다. 확인한 것과 못 한 것을 보고에 나눠 적는다.
- [ ] **Step 9:** 커밋 `feat(app): register screen picks nearby-anywhere or one specific place`

### Task 7: 개인정보 처리방침

**Files:**
- Modify: `docs/ping-mvp/privacy-policy.md` (표 26행, 6번 항목 38행, 5절 본문 79행 근처)
- Modify: `site/privacy/index.html` (`python3 -I site/build_privacy.py docs/ping-mvp/privacy-policy.md site/privacy/index.html`로 다시 만듦)

- [ ] **Step 1:** 세 곳에 "장소 검색어"를 더한다. 본문 문장 예: `장소를 검색할 때는 검색어와 구역의 중심 좌표로 카카오 로컬 검색을 이용합니다. 검색어와 결과는 저장하지 않습니다.` 기존 말투(습니다체)를 따른다.
- [ ] **Step 2:** 스크립트로 HTML을 다시 만들고 `git diff site/`에서 바뀐 곳이 해당 문단뿐인지 본다. `[이메일]` 자리 표시는 건드리지 않는다.
- [ ] **Step 3:** 커밋 `docs(privacy): mention place search queries sent to Kakao`
- 공개 페이지(gh-pages) 반영은 Task 8에서 승인받고 한다.

### Task 8: 배포 (사람 승인 필요)

이 태스크는 코드 리뷰와 PR 머지 뒤에 한다. 각 단계 전에 무엇이 바뀌는지 사용자에게 보이고 승인받는다.

- [ ] **Step 1:** `supabase functions deploy place-search`, `supabase functions deploy nearby-places`(Task 1 반영).
- [ ] **Step 2:** 운영 DB `cells` 삭제: 먼저 `select count(*) from public.cells;` 결과를 보이고 승인받은 뒤 `delete from public.cells;`.
- [ ] **Step 3:** 실데이터 확인: "편의점"·"철물점"으로 `nearby-places`를 불러 지점이 나오는지, `place-search`로 "철물점" 결과가 오는지 본다. "철물점"이 0건이면 사용자에게 알린다(설계 6.2절).
- [ ] **Step 4:** 개인정보 처리방침 gh-pages 반영.
- [ ] **Step 5:** 앱 배포 방식(EAS 빌드·스토어 제출)은 이번 계획 범위 밖이다. 마이그레이션 3과 새 화면은 네이티브 변경이 없어 OTA도 가능하지만, 방식은 사용자가 정한다.
