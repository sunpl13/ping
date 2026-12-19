// E2E 공용 준비물: 가짜 서버(Supabase 함수), 앱 열기, 저장소에 데이터 넣기, 자주 쓰는 동작.
// 모든 지점·주소·전화번호는 가상 데이터다.
import { expect, test as base, type Locator, type Page, type Route } from '@playwright/test';

import type { Settings } from '../../src/lib/settings';
import type { E2EInit } from '../web-mocks/state';

export { expect };

export type LatLng = { latitude: number; longitude: number };

/** 서울시청. 지도 기본 위치와 같다 */
export const HOME: LatLng = { latitude: 37.5666, longitude: 126.9784 };
/** 시청에서 북쪽으로 약 2.2km. 어느 지점의 반경에도 들지 않는다 */
export const FAR: LatLng = { latitude: 37.5866, longitude: 126.9784 };

export interface ServerPlace {
  id: string;
  brand_norm: string;
  name: string;
  category: string | null;
  phone: string | null;
  road_address: string | null;
  lat: number;
  lng: number;
}

/** 가상 지점. HOME 기준 다이소 약 80m, 올리브영 약 110m(다이소와 약 40m), 이마트 약 2.4km */
export const PLACES = {
  daiso: {
    id: 'e2e-daiso-1',
    brand_norm: '다이소',
    name: '다이소 가상시청점',
    category: '가정,생활 > 생활용품점',
    phone: '02-0000-0001',
    road_address: '서울 중구 가상대로 1',
    lat: 37.56732,
    lng: 126.9784,
  },
  olive: {
    id: 'e2e-olive-1',
    brand_norm: '올리브영',
    name: '올리브영 가상시청점',
    category: '가정,생활 > 화장품',
    phone: '02-0000-0002',
    road_address: '서울 중구 가상대로 2',
    lat: 37.5675,
    lng: 126.9788,
  },
  emart: {
    id: 'e2e-emart-1',
    brand_norm: '이마트',
    name: '이마트 가상점',
    category: '가정,생활 > 대형마트',
    phone: null,
    road_address: '서울 종로구 가상로 3',
    lat: 37.588,
    lng: 126.9784,
  },
} satisfies Record<string, ServerPlace>;

/** "특정 장소" 검색 결과(가상) */
export const SEARCH_RESULTS = [
  {
    id: 'e2e-kakao-101',
    name: '가상철물점 본점',
    category: '가정,생활 > 철물점',
    road_address: '서울 중구 가상길 10',
    lat: 37.5671,
    lng: 126.9784,
  },
  {
    id: 'e2e-kakao-102',
    name: '가상철물점 시청점',
    category: '가정,생활 > 철물점',
    road_address: '서울 중구 가상길 20',
    lat: 37.5691,
    lng: 126.9784,
  },
];

const normalize = (s: string) => s.normalize('NFKC').replace(/\s+/g, '').toLowerCase();

/** Supabase Edge Function 가짜. 앱의 EXPO_PUBLIC_SUPABASE_URL 은 같은 출처의 /__supabase 를 가리킨다. */
export class FakeServer {
  places: ServerPlace[] = Object.values(PLACES);
  /** nearby-places 가 실패(HTTP 500)할지 */
  nearbyDown = false;
  /** 서버가 지점을 받지 못한 브랜드(정규화 이름) */
  failedBrands: string[] = [];
  searchResults = SEARCH_RESULTS;
  searchDown = false;
  requestDown = false;
  calls: { fn: string; body: Record<string, unknown> }[] = [];

  callsOf(fn: string) {
    return this.calls.filter((c) => c.fn === fn).map((c) => c.body);
  }

  async install(page: Page) {
    await page.route('**/__supabase/functions/v1/**', (route) => this.handle(route));
  }

  private async handle(route: Route) {
    const fn = new URL(route.request().url()).pathname.split('/').pop() ?? '';
    const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>;
    this.calls.push({ fn, body });
    const json = (status: number, data: unknown) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });

    if (fn === 'nearby-places') {
      if (this.nearbyDown) return json(500, { error: 'down' });
      const asked = ((body.brands as string[]) ?? []).map(normalize);
      return json(200, {
        cell: body.cell,
        places: this.places.filter((p) => asked.includes(p.brand_norm) && !this.failedBrands.includes(p.brand_norm)),
        failed: this.failedBrands.filter((b) => asked.includes(b)),
      });
    }
    if (fn === 'place-search') {
      if (this.searchDown) return json(500, { error: 'down' });
      const q = String(body.query ?? '');
      return json(200, { places: this.searchResults.filter((p) => p.name.includes(q) || p.category.includes(q)) });
    }
    if (fn === 'brand-request') {
      if (this.requestDown) return json(500, { error: 'down' });
      return json(200, { ok: true });
    }
    return json(404, { error: 'unknown' });
  }
}

