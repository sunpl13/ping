import { NaverMapView, type NaverMapViewRef } from '@mj-studio/react-native-naver-map';
import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/theme';
import { LocateIcon } from '@/ui/icons';

// 앱이 켜져 있을 때 내 위치를 5초마다 갱신한다(spec.md §5-4).
const LOCATION_INTERVAL_MS = 5000;
const SEOUL_CITY_HALL = { latitude: 37.5666, longitude: 126.9784 };

export default function MapScreen() {
  const mapRef = useRef<NaverMapViewRef>(null);
  const insets = useSafeAreaInsets();
  const [me, setMe] = useState<{ latitude: number; longitude: number } | null>(null);

  useEffect(() => {
    let sub: Location.LocationSubscription | undefined;
    let cancelled = false;
    let centered = false;
    (async () => {
      try {
        // 온보딩(단계 4)이 생기기 전까지는 여기서 권한을 묻는다.
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted' || cancelled) return;
        sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, timeInterval: LOCATION_INTERVAL_MS, distanceInterval: 0 },
          (pos) => {
            const next = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
            setMe(next);
            if (!centered) {
              centered = true;
              mapRef.current?.animateCameraTo({ ...next, zoom: 15, duration: 0 });
            }
          },
        );
        if (cancelled) sub.remove();
      } catch {
        // 위치 서비스가 꺼져 있으면 기본 위치(서울시청)에 머문다.
      }
    })();
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, []);

  const goToMe = () => {
    if (!me) return;
    mapRef.current?.animateCameraTo({ ...me, zoom: 15, duration: 300 });
  };

  return (
    <View style={styles.root}>
      <NaverMapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialCamera={{ ...SEOUL_CITY_HALL, zoom: 15 }}
        isNightModeEnabled
        isShowLocationButton={false}
        isShowZoomControls={false}
        locationOverlay={{
          isVisible: me != null,
          position: me ?? undefined,
          circleRadius: 0,
        }}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="현위치로 이동"
        onPress={goToMe}
        style={[styles.locate, { top: insets.top + 12 }]}>
        <LocateIcon color={colors.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  locate: {
    position: 'absolute',
    right: 16,
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
