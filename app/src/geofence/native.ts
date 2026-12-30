// 지오펜스 네이티브 연결. defineTask는 앱 진입 시 가장 먼저 실행돼야 하므로 _layout.tsx 맨 위에서 import 한다.
import * as Location from 'expo-location';
import { LocationGeofencingEventType } from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { track } from '@/analytics';
import { getRepo } from '@/db';
import { SHOW_TRIAL_TOOLS } from '@/lib/flags';
import { distanceM, type LatLng } from '@/lib/geo';
import { createSerialQueue } from '@/lib/serial';
import { notificationPermission, presentArrival } from '@/notify';
import { fetchNearby } from '@/places/api';

import { deliverArrival } from './deliver';
import { handleRegionEvent, nearbyOnRegister, refreshRegions, type RefreshOutcome, updatePlaceCache } from './engine';
import { placeIdFromRegion, REFRESH_ID, type Region } from './select';
import { logTrial, trialLogGeneration } from './trialLog';

export const GEOFENCE_TASK = 'ping-geofence';

type GeofenceTaskData = { eventType: LocationGeofencingEventType; region: Location.LocationRegion };

async function currentPosition(): Promise<{ pos: LatLng; fixAt: number } | null> {
  try {
    const last = await Location.getLastKnownPositionAsync({ maxAge: 2 * 60 * 1000 });
    const pos = last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    return { pos: { latitude: pos.coords.latitude, longitude: pos.coords.longitude }, fixAt: pos.timestamp };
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

/** 시험판 기록: OS에 어떤 매장의 감시를 요청했는지. regions가 null이면 요청하지 않았거나 실패한 것이다. */
function logSync(
  startedIn: number,
  why: { event?: string; waitMs: number; fixAgeMs?: number },
  status: string,
  regions: Region[] | null,
  source?: string,
) {
  logTrial(() => {
    const repo = getRepo();
    const { radiusM, cooldown } = repo.getSettings();
    const places = regions?.flatMap((r) => {
      const id = placeIdFromRegion(r.identifier);
      return id ? [{ id, name: repo.getPlace(id)?.name ?? '' }] : [];
    });
    const inside = regions?.length ? repo.getSuppressedEnters().placeIds : [];
    return { t: 'sync', at: Date.now(), ...why, status, source, radiusM, cooldown, places: places ?? null, inside };
  }, startedIn);
}

const placeOf = (regionId: string | undefined) => {
  const placeId = placeIdFromRegion(regionId);
  return placeId ? getRepo().getPlace(placeId) : null;
};

/** 시험판 기록: 매장까지의 거리. 새로 측정하지 않고 OS가 이미 아는 위치만 읽는다. */
async function logDistance(id: string, regionId: string | undefined, receivedAt: number, generation: number) {
  if (!SHOW_TRIAL_TOOLS || generation !== trialLogGeneration()) return;
  const pos = await Location.getLastKnownPositionAsync().catch(() => null);
  logTrial(() => {
    const place = placeOf(regionId);
    if (!pos || !place) return null;
    return {
      t: 'distance',
      id,
      at: Date.now(),
      place: place.name,
      distanceM: Math.round(distanceM(pos.coords, { latitude: place.lat, longitude: place.lng })),
      accuracyM: pos.coords.accuracy == null ? null : Math.round(pos.coords.accuracy),
      fixDelayMs: Math.round(pos.timestamp - receivedAt),
    };
  }, generation);
}

// 앱 실행마다 다른 값. OS가 앱을 새로 깨웠는지 로그에서 알 수 있고 id가 겹치지 않는다.
const SESSION = Math.random().toString(36).slice(2, 8);
let eventSeq = 0;

let chain: Promise<unknown> = Promise.resolve();

// 재조회 영역 이탈로 시작하는 재등록은 30초에 2번까지. iOS는 재등록 직후 실제로 벗어나지 않았어도 이탈을 다시 보낼 때가
// 있어, 제한이 없으면 이탈과 재등록이 서로를 부른다(2026-12-24 실측 2시간 20분에 2,386번). 두 번째는 앞 재등록이
// 오래된 위치로 끝났을 때를 위한 것이다. 창을 60초로 늘리면 빠르게 이동할 때의 진짜 이탈(실측 최소 간격 54초)을 버린다.
// ponytail: 메모리에만 둔다. 폭주는 앱 실행 한 번 안에서만 이어졌다. 실행이 자주 바뀌며 반복되면 저장한다.
const EXIT_SYNC_WINDOW_MS = 30_000;
const EXIT_SYNC_MAX = 2;
let exitSyncs: number[] = [];

function takeExitSync(now: number): boolean {
  // 시계가 뒤로 바뀌면 앞의 기록이 미래가 된다. 절댓값으로 비교해 그동안 계속 막히지 않게 한다.
  exitSyncs = exitSyncs.filter((t) => Math.abs(now - t) < EXIT_SYNC_WINDOW_MS);
  if (exitSyncs.length >= EXIT_SYNC_MAX) return false;
  exitSyncs.push(now);
  return true;
}

// iOS는 같은 진입 이벤트를 거의 동시에 여러 번 보낼 때가 있다. 한꺼번에 처리하면 모두 재알림 간격 검사를
// 통과해 같은 알림이 겹쳐 뜬다. 하나씩 처리해 앞 알림의 기록을 본 뒤 다음 이벤트를 검사한다.
const regionEvents = createSerialQueue();

/**
 * 지역을 다시 등록한다. 등록·삭제·체크 완료·그만 알리기·설정 변경·재조회 영역 이탈 때 부른다.
 * 동시에 여러 번 불려도 순서대로 하나씩 돈다. event는 이 재등록을 시작한 이탈 이벤트의 id다(시험판 기록용).
 */
export type SyncOutcome =
  | { status: 'no_location' }
  // error: 위치·지점은 얻었지만 OS에 지역을 등록하지 못했다. 위치가 있으니 등록 토스트는 띄울 수 있다.
  | { status: 'error'; me: LatLng }
  // me: 동기화에 실제로 쓴 위치. 스토어에 위치가 없으면 currentPosition()으로 구한 값이다.
  | ((RefreshOutcome | { status: 'no_background'; source: 'server' | 'cache'; failedBrands: string[] }) & {
      me: LatLng;
    });

export function syncGeofences(me?: LatLng, event?: string): Promise<SyncOutcome> {
  const startedIn = trialLogGeneration();
  const calledAt = Date.now();
  const why: { event?: string; waitMs: number; fixAgeMs?: number } = { event, waitMs: 0 };
  const sync = async (): Promise<SyncOutcome> => {
    why.waitMs = Date.now() - calledAt;
    const fg = await Location.getForegroundPermissionsAsync();
    if (!fg.granted) {
      logSync(startedIn, why, 'no_location', []);
      return { status: 'no_location' };
    }
    const found = me ? null : await currentPosition();
    if (found) why.fixAgeMs = Math.round(Date.now() - found.fixAt);
    const pos = me ?? found?.pos;
    if (!pos) {
      logSync(startedIn, why, 'no_position', null);
      return { status: 'no_location' };
    }
    const bg = await Location.getBackgroundPermissionsAsync();
    if (!bg.granted) {
      // "항상 허용"이 없으면 지도에 보일 지점만 받고 감시는 하지 않는다.
      const r = await updatePlaceCache(pos, { repo: getRepo(), now: () => new Date(), fetchNearby });
      const stopped = await stopGeofencing().then(
        () => true,
        () => false,
      );
      logSync(startedIn, why, 'no_background', stopped ? [] : null, r.source);
      return { status: 'no_background', source: r.source, failedBrands: r.failedBrands, me: pos };
    }
    // OS 지역 등록·해제 실패만 error로 돌려준다. 저장소 오류 같은 나머지는 그대로 던진다.
    let nativeFailed = false;
    let requested: Region[] = [];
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
        startGeofencing: native(async (regions: Region[]) => {
          await startGeofencing(regions);
          requested = regions;
        }),
        stopGeofencing: native(stopGeofencing),
      });
      logSync(startedIn, why, r.status, requested, r.status === 'ok' ? r.source : undefined);
      return { ...r, me: pos };
    } catch (e) {
      if (!nativeFailed) throw e;
      logSync(startedIn, why, 'error', null);
      return { status: 'error', me: pos };
    }
  };
  const run = () =>
    sync().catch((e) => {
      logSync(startedIn, why, 'failed', null);
      throw e;
    });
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
  const run = () => stopGeofencing().catch(() => {});
  const next = chain.then(run, run);
  chain = next.catch(() => {});
  return next;
}

