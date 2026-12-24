import NetInfo from '@react-native-community/netinfo';
import * as Location from 'expo-location';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { getRepo } from '@/db';
import { countArrival, noteOpened, type Opened } from '@/geofence/arrival';
import { track } from '@/metrics';
import { notificationPermission } from '@/notify';
import { useLocationStore } from '@/store/location';
import { dataChanged } from '@/store/actions';
import { useUi } from '@/store/ui';

// 앱이 켜져 있으면 10m 이상 움직일 때마다 내 위치를 갱신한다(spec.md §5-4).
// timeInterval은 Android에서만 듣는다. iOS는 MIN_MOVE_M(CLLocationManager.distanceFilter)로만 걸러진다.
const INTERVAL_MS = 5000;
// 이만큼 움직였을 때만 콜백이 온다. 첫 위치는 거리와 상관없이 온다(OS 동작).
const MIN_MOVE_M = 10;

/** 위치 권한을 다시 읽어 저장소에 넣는다. 앞쪽(foreground) 허용 여부를 돌려준다. */
export async function readPerms() {
  const [fg, bg] = await Promise.all([
    Location.getForegroundPermissionsAsync(),
    Location.getBackgroundPermissionsAsync(),
  ]);
  if (bg.granted) track(getRepo(), 'location_always');
  useLocationStore.getState().setPerms({
    foreground: fg.granted ? 'granted' : 'denied',
    background: bg.granted ? 'granted' : 'denied',
  });
  return fg.granted;
}

/** 탭 화면이 떠 있는 동안 위치를 따라가고, 처음 위치를 얻거나 앱으로 돌아오면 지점·지오펜스를 맞춘다. */
export function useLocationTracking() {
  useEffect(() => {
    let sub: Location.LocationSubscription | undefined;
    let cancelled = false;
    let synced = false;
    let starting = false;
    let opened: Opened | null = null;

    // 알림 성공률 집계 준비. 권한 조회로 위치 추적을 기다리게 하지 않는다. OS가 백그라운드에서 깨운 것은 연 것이 아니다
    const markOpened = () => {
      opened = AppState.currentState === 'active' ? noteOpened(Date.now(), notificationPermission()) : null;
    };

    const start = async () => {
      // 앱이 빠르게 오가도 구독은 하나만
      if (starting || sub) return;
      starting = true;
      try {
        if (!(await readPerms()) || cancelled || sub) return;
        sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, timeInterval: INTERVAL_MS, distanceInterval: MIN_MOVE_M },
          (pos) => {
            useLocationStore.getState().setMe({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
            if (!synced) {
              synced = true;
              if (opened && useLocationStore.getState().background === 'granted')
                countArrival({ ...pos.coords, timestamp: pos.timestamp }, opened, {
                  repo: getRepo(),
                  now: () => new Date(),
                });
              dataChanged();
            }
          },
        );
        if (cancelled || AppState.currentState === 'background') {
          sub.remove();
          sub = undefined;
        }
      } catch {
        // 위치 서비스가 꺼져 있으면 기다린다.
      } finally {
        starting = false;
      }
    };
    const stop = () => {
      sub?.remove();
      sub = undefined;
    };

    markOpened();
    start();
    // 인터넷이 다시 연결되면 지점을 다시 불러온다(spec.md §5-12)
    let wasOnline = true;
    const netSub = NetInfo.addEventListener((n) => {
      const online = n.isConnected !== false && n.isInternetReachable !== false;
      if (online && !wasOnline) dataChanged();
      wasOnline = online;
    });
    const appSub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        synced = false;
        markOpened();
        // 백그라운드 작업이 남긴 알림 기록 등을 다시 읽는다
        useUi.getState().bumpData();
        start();
      } else {
        stop();
      }
    });
    return () => {
      cancelled = true;
      stop();
      appSub.remove();
      netSub();
    };
  }, []);
}
