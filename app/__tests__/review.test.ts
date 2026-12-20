import * as StoreReview from 'expo-store-review';
import { AppState } from 'react-native';

import {
  EMPTY_REVIEW_STATE,
  parseReviewState,
  recordDone,
  REVIEW_COOLDOWN_MS,
  REVIEW_MIN_AGE_MS,
  shouldAskReview,
} from '@/review/policy';
import {
  noteAllBought,
  noteAllBoughtInVisit,
  requestReviewAfterNavigation,
  requestReviewOnce,
  REVIEW_SETTLE_MS,
} from '@/review/request';

import { memoryRepo } from './helpers/memoryDb';

jest.mock('expo-store-review', () => ({
  isAvailableAsync: jest.fn(),
  requestReview: jest.fn(),
}));
const isAvailable = StoreReview.isAvailableAsync as jest.Mock;
const requestReview = StoreReview.requestReview as jest.Mock;

const T = 1_765_000_000_000;
const DAY = 24 * 60 * 60 * 1000;
const active = () => true;
const at = (t: number) => () => t;

/** 기준을 넘긴 상태(두 번째 "모두 샀어요", 첫 번째에서 4일 뒤)의 저장소 */
function eligibleRepo() {
  const repo = memoryRepo();
  noteAllBought(repo, T);
  noteAllBought(repo, T + 4 * DAY);
  return repo;
}

describe('리뷰 요청 기준', () => {
  it('처음 "모두 샀어요"에는 묻지 않는다', () => {
    expect(shouldAskReview(recordDone(EMPTY_REVIEW_STATE, T), T)).toBe(false);
  });

  it('두 번째라도 첫 번째에서 3일이 안 지났으면 묻지 않는다', () => {
    const s = recordDone(recordDone(EMPTY_REVIEW_STATE, T), T + DAY);
    expect(shouldAskReview(s, T + REVIEW_MIN_AGE_MS - 1)).toBe(false);
    expect(shouldAskReview(s, T + REVIEW_MIN_AGE_MS)).toBe(true);
  });

  it('한 번 물은 뒤 183일 동안은 다시 묻지 않는다', () => {
    const s = { firstDoneAt: T, doneCount: 5, askedAt: T + 10 * DAY };
    expect(shouldAskReview(s, T + 10 * DAY + REVIEW_COOLDOWN_MS - 1)).toBe(false);
    expect(shouldAskReview(s, T + 10 * DAY + REVIEW_COOLDOWN_MS)).toBe(true);
  });

  it('어느 365일 구간에서도 최대 2번만 요청한다(iOS 한도 3번보다 적게)', () => {
    // 매일 "모두 샀어요"를 누르는 사람에게 2년 동안 몇 번 묻는지 따라가 본다
    let s = recordDone(EMPTY_REVIEW_STATE, T);
    const asked: number[] = [];
    for (let day = 1; day <= 730; day++) {
      const now = T + day * DAY;
      s = recordDone(s, now);
      if (shouldAskReview(s, now)) {
        asked.push(now);
        s = { ...s, askedAt: now };
      }
    }
    expect(asked.length).toBeGreaterThan(0);
    for (const start of asked) {
      expect(asked.filter((t) => t >= start && t < start + 365 * DAY).length).toBeLessThanOrEqual(2);
    }
  });

  it('기기 시계가 되돌아가 askedAt이 미래면 묻지 않는다', () => {
    expect(shouldAskReview({ firstDoneAt: T - 30 * DAY, doneCount: 3, askedAt: T + DAY }, T)).toBe(false);
  });

  it('저장된 값이 깨졌으면 빈 상태로 읽는다', () => {
    expect(parseReviewState(null)).toEqual(EMPTY_REVIEW_STATE);
    expect(parseReviewState('{oops')).toEqual(EMPTY_REVIEW_STATE);
    expect(parseReviewState('{"doneCount":"x","askedAt":"y"}')).toEqual(EMPTY_REVIEW_STATE);
  });
});

