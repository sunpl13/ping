// 지오펜스 네이티브 연결. defineTask는 앱 진입 시 가장 먼저 실행돼야 하므로 _layout.tsx 맨 위에서 import 한다.
import * as Location from 'expo-location';
import { LocationGeofencingEventType } from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { getRepo } from '@/db';
import type { LatLng } from '@/lib/geo';
import { notificationPermission, presentArrival } from '@/notify';
import { fetchNearby } from '@/places/api';

import { handleRegionEvent, refreshRegions, type RefreshOutcome, updatePlaceCache } from './engine';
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
export type SyncOutcome =
  | RefreshOutcome
  | { status: 'no_location' }
  | { status: 'no_background'; source: 'server' | 'cache'; failedBrands: string[] };

export function syncGeofences(me?: LatLng): Promise<SyncOutcome> {
  const run = async (): Promise<SyncOutcome> => {
    const fg = await Location.getForegroundPermissionsAsync();
    if (!fg.granted) return { status: 'no_location' };
    const pos = me ?? (await currentPosition());
    if (!pos) return { status: 'no_location' };
    const bg = await Location.getBackgroundPermissionsAsync();
    if (!bg.granted) {
      // "항상 허용"이 없으면 지도에 보일 지점만 받고 감시는 하지 않는다.
      const r = await updatePlaceCache(pos, { repo: getRepo(), now: () => new Date(), fetchNearby });
      await stopGeofencing().catch(() => {});
      return { status: 'no_background', source: r.source, failedBrands: r.failedBrands };
    }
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

/** 진행 중인 동기화가 끝난 뒤에 멈춘다(데이터 지우기 직후 다시 등록되는 것을 막음). */
export function stopAllGeofences(): Promise<void> {
  const run = () => stopGeofencing().catch(() => {});
  const next = chain.then(run, run);
  chain = next.catch(() => {});
  return next;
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
