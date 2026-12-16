// "샀어요" 버튼을 눌렀을 때 실제로 체크하는 곳. 안드로이드 백그라운드 작업도 여기서 정의하므로
// 앱 진입점(index.ts)에서 라우트보다 먼저 import 한다.
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { getRepo } from '@/db';
import { dataChanged } from '@/store/actions';

import { boughtBrandNormsFrom, checkBoughtBrands } from './bought';

export const BOUGHT_TASK = 'ping-notification-response';

/** "샀어요" 응답이면 체크하고 알림을 지운 뒤 true. 같은 응답이 두 번 와도 남은 품목만 체크하므로 결과는 같다. */
export function handleBoughtResponse(response: Notifications.NotificationResponse | null | undefined): boolean {
  const norms = boughtBrandNormsFrom(response);
  if (!response || !norms) return false;
  checkBoughtBrands(getRepo(), norms, Date.now());
  dataChanged();
  Notifications.dismissNotificationAsync(response.notification.request.identifier).catch(() => {});
  Notifications.clearLastNotificationResponseAsync().catch(() => {});
  return true;
}

// 안드로이드는 앱이 백그라운드·종료 상태여도 알림 버튼을 누르면 이 작업이 돈다(expo-notifications registerTaskAsync 문서).
// iOS는 문서에 그런 경로가 없어서 버튼이 앱을 열고 _layout.tsx의 응답 처리로 체크한다.
if (Platform.OS === 'android' && !TaskManager.isTaskDefined(BOUGHT_TASK)) {
  TaskManager.defineTask<Notifications.NotificationTaskPayload>(BOUGHT_TASK, async ({ data }) => {
    if (data && 'actionIdentifier' in data) handleBoughtResponse(data);
  });
  Notifications.registerTaskAsync(BOUGHT_TASK).catch(() => {});
}
