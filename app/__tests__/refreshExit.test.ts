// 재조회 영역 이탈로 시작하는 재등록의 한도(native.ts). 2026-12-24 실측: iOS가 재등록 직후 이탈을 다시 보내
// 2시간 20분 동안 2,386번 재등록했다. 여기서는 등록할 때마다 "이탈, 이탈, 진입"을 돌려주는 가짜 OS로 재현한다.
import { memoryRepo } from './helpers/memoryDb';

type Body = { data: { eventType: number; region: { identifier: string } }; error: null };
const start = new Date(2026, 11, 24, 12, 0).getTime();
const ENTER = 1;
const EXIT = 2;

const mockRepo = memoryRepo();
let mockTask!: (b: Body) => Promise<void>;
let mockOnRegister: () => void = () => {};
let mockFetch: () => Promise<unknown> = async () => ({ places: [], failed: [] });
const mockRegister = jest.fn(async () => mockOnRegister());
const mockLog = jest.fn();

jest.mock('@/db', () => ({ getRepo: () => mockRepo }));
jest.mock('@/places/api', () => ({ fetchNearby: () => mockFetch() }));
jest.mock('@/notify', () => ({ notificationPermission: async () => 'granted', presentArrival: async () => {} }));
jest.mock('@/lib/flags', () => ({ SHOW_TRIAL_TOOLS: true }));
jest.mock('@/geofence/trialLog', () => ({
  logTrial: (make: () => unknown) => mockLog(make()),
  trialLogGeneration: () => 0,
}));
jest.mock('expo-location', () => ({
  LocationGeofencingEventType: { Enter: 1, Exit: 2 },
  getForegroundPermissionsAsync: async () => ({ granted: true }),
  getBackgroundPermissionsAsync: async () => ({ granted: true }),
  getLastKnownPositionAsync: async () => ({
    coords: { latitude: 37.5, longitude: 127, accuracy: 5 },
    timestamp: Date.now() - 4000,
  }),
  startGeofencingAsync: () => mockRegister(),
  hasStartedGeofencingAsync: async () => false,
}));
jest.mock('expo-task-manager', () => ({
  isTaskDefined: () => false,
  defineTask: (_n: string, fn: typeof mockTask) => (mockTask = fn),
}));

let native: typeof import('@/geofence/native');
let running: Promise<void>[] = [];
const refresh = (eventType: number) => {
  running.push(mockTask({ data: { eventType, region: { identifier: 'refresh' } }, error: null }));
};
/** 가짜 OS가 돌려준 이벤트까지 모두 처리될 때까지 기다린다 */
const settle = async () => {
  let seen = -1;
  while (seen !== running.length) {
    seen = running.length;
    await Promise.all(running);
  }
};
const advance = (ms: number) => jest.setSystemTime(Date.now() + ms);
const logs = (t: string) => mockLog.mock.calls.map(([e]) => e).filter((e) => e?.t === t);

beforeAll(() => {
  jest.useFakeTimers({ now: start, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  native = require('@/geofence/native');
  mockRepo.addBrandWithItems('다이소', [{ name: '건전지' }], start);
});
afterAll(() => jest.useRealTimers());
beforeEach(() => {
  advance(60 * 60 * 1000); // 앞 테스트가 쓴 한도를 비운다
  running = [];
  mockRegister.mockClear();
  mockLog.mockClear();
  mockOnRegister = () => {};
  mockFetch = async () => ({ places: [], failed: [] });
});

/** 등록할 때마다 이탈 2번과 진입 1번을 돌려준다. 고치기 전에는 끝나지 않으므로 50번에서 끊는다 */
const echoExits = () => {
  mockOnRegister = () => {
    if (mockRegister.mock.calls.length >= 50) return;
    refresh(EXIT);
    refresh(EXIT);
    refresh(ENTER);
  };
};

it('재등록할 때마다 이탈이 다시 와도 2번에서 멈춘다', async () => {
  echoExits();
  refresh(EXIT);
  await settle();
  expect(mockRegister).toHaveBeenCalledTimes(2);
  expect(logs('result').filter((e) => e.outcome === 'refresh_limited')).toHaveLength(3);
});

it('40초 간격으로 이어지는 이탈은 모두 재등록을 시작한다', async () => {
  echoExits();
  for (let i = 0; i < 3; i++) {
    const before = mockRegister.mock.calls.length;
    refresh(EXIT);
    await settle();
    expect(mockRegister.mock.calls.length).toBe(before + 2);
    advance(40_000);
  }
});

it('앞 재등록이 멈춰 있어도, 30초가 지난 뒤 온 이탈은 받아 두었다가 재등록한다', async () => {
  let release!: () => void;
  const blocked = new Promise<void>((r) => (release = r));
  let entered!: () => void;
  const fetching = new Promise<void>((r) => (entered = r));
  mockFetch = async () => {
    entered();
    await blocked;
    return { places: [], failed: [] };
  };
  refresh(EXIT);
  refresh(EXIT);
  refresh(EXIT); // 한도에 걸려 버려진다. 나중에도 실행되지 않는다
  await fetching; // 첫 재등록이 서버 응답을 기다리며 멈춘 상태
  advance(31_000);
  refresh(EXIT);
  let finished = false;
  running[3].then(() => (finished = true));
  await new Promise<void>((r) => setImmediate(() => r()));
  expect(mockRegister).not.toHaveBeenCalled();
  expect(finished).toBe(false); // 재등록이 끝나야 작업도 끝난다. 먼저 끝나면 OS가 앱을 멈출 수 있다
  release();
  await settle();
  expect(mockRegister).toHaveBeenCalledTimes(3);
});

it('실패한 재등록도 횟수에 넣는다', async () => {
  mockOnRegister = () => {
    throw new Error('os');
  };
  for (let i = 0; i < 3; i++) refresh(EXIT);
  await settle();
  expect(mockRegister).toHaveBeenCalledTimes(2);
});

it('이탈이 아닌 재등록은 제한하지 않고, 이탈의 한도도 쓰지 않는다', async () => {
  for (let i = 0; i < 10; i++) await native.syncGeofences({ latitude: 37.5, longitude: 127 });
  expect(mockRegister).toHaveBeenCalledTimes(10);
  refresh(EXIT);
  await settle();
  expect(mockRegister).toHaveBeenCalledTimes(11);
});

it('휴대폰 시계가 뒤로 바뀌어도 이탈을 계속 막지 않는다', async () => {
  refresh(EXIT);
  refresh(EXIT);
  await settle();
  advance(-60 * 60 * 1000);
  refresh(EXIT);
  await settle();
  expect(mockRegister).toHaveBeenCalledTimes(3);
  advance(60 * 60 * 1000);
});

it('재등록 기록에 시작한 이탈, 기다린 시간, 위치 나이를 남긴다', async () => {
  refresh(EXIT);
  await settle();
  await native.syncGeofences({ latitude: 37.5, longitude: 127 });
  const [byExit, byApp] = logs('sync');
  expect(byExit).toMatchObject({ event: logs('event')[0].id, waitMs: 0, fixAgeMs: 4000 });
  expect(byApp.event).toBeUndefined();
  expect(byApp.fixAgeMs).toBeUndefined();
  expect(JSON.stringify(logs('sync'))).not.toMatch(/37\.5|latitude/);
});
