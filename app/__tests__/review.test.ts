import * as StoreReview from 'expo-store-review';

import {
  EMPTY_REVIEW_STATE,
  parseReviewState,
  recordDone,
  REVIEW_COOLDOWN_MS,
  REVIEW_MIN_AGE_MS,
  shouldAskReview,
} from '@/review/policy';
import { noteAllBought, requestReviewOnce } from '@/review/request';

import { memoryRepo } from './helpers/memoryDb';

jest.mock('expo-store-review', () => ({
  isAvailableAsync: jest.fn(),
  requestReview: jest.fn(),
}));
const isAvailable = StoreReview.isAvailableAsync as jest.Mock;
const requestReview = StoreReview.requestReview as jest.Mock;

const T = 1_765_000_000_000;
const DAY = 24 * 60 * 60 * 1000;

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
    await expect(requestReviewOnce(repo, T + 4 * DAY)).resolves.toBe(true);
    expect(requestReview).toHaveBeenCalledTimes(1);
    expect(repo.getReviewState().askedAt).toBe(T + 4 * DAY);
    expect(noteAllBought(repo, T + 5 * DAY)).toBe(false);
  });

  it('리뷰 창을 쓸 수 없는 환경(웹·TestFlight)에서는 요청도 기록도 하지 않는다', async () => {
    isAvailable.mockResolvedValue(false);
    const repo = memoryRepo();
    await expect(requestReviewOnce(repo, T)).resolves.toBe(false);
    expect(requestReview).not.toHaveBeenCalled();
    expect(repo.getReviewState().askedAt).toBeNull();
  });

  it('요청이 실패해도 오류를 던지지 않는다', async () => {
    requestReview.mockRejectedValue(new Error('ERR_STORE_REVIEW_FAILED'));
    await expect(requestReviewOnce(memoryRepo(), T)).resolves.toBe(false);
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
    repo.markReviewAsked(T + DAY);
    repo.wipeUserData();
    expect(repo.getReviewState()).toEqual({ firstDoneAt: T, doneCount: 1, askedAt: T + DAY });
  });
});
