// 지오펜스 작업(native.ts)이 알림을 OS에 넘기는 순서.
import { memoryRepo } from './helpers/memoryDb';

type Task = (b: { data: unknown; error: null }) => Promise<void>;
const at = new Date(2026, 11, 24, 12, 0).getTime();
const place = { id: 'd1', brandNorm: '다이소', name: '다이소 가상점', category: null, phone: null, roadAddress: null };

const mockRepo = memoryRepo();
const mockPermission = jest.fn(async () => 'granted');
const mockPresent = jest.fn(async () => {});
let mockTask!: Task;
jest.mock('@/db', () => ({ getRepo: () => mockRepo }));
jest.mock('@/places/api', () => ({}));
jest.mock('@/lib/flags', () => ({ SHOW_TRIAL_TOOLS: false }));
jest.mock('expo-file-system', () => ({}));
jest.mock('@/notify', () => ({
  notificationPermission: () => mockPermission(),
  presentArrival: () => mockPresent(),
}));
jest.mock('expo-location', () => ({ LocationGeofencingEventType: { Enter: 1, Exit: 2 } }));
jest.mock('expo-task-manager', () => ({
  isTaskDefined: () => false,
  defineTask: (_n: string, fn: Task) => (mockTask = fn),
}));

const enter = () => mockTask({ data: { eventType: 1, region: { identifier: 'place:d1' } }, error: null });

beforeAll(() => {
  jest.useFakeTimers({ now: at, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  require('@/geofence/native');
});
afterAll(() => jest.useRealTimers());
beforeEach(() => {
  mockPresent.mockClear();
  mockRepo.wipeUserData();
  mockRepo.addBrandWithItems('다이소', [{ name: '건전지' }], at - 1000);
  mockRepo.replacePlaces(['다이소'], [{ ...place, lat: 37.5, lng: 127 }], at);
});

it('권한을 확인하는 사이 모두 지우면 알림을 띄우지 않는다', async () => {
  mockPermission.mockImplementationOnce(async () => {
    mockRepo.wipeUserData();
    return 'granted';
  });
  await enter();
  expect(mockPresent).not.toHaveBeenCalled();
});

it('권한을 확인하는 사이 그 브랜드만 지워도 알림을 띄우지 않는다', async () => {
  mockPermission.mockImplementationOnce(async () => {
    mockRepo.deleteBrands([mockRepo.activeBrands()[0].id]);
    return 'granted';
  });
  await enter();
  expect(mockPresent).not.toHaveBeenCalled();
  expect(mockRepo.eventCounts()).toEqual([]);
});

it('권한이 없으면 띄우지 않고 내역에도 남기지 않는다', async () => {
  mockPermission.mockResolvedValueOnce('denied');
  await enter();
  expect(mockPresent).not.toHaveBeenCalled();
  expect(mockRepo.listAlerts(at)).toEqual([]);
});

it('권한이 있으면 띄우고 내역에 남긴다', async () => {
  await enter();
  expect(mockPresent).toHaveBeenCalledTimes(1);
  expect(mockRepo.listAlerts(at)).toHaveLength(1);
});
