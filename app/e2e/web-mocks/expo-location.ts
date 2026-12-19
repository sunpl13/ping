// E2E 웹 빌드 전용 expo-location 가짜. 권한 답과 내 위치는 state.ts(window.__PING_E2E__, window.__ping)로 정한다.
import { e2e } from './state';

export enum Accuracy {
  Lowest = 1,
  Low = 2,
  Balanced = 3,
  High = 4,
  Highest = 5,
  BestForNavigation = 6,
}

export enum LocationGeofencingEventType {
  Enter = 1,
  Exit = 2,
}

export type LocationRegion = { identifier?: string; latitude: number; longitude: number; radius: number };
export type LocationSubscription = { remove: () => void };

const perm = (s: string) => ({ status: s, granted: s === 'granted', canAskAgain: s !== 'denied', expires: 'never' });

export async function getForegroundPermissionsAsync() {
  return perm(e2e.perms.foreground);
}
export async function getBackgroundPermissionsAsync() {
  return perm(e2e.perms.background);
}
export async function requestForegroundPermissionsAsync() {
  if (e2e.perms.foreground === 'undetermined') e2e.perms.foreground = e2e.config().answers?.foreground ?? 'granted';
  return perm(e2e.perms.foreground);
}
export async function requestBackgroundPermissionsAsync() {
  if (e2e.perms.background === 'undetermined') e2e.perms.background = e2e.config().answers?.background ?? 'granted';
  return perm(e2e.perms.background);
}

const toLocation = (p: { latitude: number; longitude: number }) => ({
  coords: { ...p, accuracy: 10, altitude: 0, altitudeAccuracy: 0, heading: 0, speed: 0 },
  timestamp: Date.now(),
});

export async function getLastKnownPositionAsync() {
  return e2e.position ? toLocation(e2e.position) : null;
}
export async function getCurrentPositionAsync() {
  if (!e2e.position) throw new Error('위치를 얻지 못했어요');
  return toLocation(e2e.position);
}

export async function watchPositionAsync(
  _opts: unknown,
  cb: (l: ReturnType<typeof toLocation>) => void,
): Promise<LocationSubscription> {
  const listener = (p: { latitude: number; longitude: number }) => cb(toLocation(p));
  e2e.positionListeners.add(listener);
  if (e2e.position) {
    const first = e2e.position;
    setTimeout(() => listener(first), 0);
  }
  return { remove: () => e2e.positionListeners.delete(listener) };
}

export async function startGeofencingAsync(_task: string, regions: LocationRegion[]) {
  e2e.geofence = {
    started: true,
    regions: regions.map((r) => ({ identifier: r.identifier ?? '', radius: r.radius })),
  };
}
export async function stopGeofencingAsync() {
  e2e.geofence = { started: false, regions: [] };
}
export async function hasStartedGeofencingAsync() {
  return e2e.geofence.started;
}
