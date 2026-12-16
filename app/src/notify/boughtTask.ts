// "샀어요" 버튼을 눌렀을 때 실제로 체크하는 곳. 안드로이드 백그라운드 작업도 여기서 정의하므로
// 앱 진입점(index.ts)에서 라우트보다 먼저 import 한다.
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';

import { getRepo } from '@/db';
import { dataChanged } from '@/store/actions';

import { boughtActionFrom } from './bought';

export const BOUGHT_TASK = 'ping-notification-response';

/**
 * "샀어요" 응답이면 체크하고 지오펜스를 다시 맞춘 뒤 알림을 지운다. 끝날 때 풀리는 Promise를, 아니면 null을 돌려준다.
 * 같은 알림의 응답은 저장소가 한 번만 처리한다(작업과 리스너가 함께 받거나 effect가 다시 돌 때).
 */
export function handleBoughtResponse(
  response: Notifications.NotificationResponse | null | undefined,
): Promise<void> | null {
  const action = boughtActionFrom(response);
  if (!response || !action) return null;
  getRepo().checkBoughtItems(action, Date.now());
  return Promise.all([
    dataChanged(),
    Notifications.dismissNotificationAsync(response.notification.request.identifier).catch(() => {}),
    Notifications.clearLastNotificationResponseAsync().catch(() => {}),
  ]).then(() => {});
}

// 안드로이드는 앱이 백그라운드·종료 상태여도 알림 버튼을 누르면 이 작업이 돈다(expo-notifications registerTaskAsync 문서).
// iOS는 문서에 그런 경로가 없어서 버튼이 앱을 열고 _layout.tsx의 응답 처리로 체크한다.
if (Platform.OS === 'android' && !TaskManager.isTaskDefined(BOUGHT_TASK)) {
  TaskManager.defineTask<Notifications.NotificationTaskPayload>(BOUGHT_TASK, async ({ data }) => {
    // 작업은 이 함수가 끝나면 종료를 알리므로 동기화·알림 지우기를 기다린다.
    if (data && 'actionIdentifier' in data) await handleBoughtResponse(data);
  });
  Notifications.registerTaskAsync(BOUGHT_TASK).catch(() => {});
}