type PermState = 'granted' | 'denied' | 'undetermined';

export interface OpenOptions {
  /** 온보딩을 마친 상태로 연다(기본 true) */
  onboarded?: boolean;
  /** 위치 권한: always=항상 허용, whileInUse=앱 사용 중, denied=거부, none=아직 묻지 않음(기본 always) */
  location?: 'always' | 'whileInUse' | 'denied' | 'none';
  /** 내 위치(기본 HOME). null이면 위치를 받지 못한 상태 */
  position?: LatLng | null;
  /** 권한 창의 답 */
  answers?: E2EInit['answers'];
  /** 알림 권한(기본: 위치를 이미 물었으면 허용, 아니면 아직 묻지 않음) */
  notifications?: PermState;
  photo?: E2EInit['photo'];
  /** 미리 넣어 둘 브랜드와 품목 */
  brands?: { name: string; items: string[] }[];
  /** 미리 넣어 둘 설정 */
  settings?: Partial<Settings>;
  /** 열 경로(기본 /) */
  path?: string;
}

const PERMS: Record<NonNullable<OpenOptions['location']>, { foreground: PermState; background: PermState }> = {
  always: { foreground: 'granted', background: 'granted' },
  whileInUse: { foreground: 'granted', background: 'denied' },
  denied: { foreground: 'denied', background: 'denied' },
  none: { foreground: 'undetermined', background: 'undetermined' },
};

/** 테스트 시각: 2026-12-19(토) 낮 12시(한국 시간). 기본 알림 시간대(오전 8시~오후 10시) 안이다 */
export const NOW = new Date('2026-12-19T12:00:00+09:00');

export class PingApp {
  constructor(
    readonly page: Page,
    readonly server: FakeServer,
  ) {}

  /** 앱을 연다. 데이터를 넣을 때는 한 번 열어 넣은 뒤 다시 연다(저장소는 브라우저 OPFS에 남는다). */
  async open(o: OpenOptions = {}) {
    const location = o.location ?? 'always';
    const perms = PERMS[location];
    const init: E2EInit = {
      perms: { ...perms, notifications: o.notifications ?? (location === 'none' ? 'undetermined' : 'granted') },
      answers: o.answers,
      position: o.position === undefined ? HOME : o.position,
      photo: o.photo,
    };
    await this.page.addInitScript((v) => {
      (window as unknown as { __PING_E2E__: unknown }).__PING_E2E__ = v;
      // Chromium 에 navigator.connection 이 있으면 NetInfo(웹)는 그 change 이벤트만 듣는데,
      // Playwright 의 오프라인 전환은 online/offline 이벤트만 보낸다. 없애서 online/offline 을 듣게 한다.
      Object.defineProperty(Navigator.prototype, 'connection', { get: () => undefined, configurable: true });
    }, init);

    const onboarded = o.onboarded ?? true;
    if (onboarded || o.brands?.length || o.settings) {
      // 탭 화면은 위치를 따라가며 서버를 부르므로, 데이터는 탭이 없는 약관 화면에서 넣는다.
      await this.page.goto('/terms/service');
      await this.waitForBridge();
      await this.page.evaluate(
        ({ onboarded, brands, settings, now }) => {
          const repo = window.__ping.repo();
          if (onboarded) repo.setSetting('onboarded', true);
          const set = repo.setSetting as (key: string, value: unknown) => void;
          for (const [k, v] of Object.entries(settings ?? {})) set(k, v);
          for (const b of brands ?? [])
            repo.addBrandWithItems(
              b.name,
              b.items.map((name) => ({ name })),
              now,
            );
        },
        // 미리 넣는 품목은 1분 전에 만든 것으로 한다. 저장소는 품목마다 now+순번 시각을 쓰므로,
        // 지금(NOW) 만든 것으로 넣으면 지금 띄운 알림보다 늦게 만든 품목이 되어 "샀어요"가 건너뛴다.
        { onboarded, brands: o.brands, settings: o.settings, now: NOW.getTime() - 60_000 },
      );
    }
    await this.page.goto(o.path ?? '/');
    await this.waitForBridge();
  }

  /** 가짜 모듈 연결(window.__ping)과 SQLite 웹 워커가 준비될 때까지 기다린다 */
  async waitForBridge() {
    await this.page.waitForFunction(() => {
      try {
        window.__ping.repo().getSettings();
        return true;
      } catch {
        return false;
      }
    });
  }

  /** 앱 저장소에서 값을 읽거나 바꾼다. 바꾼 뒤에는 화면이 다시 읽는다. */
  async repo<T, A = undefined>(fn: (repo: ReturnType<Window['__ping']['repo']>, arg: A) => T, arg?: A): Promise<T> {
    const src = fn.toString();
    return this.page.evaluate(
      ({ src, arg }) => {
        // eslint-disable-next-line no-new-func
        const f = new Function(`return (${src})`)();
        const out = f(window.__ping.repo(), arg);
        window.__ping.refresh();
        return out;
      },
      { src, arg },
    ) as Promise<T>;
  }

