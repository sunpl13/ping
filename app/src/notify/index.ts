import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { AppState, Platform } from 'react-native';

import type { NotifyPayload } from '@/geofence/engine';
import { useUi } from '@/store/ui';

import { composeToast } from './compose';

export const ARRIVAL_CHANNEL = 'arrival';

let configured = false;

/** 앱을 보고 있을 때는 잠금화면 알림 대신 앱 안 토스트를 띄운다(spec.md §5-6). */
export function configureNotifications() {
  if (configured) return;
  configured = true;
  Notifications.setNotificationHandler({
    handleNotification: async (n) => {
      const data = n.request.content.data as { kind?: string; placeId?: string; toast?: string } | undefined;
      const foreground = AppState.currentState === 'active';
      if (foreground && data?.kind === 'arrival' && data.placeId) {
        useUi.getState().showToast({
          text: data.toast ?? n.request.content.title ?? '',
          actionLabel: '보기',
          href: `/arrival/${data.placeId}`,
          kind: 'info',
        });
        return { shouldShowBanner: false, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false };
      }
      return { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false };
    },
  });
  // 앱이 켜져 있을 때 알림이 오면 알림 탭이 다시 읽도록
  Notifications.addNotificationReceivedListener(() => useUi.getState().bumpData());
  if (Platform.OS === 'android') {
    Notifications.setNotificationChannelAsync(ARRIVAL_CHANNEL, {
      name: '매장 근처 알림',
      importance: AndroidImportance.HIGH,
    }).catch(() => {});
  }
}

/** 같은 브랜드 묶음의 알림은 같은 ID를 써서, 혹시 겹쳐 와도 새 알림이 앞 알림을 대신한다. */
export function arrivalNotificationId(p: Pick<NotifyPayload, 'bundle' | 'data'>): string {
  const norms = p.bundle.map((b) => b.brandNorm).sort();
  return `arrival:${norms.length ? norms.join('|') : p.data.placeId}`;
}

export async function presentArrival(p: NotifyPayload) {
  await Notifications.scheduleNotificationAsync({
    identifier: arrivalNotificationId(p),
    content: {
      title: p.title,
      body: p.body,
      data: { ...p.data, toast: composeToast(p.bundle) },
    },
    trigger: Platform.OS === 'android' ? { channelId: ARRIVAL_CHANNEL } : null,
  });
}

export async function notificationPermission(): Promise<'granted' | 'denied' | 'undetermined'> {
  const s = await Notifications.getPermissionsAsync();
  return s.granted ? 'granted' : s.canAskAgain ? 'undetermined' : 'denied';
}

export async function requestNotificationPermission(): Promise<boolean> {
  const s = await Notifications.requestPermissionsAsync();
  return s.granted;
}

export function arrivalPlaceIdFrom(response: Notifications.NotificationResponse | null | undefined): string | null {
  const data = response?.notification.request.content.data as { kind?: string; placeId?: string } | undefined;
  return data?.kind === 'arrival' && typeof data.placeId === 'string' ? data.placeId : null;
}
