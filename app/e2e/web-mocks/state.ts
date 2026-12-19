// E2E 웹 빌드 전용. 가짜 네이티브 모듈이 함께 쓰는 상태와, 테스트가 page.evaluate로 부르는 window.__ping.
// 시작 값은 테스트가 addInitScript로 넣는 window.__PING_E2E__ 에서 읽는다(e2e/support/fixtures.ts).
import type { Repo } from '../../src/db/repo';

type Perm = 'granted' | 'denied';
type PermState = Perm | 'undetermined';

export interface E2EInit {
  /** 앱을 열 때의 권한 상태. 기본은 아직 묻지 않음 */
  perms?: { foreground?: PermState; background?: PermState; notifications?: PermState };
  /** 권한 창이 뜨면 사용자가 고를 답. 기본은 허용 */
  answers?: { foreground?: Perm; background?: Perm; notifications?: Perm };
  /** 내 위치. 없으면 위치를 받지 못한 상태 */
  position?: { latitude: number; longitude: number } | null;
  /** 사진 고르기 결과 */
  photo?: 'ok' | 'cancel' | 'denied';
}

type Listener = () => void;

const init = (): E2EInit => ((globalThis as { __PING_E2E__?: E2EInit }).__PING_E2E__ ?? {}) as E2EInit;

export const e2e = {
  perms: {
    foreground: init().perms?.foreground ?? ('undetermined' as PermState),
    background: init().perms?.background ?? ('undetermined' as PermState),
  },
  notifications: init().perms?.notifications ?? ('undetermined' as PermState),
  position: init().position ?? null,
  positionListeners: new Set<(p: { latitude: number; longitude: number }) => void>(),
  geofence: { started: false, regions: [] as { identifier: string; radius: number }[] },
  tasks: new Map<string, (body: { data?: unknown; error?: unknown }) => Promise<unknown> | unknown>(),
  scheduled: [] as { identifier?: string; content: { title?: string; body?: string; data?: unknown } }[],
  notificationHandler: null as null | {
    handleNotification: (n: unknown) => Promise<unknown>;
  },
  lastResponse: null as unknown,
  responseListeners: new Set<Listener>(),
  clipboard: '',
  config: init,
};

function setPosition(latitude: number, longitude: number) {
  e2e.position = { latitude, longitude };
  for (const l of e2e.positionListeners) l(e2e.position);
}

/** 지오펜스 진입·이탈을 OS가 보낸 것처럼 흉내 낸다 */
async function fireGeofence(identifier: string, enter = true) {
  const task = e2e.tasks.get('ping-geofence');
  if (!task) throw new Error('지오펜스 작업이 정의되지 않았어요');
  await task({ data: { eventType: enter ? 1 : 2, region: { identifier } } });
}

/** 알림 본문(또는 버튼)을 누른 것처럼 응답을 만든다 */
function tapNotification(index = -1, actionIdentifier = 'expo.modules.notifications.actions.DEFAULT') {
  const n = e2e.scheduled.at(index);
  if (!n) throw new Error('띄운 알림이 없어요');
  e2e.lastResponse = {
    actionIdentifier,
    notification: { request: { identifier: n.identifier ?? 'n', content: n.content } },
  };
  for (const l of e2e.responseListeners) l();
}

/* eslint-disable @typescript-eslint/no-require-imports */
const bridge = {
  setPosition,
  fireGeofence,
  tapNotification,
  get scheduled() {
    return e2e.scheduled.map((n) => ({ identifier: n.identifier, title: n.content.title, body: n.content.body }));
  },
  /** 가짜 OS가 기억하는 권한 상태 */
  get perms() {
    return { ...e2e.perms, notifications: e2e.notifications };
  },
  get geofence() {
    return e2e.geofence;
  },
  get clipboard() {
    return e2e.clipboard;
  },
  repo: (): Repo => require('../../src/db').getRepo(),
  /** 저장소를 직접 바꾼 뒤 화면을 다시 읽게 한다 */
  refresh: () => require('../../src/store/ui').useUi.getState().bumpData(),
  ui: () => require('../../src/store/ui').useUi.getState(),
};
/* eslint-enable @typescript-eslint/no-require-imports */

(globalThis as { __ping?: typeof bridge }).__ping = bridge;

export type PingBridge = typeof bridge;
