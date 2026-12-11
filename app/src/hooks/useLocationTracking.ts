import * as Location from 'expo-location';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useLocationStore } from '@/store/location';
import { dataChanged } from '@/store/actions';

// 앱이 켜져 있으면 내 위치를 5초마다 갱신한다(spec.md §5-4).
const INTERVAL_MS = 5000;

async function readPerms() {
  const [fg, bg] = await Promise.all([
    Location.getForegroundPermissionsAsync(),
    Location.getBackgroundPermissionsAsync(),
  ]);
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

    const start = async () => {
      try {
        if (!(await readPerms()) || cancelled || sub) return;
        sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, timeInterval: INTERVAL_MS, distanceInterval: 0 },
          (pos) => {
            useLocationStore.getState().setMe({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
            if (!synced) {
              synced = true;
              dataChanged();
            }
          },
        );
        if (cancelled) {
          sub.remove();
          sub = undefined;
        }
      } catch {
        // 위치 서비스가 꺼져 있으면 기다린다.
      }
    };
    const stop = () => {
      sub?.remove();
      sub = undefined;
    };

    start();
    const appSub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        synced = false;
        start();
      } else {
        stop();
      }
    });
    return () => {
      cancelled = true;
      stop();
      appSub.remove();
    };
  }, []);
}
