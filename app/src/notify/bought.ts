// 도착 알림의 "샀어요" 버튼 처리. 네이티브를 부르지 않아서 테스트할 수 있다.
import type { NotificationResponse } from 'expo-notifications';

import type { Repo } from '@/db/repo';

// 카테고리 식별자에는 ':'와 '-'를 쓰지 않는다(expo-notifications 문서).
export const ARRIVAL_CATEGORY = 'arrival';
export const BOUGHT_ACTION = 'bought';

/** "샀어요"를 누른 응답이면 알림에 실린 브랜드(정규화 이름)를, 아니면 null을 돌려준다. */
export function boughtBrandNormsFrom(response: NotificationResponse | null | undefined): string[] | null {
  if (response?.actionIdentifier !== BOUGHT_ACTION) return null;
  const data = response.notification.request.content.data as { kind?: string; brandNorms?: unknown } | undefined;
  if (data?.kind !== 'arrival' || !Array.isArray(data.brandNorms)) return [];
  return data.brandNorms.filter((n): n is string => typeof n === 'string');
}

/** 알림에 실린 브랜드의 남은 품목을 모두 체크한다. 이미 지워진 브랜드는 건너뛴다. 체크한 브랜드 수를 돌려준다. */
export function checkBoughtBrands(
  repo: Pick<Repo, 'listBrands' | 'checkAllItems'>,
  brandNorms: readonly string[],
  now: number,
): number {
  const ids = repo
    .listBrands()
    .filter((b) => brandNorms.includes(b.normName))
    .map((b) => b.id);
  for (const id of ids) repo.checkAllItems(id, now);
  return ids.length;
}
