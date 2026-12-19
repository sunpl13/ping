import { NaverMapCircleOverlay, NaverMapView, type NaverMapViewRef } from '@mj-studio/react-native-naver-map';
import { useIsFocused } from 'expo-router';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { type LayoutChangeEvent, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';

import { RADIUS_STEPS, type RadiusM } from '@/lib/settings';
import { useLocationStore } from '@/store/location';
import { colors, fonts, radius } from '@/theme';
import { haptic } from '@/ui/motion';
import { Text } from '@/ui/text';

const SEOUL_CITY_HALL = { latitude: 37.5666, longitude: 126.9784 };
const MAP_H = 168;
// 가장 큰 반경(300m) 원이 지도 높이 안에 여유 있게 들어가는 배율. 배율을 고정해야 반경끼리 크기가 비교된다.
const MAP_ZOOM = 14.8;
const THUMB = 28;

/** 반경별 안내 문구. 걸음은 1분에 80m로 본다. */
export function radiusHint(r: RadiusM): string {
  if (r <= 100) return '매장이 거의 보이는 거리예요.';
  return `걸어서 ${Math.max(2, Math.round(r / 80))}분쯤 되는 거리예요. 조금 일찍 알려 드려요.`;
}

/**
 * 알림 반경: 내 위치를 가운데 둔 작은 지도 위의 원 + 100~300m, 50m 단위 슬라이더.
 * 끄는 동안에는 원만 바뀌고, 손을 뗄 때 한 번 저장한다(저장마다 지오펜스를 다시 등록하므로).
 */
export function RadiusPicker({ value, onCommit }: { value: RadiusM; onCommit: (r: RadiusM) => void }) {
  // 지도 가운데는 설정 탭에 들어올 때와 첫 위치를 받았을 때만 최신 위치로 옮긴다.
  // 위치가 바뀔 때마다 옮기면 미리보기가 계속 흔들리고 다시 그려진다.
  const mapRef = useRef<NaverMapViewRef>(null);
  const isFocused = useIsFocused();
  const hasMe = useLocationStore((s) => s.me != null);
  const [me, setMe] = useState(() => useLocationStore.getState().me);
  // 탭에 들어오거나 첫 위치가 생기는 순간을 렌더 중에 알아채 그때의 최신 위치를 쓴다.
  const trigger = `${isFocused}|${hasMe}`;
  const [seen, setSeen] = useState(trigger);
  if (trigger !== seen) {
    setSeen(trigger);
    const latest = useLocationStore.getState().me;
    if (isFocused && latest) setMe(latest);
  }
  const center = me ?? SEOUL_CITY_HALL;
  const { latitude, longitude } = center;
  useEffect(() => {
    mapRef.current?.animateCameraTo({ latitude, longitude, zoom: MAP_ZOOM, duration: 0 });
  }, [latitude, longitude]);
  const [draft, setDraft] = useState<RadiusM | null>(null);
  const shown = draft ?? value;
  const index = Math.max(0, RADIUS_STEPS.indexOf(shown));

  const [width, setWidth] = useState(0);
  const [trackX, setTrackX] = useState(0);
  const trackRef = useRef<React.ComponentRef<typeof View>>(null);
  const last = RADIUS_STEPS.length - 1;
  const xOf = (i: number) => (width * i) / last;

  const indexAt = (x: number) => Math.round((Math.min(Math.max(x, 0), width) / width) * last);

  const move = (x: number) => {
    if (!width) return;
    const next = RADIUS_STEPS[indexAt(x)];
    if (next !== shown) {
      haptic.select();
      setDraft(next);
    }
  };
  // 시스템이 제스처를 취소하면 저장하지 않고 저장된 반경으로 되돌린다.
  const cancel = () => setDraft(null);
  const commit = (x?: number) => {
    const next = x != null && width ? RADIUS_STEPS[indexAt(x)] : shown;
    if (x != null && next !== shown) haptic.select();
    setDraft(null);
    if (next !== value) onCommit(next);
  };

  // 세로 스크롤은 막지 않는다. 가로로 끌거나 눌러서 고른다.
  const pan = Gesture.Pan()
    .activeOffsetX([-6, 6])
    .failOffsetY([-12, 12])
    .hitSlop({ vertical: 14 })
    .onUpdate((e) => {
      runOnJS(move)(e.absoluteX - trackX);
    })
    .onEnd((e, success) => {
      if (success) runOnJS(commit)(e.absoluteX - trackX);
      else runOnJS(cancel)();
    });
  const tap = Gesture.Tap()
    .hitSlop({ vertical: 14 })
    .onEnd((e, success) => {
      if (success) runOnJS(commit)(e.absoluteX - trackX);
    });

  const step = (d: number) => {
    const i = Math.min(Math.max(index + d, 0), last);
    if (RADIUS_STEPS[i] !== value) onCommit(RADIUS_STEPS[i]);
  };

  return (
    <View style={{ gap: 14 }}>
      <View
        style={{ height: MAP_H, borderRadius: radius.input, overflow: 'hidden', backgroundColor: colors.bg }}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants">
        <NaverMapView
          ref={mapRef}
          style={{ flex: 1 }}
          initialCamera={{ ...center, zoom: MAP_ZOOM }}
          isNightModeEnabled
          isScrollGesturesEnabled={false}
          isZoomGesturesEnabled={false}
          isRotateGesturesEnabled={false}
          isTiltGesturesEnabled={false}
          isShowZoomControls={false}
          isShowLocationButton={false}
          isShowScaleBar={false}
          locationOverlay={{ isVisible: me != null, position: center, circleRadius: 0 }}>
          <NaverMapCircleOverlay
            latitude={center.latitude}
            longitude={center.longitude}
            radius={shown}
            color="rgba(200,242,90,0.14)"
            outlineWidth={1.5}
            outlineColor="rgba(200,242,90,0.7)"
          />
        </NaverMapView>
        <View
          style={{
            position: 'absolute',
            right: 10,
            bottom: 8,
            paddingHorizontal: 10,
            paddingVertical: 3,
            borderRadius: 999,
            backgroundColor: 'rgba(17,20,24,0.85)',
          }}>
          <Text variant="number" color={colors.lime} style={{ fontSize: 14 }}>
            {shown}m
          </Text>
        </View>
      </View>

      <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>
        <View
          ref={trackRef}
          onLayout={(e: LayoutChangeEvent) => {
            setWidth(e.nativeEvent.layout.width);
            trackRef.current?.measureInWindow((x: number) => setTrackX(x));
          }}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="알림 반경"
          accessibilityValue={{ text: `${shown}미터` }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
          style={{ height: THUMB, justifyContent: 'center', marginHorizontal: THUMB / 2 }}>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.line }} />
          {width > 0 ? (
            <>
              <View
                style={{
                  position: 'absolute',
                  left: 0,
                  width: xOf(index),
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: colors.lime,
                }}
              />
              {RADIUS_STEPS.map((r, i) => (
                <View
                  key={r}
                  style={{
                    position: 'absolute',
                    left: xOf(i) - 2,
                    width: 4,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: i <= index ? colors.onLime : colors.dim,
                  }}
                />
              ))}
              <View
                style={{
                  position: 'absolute',
                  left: xOf(index) - THUMB / 2,
                  width: THUMB,
                  height: THUMB,
                  borderRadius: THUMB / 2,
                  backgroundColor: colors.text,
                  borderWidth: 3,
                  borderColor: colors.lime,
                }}
              />
            </>
          ) : null}
        </View>
      </GestureDetector>

      <View style={{ height: 18, marginHorizontal: THUMB / 2 }}>
        {width > 0
          ? RADIUS_STEPS.map((r, i) => (
              <Text
                key={r}
                variant="caption"
                color={r === shown ? colors.lime : colors.dim}
                style={{
                  position: 'absolute',
                  left: xOf(i) - 20,
                  width: 40,
                  textAlign: 'center',
                  fontSize: 12,
                  fontFamily: r === shown ? fonts.bold : fonts.regular,
                }}>
                {r}
              </Text>
            ))
          : null}
      </View>
    </View>
  );
}
