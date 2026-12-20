import * as StoreReview from 'expo-store-review';

import type { Repo } from '@/db/repo';

import { shouldAskReview } from './policy';

/**
 * "모두 샀어요"를 누른 뒤 호출한다. 횟수를 기록하고, 기준을 넘으면 스토어 리뷰 창을 요청할지 돌려준다.
 * 창 요청은 화면이 정리된 뒤 requestReviewOnce로 따로 한다.
 */
export function noteAllBought(repo: Repo, now: number): boolean {
  try {
    return shouldAskReview(repo.recordReviewDone(now), now);
  } catch {
    // 기록이 실패해도 "모두 샀어요" 처리(안내·화면 갱신)는 계속돼야 한다
    return false;
  }
}

/**
 * 스토어 리뷰 창을 요청한다. iOS는 1년 3번 한도 안에서 시스템이 띄울지 정하고, 떴는지 알려 주지 않는다.
 * 그래서 요청을 보낸 시점을 "물어봄"으로 기록한다. 웹·TestFlight처럼 쓸 수 없는 환경에서는 기록하지 않는다.
 */
export async function requestReviewOnce(repo: Repo, now: number): Promise<boolean> {
  try {
    if (!(await StoreReview.isAvailableAsync())) return false;
    repo.markReviewAsked(now);
    await StoreReview.requestReview();
    return true;
  } catch {
    // 리뷰 창은 부가 기능이다. 실패해도 사용자 흐름을 막지 않는다
    return false;
  }
}
