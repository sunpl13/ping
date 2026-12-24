// 지오펜스 네이티브 연결. defineTask는 앱 진입 시 가장 먼저 실행돼야 하므로 _layout.tsx 맨 위에서 import 한다.
import * as Location from 'expo-location';
import { LocationGeofencingEventType } from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { getRepo } from '@/db';
import type { LatLng } from '@/lib/geo';
import { createSerialQueue } from '@/lib/serial';
import { notificationPermission, presentArrival } from '@/notify';
import { fetchNearby } from '@/places/api';

import { handleRegionEvent, nearbyOnRegister, refreshRegions, type RefreshOutcome, updatePlaceCache } from './engine';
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

// iOS는 같은 진입 이벤트를 거의 동시에 여러 번 보낼 때가 있다. 한꺼번에 처리하면 모두 재알림 간격 검사를
// 통과해 같은 알림이 겹쳐 뜬다. 하나씩 처리해 앞 알림의 기록을 본 뒤 다음 이벤트를 검사한다.
const regionEvents = createSerialQueue();

/**
 * 지역을 다시 등록한다. 등록·삭제·체크 완료·그만 알리기·설정 변경·재조회 영역 이탈 때 부른다.
 * 동시에 여러 번 불려도 순서대로 하나씩 돈다.
 */
export type SyncOutcome =
  | { status: 'no_location' }
  // error: 위치·지점은 얻었지만 OS에 지역을 등록하지 못했다. 위치가 있으니 등록 토스트는 띄울 수 있다.
  | { status: 'error'; me: LatLng }
  // me: 동기화에 실제로 쓴 위치. 스토어에 위치가 없으면 currentPosition()으로 구한 값이다.
  | ((RefreshOutcome | { status: 'no_background'; source: 'server' | 'cache'; failedBrands: string[] }) & {
      me: LatLng;
    });

export function syncGeofences(me?: LatLng): Promise<SyncOutcome> {
  const run = async (): Promise<SyncOutcome> => {
    const fg = await Location.getForegroundPermissionsAsync();
    if (!fg.granted) return { status: 'no_location' };
    const pos = me ?? (await currentPosition());
    if (!pos) return { status: 'no_location' };
    const bg = await Location.getBackgroundPermissionsAsync();
    if (!bg.granted) {
      // "항상 허용"이 없으면 지도에 보일 지점만 받고 감시는 하지 않는다.
      getRepo().setWatched(null);
      const r = await updatePlaceCache(pos, { repo: getRepo(), now: () => new Date(), fetchNearby });
      await stopGeofencing().catch(() => {});
      return { status: 'no_background', source: r.source, failedBrands: r.failedBrands, me: pos };
    }
    // OS 지역 등록·해제 실패만 error로 돌려준다. 저장소 오류 같은 나머지는 그대로 던진다.
    let nativeFailed = false;
    const native =
      <A extends unknown[]>(fn: (...a: A) => Promise<void>) =>
      (...a: A) =>
        fn(...a).catch((e) => {
          nativeFailed = true;
          throw e;
        });
    try {
      const r = await refreshRegions(pos, {
        repo: getRepo(),
        now: () => new Date(),
        fetchNearby: (p, brands) => fetchNearby(p, brands),
        startGeofencing: native(startGeofencing),
        stopGeofencing: native(stopGeofencing),
      });
      return { ...r, me: pos };
    } catch (e) {
      if (!nativeFailed) throw e;
      return { status: 'error', me: pos };
    }
  };
  const next = chain.then(run, run);
  chain = next.catch(() => {});
  return next;
}

/**
 * 등록 직후 토스트로 알릴 지점(engine.ts nearbyOnRegister). 진입 이벤트와 같은 줄에 세운다.
 * 처리 중인 진입 이벤트가 알림을 띄우는 사이에 토스트가 끼어들면 같은 브랜드를 두 번 알리기 때문이다.
 */
export function nearbyOnRegisterQueued(me: LatLng, brandNorm: string) {
  return regionEvents(async () => nearbyOnRegister(me, brandNorm, { repo: getRepo(), now: () => new Date() }));
}

/** 진행 중인 동기화가 끝난 뒤에 멈춘다(데이터 지우기 직후 다시 등록되는 것을 막음). */
export function stopAllGeofences(): Promise<void> {
  const run = async () => {
    await stopGeofencing().catch(() => {});
    // 앞서 기다리던 등록이 지운 매장을 다시 적었을 수 있다
    getRepo().setWatched(null);
  };
  const next = chain.then(run, run);
  chain = next.catch(() => {});
  return next;
}

if (!TaskManager.isTaskDefined(GEOFENCE_TASK)) {
  TaskManager.defineTask<GeofenceTaskData>(GEOFENCE_TASK, async ({ data, error }) => {
    if (error || !data) return;
    const enter = data.eventType === LocationGeofencingEventType.Enter;
    const outcome = await regionEvents(async () => {
      const o = handleRegionEvent(data.region.identifier, enter, { repo: getRepo(), now: () => new Date() });
      if (o.kind !== 'notify') return o;
      // 알림을 실제로 띄운 경우에만 재알림 간격·내역을 남긴다.
      if ((await notificationPermission().catch(() => 'denied')) !== 'granted') return o;
      try {
        await presentArrival(o.payload);
        o.commit();
      } catch {
        // 띄우지 못하면 기록하지 않는다. 다음 진입 때 다시 시도한다.
      }
      return o;
    });
    if (outcome.kind === 'refresh') {
      // [미확인] iOS 백그라운드 시간 안에 서버 호출이 끝나는지. 실패하면 캐시로 등록된다.
      await syncGeofences().catch(() => {});
    }
  });
}