  // ── 화면 요소 ──
  // 하단 탭·스택은 지난 화면도 그려 둔 채 inert 로 막아 둔다. 지금 화면에서 보이는 요소만 고른다.
  active(l: Locator) {
    return l.filter({ visible: true }).and(this.page.locator(':not([inert] *)'));
  }
  button(name: string | RegExp) {
    return this.active(this.page.getByRole('button', { name, exact: typeof name === 'string' ? true : undefined }));
  }
  checkbox(name: string | RegExp) {
    return this.active(this.page.getByRole('checkbox', { name, exact: typeof name === 'string' ? true : undefined }));
  }
  text(t: string | RegExp) {
    return this.active(this.page.getByText(t, { exact: typeof t === 'string' ? true : undefined }));
  }
  heading(name: string) {
    return this.active(this.page.getByRole('heading', { name, exact: true }));
  }
  /** 하단 탭 */
  tab(name: '지도' | '목록' | '알림' | '설정') {
    return this.page.getByRole('tab', { name });
  }
  /**
   * 하단 탭을 누르고 전환이 끝날 때까지 기다린다. 막 떠난 탭 화면은 잠깐 inert 가 붙기 전이라
   * 두 화면의 같은 버튼(예: + 버튼)이 함께 잡힐 수 있다.
   */
  async goTab(name: '지도' | '목록' | '알림' | '설정') {
    await this.tab(name).click();
    await expect(this.tab(name)).toHaveAttribute('aria-selected', 'true');
    await expect(this.active(this.page.getByRole('button', { name: '현위치로 이동' }))).toHaveCount(
      name === '지도' ? 1 : 0,
    );
  }
  toast(t: string | RegExp) {
    return this.text(t);
  }
  dialog(title: string) {
    return this.page.getByRole('alertdialog', { name: title });
  }
  /** 지도 빈 곳을 누른다(펼친 시트가 가운데를 덮어도 누를 수 있게 합성 클릭으로) */
  async tapMapEmpty() {
    await this.page.getByRole('button', { name: '지도 빈 곳' }).dispatchEvent('click');
  }
  pin(caption: string | RegExp) {
    return this.page.getByRole('button', { name: typeof caption === 'string' ? `지도 핀 ${caption}` : caption });
  }

  /** 지도 탭에서 등록 화면을 연다(빈 지도면 "사야 할 것 적기", 아니면 + 버튼) */
  async openRegister() {
    await this.goTab('지도');
    await this.page.getByRole('button', { name: /^사야 할 것 (적기|추가)$/ }).first().click();
    await expect(this.heading('사야 할 것 추가')).toBeVisible();
  }

  brandInput() {
    return this.page.getByPlaceholder('예: 다이소, 철물점');
  }

  /** 등록 화면에서 브랜드와 품목을 적고 저장한다 */
  async register(brand: string, items: string[]) {
    await this.openRegister();
    await this.brandInput().fill(brand);
    for (let i = 0; i < items.length; i++) {
      if (i > 0) await this.button('품목 추가').click();
      await this.page.getByLabel(`품목 ${i + 1}`, { exact: true }).fill(items[i]);
    }
    await this.button('저장').click();
    await expect(this.heading('사야 할 것 추가')).toHaveCount(0);
  }

  /** 저장소의 브랜드 목록(이름·품목·체크 여부) */
  async brands() {
    return this.repo((r) =>
      r.listBrands().map((b) => ({
        name: b.name,
        done: b.allDoneAt != null,
        items: b.items.map((i) => ({ name: i.name, checked: i.checkedAt != null, photo: i.photoUri != null })),
      })),
    );
  }

  /** OS 가 지오펜스 진입(또는 이탈) 이벤트를 보낸 것처럼 한다 */
  async enter(placeId: string, enter = true) {
    await this.page.evaluate(([id, e]) => window.__ping.fireGeofence(id as string, e as boolean), [placeId, enter]);
  }

  /** 띄운 OS 알림 */
  async notifications() {
    return this.page.evaluate(() => window.__ping.scheduled);
  }

  /** 등록한 지오펜스 지역 이름 */
  async regions() {
    return this.page.evaluate(() => window.__ping.geofence.regions.map((r) => r.identifier));
  }
}

declare global {
  interface Window {
    __ping: import('../web-mocks/state').PingBridge;
  }
}

export const test = base.extend<{ server: FakeServer; app: PingApp }>({
  server: async ({ page }, use) => {
    const server = new FakeServer();
    await server.install(page);
    await use(server);
  },
  app: async ({ page, server }, use) => {
    await page.clock.setFixedTime(NOW);
    await use(new PingApp(page, server));
  },
});