if (!TaskManager.isTaskDefined(GEOFENCE_TASK)) {
  TaskManager.defineTask<GeofenceTaskData>(GEOFENCE_TASK, async ({ data, error }) => {
    if (error || !data) {
      logTrial(() => ({ t: 'task_error', at: Date.now(), message: error?.message ?? 'no data' }));
      return;
    }
    const enter = data.eventType === LocationGeofencingEventType.Enter;
    const regionId = data.region.identifier;
    const receivedAt = Date.now();
    // 기다리기 전에 센다. 처리할 때 세면 앞 재등록이 막힌 동안 온 이탈이 한꺼번에 몰린다.
    const maySync = regionId === REFRESH_ID && !enter && takeExitSync(receivedAt);
    const id = `${SESSION}-${++eventSeq}`;
    const generation = trialLogGeneration();
    logTrial(() => ({ t: 'event', id, at: receivedAt, region: regionId ?? '', enter }));
    let result = { outcome: 'failed', at: receivedAt };
    const done = (outcome: string) => {
      result = { outcome, at: Date.now() };
    };
    const outcome = await regionEvents(async () => {
      // 권한을 먼저 확인한다. 알림 내용을 만든 뒤 기다리면, 그 사이 브랜드를 지우거나 품목을 체크해도 예전 내용이 알림으로 뜬다.
      const granted = (await notificationPermission().catch(() => 'denied')) === 'granted';
      const o = handleRegionEvent(regionId, enter, { repo: getRepo(), now: () => new Date() });
      if (o.kind !== 'notify') {
        done(o.kind === 'ignored' ? o.reason : maySync ? 'refresh' : 'refresh_limited');
        return o;
      }
      // 알림을 실제로 띄운 경우에만, 그 사이 데이터를 지우지 않았으면 재알림 간격·내역을 남긴다(deliver.ts).
      done(await deliverArrival(o, { repo: getRepo(), granted, present: presentArrival, track }));
      return o;
    });
    // 결과는 줄(regionEvents) 밖에서 쓴다. 기록이 다음 이벤트의 알림을 늦추지 않게 한다.
    logTrial(
      () => ({ t: 'result', id, at: result.at, place: placeOf(regionId)?.name, outcome: result.outcome }),
      generation,
    );
    if (enter) await logDistance(id, regionId, receivedAt, generation);
    if (outcome.kind === 'refresh' && maySync) {
      // [미확인] iOS 백그라운드 시간 안에 서버 호출이 끝나는지. 실패하면 캐시로 등록된다.
      await syncGeofences(undefined, id).catch(() => {});
    }
  });
}
