// 앱 안 리뷰 요청 기준(docs/marketing/README.md 4-1의 2번).
// "귀찮게 하지 않는다"를 지키려고 처음 쓰는 사람에게는 묻지 않고, 한 번 물은 뒤에는 오래 다시 묻지 않는다.
// iOS는 창이 실제로 떴는지 앱에 알려 주지 않으므로 "요청을 보낸 때"를 "물어본 때"로 친다.

const DAY_MS = 24 * 60 * 60 * 1000;

/** "모두 샀어요"를 이만큼 눌러야 묻는다. 한 번은 우연일 수 있고, 두 번째면 앱이 실제로 도움이 된 것이다 */
export const REVIEW_MIN_DONE = 2;
/** 처음 "모두 샀어요"를 누른 뒤 이만큼 지나야 묻는다. 설치 당일 시험 삼아 눌러 보는 경우를 거른다 */
export const REVIEW_MIN_AGE_MS = 3 * DAY_MS;
/**
 * 한 번 물은 뒤 다시 묻기까지. 어느 365일 구간을 잡아도 최대 2번만 요청해 iOS 한도(3번)보다 적게 쓴다.
 * 180일이면 0·180·360일째에 3번이 되므로 365/2보다 긴 183일로 둔다.
 */
export const REVIEW_COOLDOWN_MS = 183 * DAY_MS;

export interface ReviewState {
  /** 처음 "모두 샀어요"를 누른 시각 */
  firstDoneAt: number | null;
  /** "모두 샀어요"를 누른 횟수(실제로 다 산 브랜드가 생긴 경우만) */
  doneCount: number;
  /** 마지막으로 리뷰 창을 요청한 시각 */
  askedAt: number | null;
}

export const EMPTY_REVIEW_STATE: ReviewState = { firstDoneAt: null, doneCount: 0, askedAt: null };

/** 저장된 JSON을 읽는다. 깨졌거나 없으면 빈 상태 */
export function parseReviewState(raw: string | null | undefined): ReviewState {
  if (!raw) return EMPTY_REVIEW_STATE;
  try {
    const v = JSON.parse(raw) as Partial<Record<keyof ReviewState, unknown>>;
    const time = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
    const count = typeof v.doneCount === 'number' && Number.isFinite(v.doneCount) ? Math.max(0, v.doneCount) : 0;
    return { firstDoneAt: time(v.firstDoneAt), doneCount: count, askedAt: time(v.askedAt) };
  } catch {
    return EMPTY_REVIEW_STATE;
  }
}

/** "모두 샀어요" 한 번을 반영한다 */
export function recordDone(s: ReviewState, now: number): ReviewState {
  return { ...s, firstDoneAt: s.firstDoneAt ?? now, doneCount: s.doneCount + 1 };
}

/** 지금 리뷰 창을 요청해도 되는지 */
export function shouldAskReview(s: ReviewState, now: number): boolean {
  if (s.doneCount < REVIEW_MIN_DONE || s.firstDoneAt == null) return false;
  if (now - s.firstDoneAt < REVIEW_MIN_AGE_MS) return false;
  // 기기 시계를 되돌려 askedAt이 미래가 된 경우도 "최근에 물었다"로 본다
  if (s.askedAt != null && now - s.askedAt < REVIEW_COOLDOWN_MS) return false;
  return true;
}