describe('리뷰 요청 저장·호출', () => {
  beforeEach(() => {
    isAvailable.mockReset().mockResolvedValue(true);
    requestReview.mockReset().mockResolvedValue(undefined);
  });

  it('"모두 샀어요" 횟수가 쌓이고, 기준을 넘은 때만 true', () => {
    const repo = memoryRepo();
    expect(noteAllBought(repo, T)).toBe(false);
    expect(noteAllBought(repo, T + DAY)).toBe(false);
    expect(noteAllBought(repo, T + 4 * DAY)).toBe(true);
    expect(repo.getReviewState()).toEqual({ firstDoneAt: T, doneCount: 3, askedAt: null });
  });

  it('요청하면 물어본 시각을 기록해, 바로 다음에는 묻지 않는다', async () => {
    const repo = memoryRepo();
    noteAllBought(repo, T);
    expect(noteAllBought(repo, T + 4 * DAY)).toBe(true);
    await expect(requestReviewOnce(repo, at(T + 4 * DAY), active)).resolves.toBe(true);
    expect(requestReview).toHaveBeenCalledTimes(1);
    expect(repo.getReviewState().askedAt).toBe(T + 4 * DAY);
    expect(noteAllBought(repo, T + 5 * DAY)).toBe(false);
  });

  it('리뷰 창을 쓸 수 없는 환경(웹·TestFlight)에서는 요청도 기록도 하지 않는다', async () => {
    isAvailable.mockResolvedValue(false);
    const repo = eligibleRepo();
    await expect(requestReviewOnce(repo, at(T + 4 * DAY), active)).resolves.toBe(false);
    expect(requestReview).not.toHaveBeenCalled();
    expect(repo.getReviewState().askedAt).toBeNull();
  });

  it('요청이 실패해도 오류를 던지지 않는다', async () => {
    requestReview.mockRejectedValue(new Error('ERR_STORE_REVIEW_FAILED'));
    await expect(requestReviewOnce(eligibleRepo(), at(T + 4 * DAY), active)).resolves.toBe(false);
  });

  it('기록이 실패해도 오류를 던지지 않고 묻지 않는다', () => {
    const repo = memoryRepo();
    jest.spyOn(repo, 'recordReviewDone').mockImplementation(() => {
      throw new Error('SQLITE_FULL');
    });
    expect(noteAllBought(repo, T)).toBe(false);
  });

  it('"내 데이터 모두 지우기" 뒤에도 기록이 남는다', () => {
    const repo = memoryRepo();
    noteAllBought(repo, T);
    noteAllBought(repo, T + 4 * DAY);
    expect(repo.claimReviewAsk(T + 4 * DAY)).toBe(true);
    repo.wipeUserData();
    expect(repo.getReviewState()).toEqual({ firstDoneAt: T, doneCount: 2, askedAt: T + 4 * DAY });
  });

  it('기준을 넘지 않았으면 물어봄을 기록하지 않는다', () => {
    const repo = memoryRepo();
    noteAllBought(repo, T);
    expect(repo.claimReviewAsk(T + 4 * DAY)).toBe(false);
    expect(repo.getReviewState().askedAt).toBeNull();
  });

  it('겹친 요청 두 개가 함께 기준을 넘었어도 리뷰 창은 한 번만 요청한다', async () => {
    const repo = eligibleRepo();
    const now = at(T + 4 * DAY);
    const results = await Promise.all([requestReviewOnce(repo, now, active), requestReviewOnce(repo, now, active)]);
    expect(results.sort()).toEqual([false, true]);
    expect(requestReview).toHaveBeenCalledTimes(1);
    expect(repo.getReviewState().askedAt).toBe(T + 4 * DAY);
  });

  it('앱이 화면 앞에 없으면 요청도 기록도 하지 않는다', async () => {
    const repo = eligibleRepo();
    await expect(requestReviewOnce(repo, at(T + 4 * DAY), () => false)).resolves.toBe(false);
    expect(isAvailable).not.toHaveBeenCalled();
    expect(requestReview).not.toHaveBeenCalled();
    expect(repo.getReviewState().askedAt).toBeNull();
  });

  it('확인하는 사이 앱이 내려가면 기록하지 않는다', async () => {
    const repo = eligibleRepo();
    let fg = true;
    isAvailable.mockImplementation(async () => {
      fg = false;
      return true;
    });
    await expect(requestReviewOnce(repo, at(T + 4 * DAY), () => fg)).resolves.toBe(false);
    expect(requestReview).not.toHaveBeenCalled();
    expect(repo.getReviewState().askedAt).toBeNull();
  });

  it('화면 전환이 끝날 만큼 기다린 뒤에 요청한다', async () => {
    jest.useFakeTimers();
    // 테스트 환경의 AppState는 값이 없으므로 화면 앞(active)으로 둔다
    const state = AppState as { currentState: unknown };
    const prev = state.currentState;
    state.currentState = 'active';
    try {
      const repo = eligibleRepo();
      requestReviewAfterNavigation(repo);
      jest.advanceTimersByTime(REVIEW_SETTLE_MS - 1);
      expect(isAvailable).not.toHaveBeenCalled();
      jest.advanceTimersByTime(1);
      expect(isAvailable).toHaveBeenCalledTimes(1);
    } finally {
      state.currentState = prev;
      jest.useRealTimers();
    }
  });
});

describe('도착 화면 "모두 샀어요" 세기', () => {
  it('실제로 체크된 품목이 없으면 세지 않는다', () => {
    const repo = memoryRepo();
    noteAllBoughtInVisit(repo, { counted: false }, 0, T);
    expect(repo.getReviewState().doneCount).toBe(0);
  });

  it('한 방문에서 체크를 풀었다 다시 눌러도 한 번만 센다', () => {
    const repo = memoryRepo();
    const visit = { counted: false };
    noteAllBoughtInVisit(repo, visit, 3, T);
    noteAllBoughtInVisit(repo, visit, 1, T + 1000);
    expect(repo.getReviewState().doneCount).toBe(1);
    // 다른 방문(새 도착 화면)은 따로 센다
    expect(noteAllBoughtInVisit(repo, { counted: false }, 2, T + 4 * DAY)).toBe(true);
    expect(repo.getReviewState().doneCount).toBe(2);
  });
});
