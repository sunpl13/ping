// 지오펜스 네이티브 연결. defineTask는 앱 진입 시 가장 먼저 실행돼야 하므로 _layout.tsx 맨 위에서 import 한다.
import * as Location from 'expo-location';
import { LocationGeofencingEventType } from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { getRepo } from '@/db';
import type { LatLng } from '@/lib/geo';
import { notificationPermission, presentArrival } from '@/notify';
import { fetchNearby } from '@/places/api';

import { handleRegionEvent, refreshRegions, type RefreshOutcome } from './engine';
import type { Region } from './select';

export const GEOFENCE_TASK = 'ping-geofence';

type GeofenceTaskData = { eventType: LocationGeofencingEventType; region: Location.LocationRegion };

async function currentPosition(): Promise<LatLng | null> {
  try {
    const last = await Location.getLastKnownPositionAsync({ maxAge: 2 * 60 * 1000 });
    const pos = last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    return { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
  } catch {
    return null;
  }
}

async function startGeofencing(regions: Region[]) {
  await Location.startGeofencingAsync(GEOFENCE_TASK, regions);
}

async function stopGeofencing() {
  if (await Location.hasStartedGeofencingAsync(GEOFENCE_TASK).catch(() => false)) {
    await Location.stopGeofencingAsync(GEOFENCE_TASK);
  }
}

let chain: Promise<unknown> = Promise.resolve();

/**
 * 지역을 다시 등록한다. 등록·삭제·체크 완료·그만 알리기·설정 변경·재조회 영역 이탈 때 부른다.
 * 동시에 여러 번 불려도 순서대로 하나씩 돈다.
 */
export function syncGeofences(me?: LatLng): Promise<RefreshOutcome | { status: 'no_permission' | 'no_location' }> {
  const run = async () => {
    const bg = await Location.getBackgroundPermissionsAsync();
    if (!bg.granted) return { status: 'no_permission' as const };
    const pos = me ?? (await currentPosition());
    if (!pos) return { status: 'no_location' as const };
    return refreshRegions(pos, {
      repo: getRepo(),
      now: () => new Date(),
      fetchNearby: (p, brands) => fetchNearby(p, brands),
      startGeofencing,
      stopGeofencing,
    });
  };
  const next = chain.then(run, run);
  chain = next.catch(() => {});
  return next;
}

export async function stopAllGeofences() {
  await stopGeofencing().catch(() => {});
}

if (!TaskManager.isTaskDefined(GEOFENCE_TASK)) {
  TaskManager.defineTask<GeofenceTaskData>(GEOFENCE_TASK, async ({ data, error }) => {
    if (error || !data) return;
    const enter = data.eventType === LocationGeofencingEventType.Enter;
    const outcome = handleRegionEvent(data.region.identifier, enter, { repo: getRepo(), now: () => new Date() });
    if (outcome.kind === 'notify') {
      // 알림을 실제로 띄운 경우에만 재알림 간격·내역을 남긴다.
      if ((await notificationPermission().catch(() => 'denied')) !== 'granted') return;
      try {
        await presentArrival(outcome.payload);
        outcome.commit();
      } catch {
        // 띄우지 못하면 기록하지 않는다. 다음 진입 때 다시 시도한다.
      }
    } else if (outcome.kind === 'refresh') {
      // [미확인] iOS 백그라운드 시간 안에 서버 호출이 끝나는지. 실패하면 캐시로 등록된다.
      await syncGeofences().catch(() => {});
    }
  });
}
