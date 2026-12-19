// E2E 웹 빌드 전용 expo-notifications 가짜. 띄운 알림은 window.__ping.scheduled 에 쌓이고,
// 앱을 보고 있을 때 오는 알림은 앱이 정한 handleNotification을 그대로 거친다.
import { useSyncExternalStore } from 'react';

import { e2e } from './state';

export const DEFAULT_ACTION_IDENTIFIER = 'expo.modules.notifications.actions.DEFAULT';
export enum AndroidImportance {
  DEFAULT = 3,
  HIGH = 4,
}

export type NotificationResponse = {
  actionIdentifier: string;
  notification: { request: { identifier: string; content: { title?: string; body?: string; data?: unknown } } };
};
export type NotificationTaskPayload = unknown;

const perm = (s: string) => ({ status: s, granted: s === 'granted', canAskAgain: s !== 'denied' });

export function setNotificationHandler(h: typeof e2e.notificationHandler) {
  e2e.notificationHandler = h;
}
const received = new Set<() => void>();
export function addNotificationReceivedListener(fn: () => void) {
  received.add(fn);
  return { remove: () => received.delete(fn) };
}
export async function setNotificationCategoryAsync() {
  return null;
}
export async function setNotificationChannelAsync() {
  return null;
}
export async function registerTaskAsync() {}
export async function getPermissionsAsync() {
  return perm(e2e.notifications);
}
export async function requestPermissionsAsync() {
  if (e2e.notifications === 'undetermined') e2e.notifications = e2e.config().answers?.notifications ?? 'granted';
  return perm(e2e.notifications);
}
export async function scheduleNotificationAsync(req: {
  identifier?: string;
  content: { title?: string; body?: string; data?: unknown };
}) {
  e2e.scheduled.push(req);
  const n = { request: { identifier: req.identifier, content: req.content }, date: Date.now() };
  await e2e.notificationHandler?.handleNotification(n);
  for (const fn of received) fn();
  return req.identifier ?? 'n';
}
export async function dismissNotificationAsync() {}
export async function clearLastNotificationResponseAsync() {
  e2e.lastResponse = null;
  for (const l of e2e.responseListeners) l();
}

const subscribe = (l: () => void) => {
  e2e.responseListeners.add(l);
  return () => e2e.responseListeners.delete(l);
};
export function useLastNotificationResponse() {
  return useSyncExternalStore(subscribe, () => e2e.lastResponse as NotificationResponse | null);
}
