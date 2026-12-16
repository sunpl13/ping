// 도착 알림의 "샀어요" 버튼 응답 해석. 네이티브를 부르지 않아서 테스트할 수 있다.
import type { NotificationResponse } from 'expo-notifications';

// 카테고리 식별자에는 ':'와 '-'를 쓰지 않는다(expo-notifications 문서).
export const ARRIVAL_CATEGORY = 'arrival';
export const BOUGHT_ACTION = 'bought';

export interface BoughtAction {
  /** 띄운 알림 하나를 가리킨다. 같은 응답이 여러 번 와도 한 번만 처리하는 데 쓴다 */
  key: string;
  brandIds: number[];
  brandNorms: string[];
  /** 알림을 띄운 시각. 그 뒤에 추가한 품목은 체크하지 않는다 */
  firedAt: number;
}

type Data = Record<string, unknown>;
const isArrival = (v: unknown): v is Data => typeof v === 'object' && v !== null && (v as Data).kind === 'arrival';

// 응답 리스너·훅은 data를 객체로 주지만, 안드로이드 백그라운드 작업은 가공 전 응답을 받아서
// data가 JSON 문자열(content.dataString)에만 있다(expo-notifications NotificationSerializer.java).
function arrivalData(content: { data?: unknown; dataString?: unknown }): Data | null {
  if (isArrival(content.data)) return content.data;
  if (typeof content.dataString !== 'string') return null;
  try {
    const v: unknown = JSON.parse(content.dataString);
    return isArrival(v) ? v : null;
  } catch {
    return null;
  }
}

/** "샀어요"를 누른 응답이고 도착 알림 data가 온전하면 처리할 내용을, 아니면 null을 돌려준다. */
export function boughtActionFrom(response: NotificationResponse | null | undefined): BoughtAction | null {
  if (response?.actionIdentifier !== BOUGHT_ACTION) return null;
  const { identifier, content } = response.notification.request;
  const d = arrivalData(content as { data?: unknown; dataString?: unknown });
  if (!d || !Array.isArray(d.brandIds) || !Array.isArray(d.brandNorms) || typeof d.firedAt !== 'number') return null;
  return {
    key: `${identifier}@${d.firedAt}`,
    brandIds: d.brandIds.filter((x): x is number => typeof x === 'number'),
    brandNorms: d.brandNorms.filter((x): x is string => typeof x === 'string'),
    firedAt: d.firedAt,
  };
}
