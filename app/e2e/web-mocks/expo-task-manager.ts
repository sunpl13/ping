// E2E 웹 빌드 전용 expo-task-manager 가짜. 정의한 작업을 기억해 window.__ping.fireGeofence가 부를 수 있게 한다.
import { e2e } from './state';

export function defineTask(name: string, fn: (body: { data?: unknown; error?: unknown }) => unknown) {
  e2e.tasks.set(name, fn);
}
export function isTaskDefined(name: string) {
  return e2e.tasks.has(name);
}
export async function getRegisteredTasksAsync() {
  return e2e.geofence.started
    ? [{ taskName: 'ping-geofence', options: { regions: e2e.geofence.regions } }]
    : [];
}
