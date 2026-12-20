import * as StoreReview from 'expo-store-review';
import { AppState } from 'react-native';

import type { Repo } from '@/db/repo';

import { shouldAskReview } from './policy';

/**
 * 화면을 닫고 이만큼 기다린 뒤 리뷰 창을 요청한다. 뒤로 가기 애니메이션(보통 0.3~0.5초)이 끝난 다음에 뜨도록
 * 넉넉히 잡는다.
 */
export const REVIEW_SETTLE_MS = 800;

/** 앱이 화면 앞에 나와 있는지. 백그라운드·전환 중(inactive)이면 리뷰 창을 요청하지 않는다 */
const appIsActive = () => AppState.currentState === 'active';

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

/** 도착 화면 한 번 방문의 기록. 화면마다 하나씩 만든다 */
export interface AllBoughtVisit {
  counted: boolean;
}

/**
 * 도착 화면에서 "모두 샀어요"를 눌렀을 때 호출한다. changedRows는 이번에 실제로 체크된 품목 수(checkAllItems의 반환값).
 * 바뀐 품목이 없거나(이미 처리된 누름) 이번 방문에서 이미 셌으면 세지 않고 false를 돌려준다.
 * 체크를 풀었다가 다시 "모두 샀어요"를 눌러도 한 방문은 한 번으로 친다.
 */
export function noteAllBoughtInVisit(repo: Repo, visit: AllBoughtVisit, changedRows: number, now: number): boolean {
  if (changedRows <= 0 || visit.counted) return false;
  visit.counted = true;
  return noteAllBought(repo, now);
}

/**
 * 스토어 리뷰 창을 요청한다. iOS는 1년 3번 한도 안에서 시스템이 띄울지 정하고, 떴는지 알려 주지 않는다.
 * 그래서 요청을 보낸 시점을 "물어봄"으로 기록한다. 웹·TestFlight처럼 쓸 수 없는 환경이나,
 * 앱이 화면 앞에 있지 않을 때는 요청도 기록도 하지 않는다.
 * 기다리는 사이 다른 요청이 먼저 물었을 수 있으므로, 기록 직전에 기준을 다시 확인해 한 번만 요청한다.
 */
export async function requestReviewOnce(
  repo: Repo,
  now: () => number = Date.now,
  isActive: () => boolean = appIsActive,
): Promise<boolean> {
  try {
    if (!isActive()) return false;
    if (!(await StoreReview.isAvailableAsync())) return false;
    // await 사이에 앱이 내려갔거나 다른 요청이 먼저 물었으면 그만둔다
    if (!isActive() || !repo.claimReviewAsk(now())) return false;
    await StoreReview.requestReview();
    return true;
  } catch {
    // 리뷰 창은 부가 기능이다. 실패해도 사용자 흐름을 막지 않는다
    return false;
  }
}

/**
 * 화면을 닫은 뒤 전환이 끝날 때까지 기다렸다가 리뷰 창을 요청한다.
 * 화면이 먼저 사라져도 타이머는 남아야 하므로 화면 밖(모듈)에서 건다.
 */
export function requestReviewAfterNavigation(repo: Repo, delayMs: number = REVIEW_SETTLE_MS): void {
  setTimeout(() => {
    void requestReviewOnce(repo);
  }, delayMs);
}
