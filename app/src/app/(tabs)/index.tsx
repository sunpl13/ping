import BottomSheet, { useBottomSheetSpringConfigs } from '@gorhom/bottom-sheet';
import { NaverMapMarkerOverlay, NaverMapView, type NaverMapViewRef } from '@mj-studio/react-native-naver-map';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Repo } from '@/db/repo';
import { PlaceSheetContent } from '@/features/map/PlaceSheetContent';
import { PIN_HEIGHT, pinWidth } from '@/features/map/pinSize';
import { useOnline } from '@/hooks/useOnline';
import { useRepoQuery } from '@/hooks/useRepoQuery';
import { buildSpots, type Spot } from '@/places/groups';
import { dataChanged } from '@/store/actions';
import { useLocationStore } from '@/store/location';
import { useUi } from '@/store/ui';
import { colors, fonts, radius } from '@/theme';
import { Button } from '@/ui/Button';
import { LocateIcon, PlusIcon } from '@/ui/icons';
import { Logo } from '@/ui/Logo';
import { haptic } from '@/ui/motion';
import { PressableScale } from '@/ui/PressableScale';
import { Strip } from '@/ui/Strip';
import { Text } from '@/ui/text';

const SEOUL_CITY_HALL = { latitude: 37.5666, longitude: 126.9784 };
const SNAP_POINTS = ['30%', '85%'];

const readMapData = (repo: Repo) => {
  const brands = repo.listBrands().filter((b) => b.allDoneAt == null && b.items.length > 0);
  return {
    brands,
    places: repo.placesForBrands(brands.map((b) => b.normName)),
    mutedIds: new Set(repo.mutedPlaces().map((m) => m.placeId)),
  };
};

export default function MapScreen() {
  const mapRef = useRef<NaverMapViewRef>(null);
  const sheetRef = useRef<BottomSheet>(null);
  const insets = useSafeAreaInsets();
  const me = useLocationStore((s) => s.me);
  const fg = useLocationStore((s) => s.foreground);
  const bg = useLocationStore((s) => s.background);
  const placesStatus = useUi((s) => s.placesStatus);
  const online = useOnline();
  const { brands, places, mutedIds } = useRepoQuery(readMapData);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [sheetIndex, setSheetIndex] = useState(-1);
  const centered = useRef(false);
  // spec.md §10: 시트는 손가락 속도를 이어받아 스프링으로 붙는다
  const reduced = useReducedMotion();
  const sheetSpring = useBottomSheetSpringConfigs({ duration: 300, dampingRatio: 0.8 });

  const spots = useMemo(() => buildSpots(places, brands, mutedIds, me), [places, brands, mutedIds, me]);
  const selected: Spot | null = spots.find((s) => s.key === selectedKey) ?? null;
  const remainingTotal = brands.reduce((n, b) => n + b.items.filter((i) => i.checkedAt == null).length, 0);

  // 처음 위치를 얻으면 한 번만 내 위치로 옮긴다.
  const hasMe = me != null;
  useEffect(() => {
    if (!hasMe || centered.current) return;
    centered.current = true;
    const pos = useLocationStore.getState().me;
    if (pos) mapRef.current?.animateCameraTo({ ...pos, zoom: 15, duration: 0 });
  }, [hasMe]);

  // 고른 지점이 사라지면(다 샀거나 지점 묶음이 바뀌면) 빈 시트를 닫는다
  const lost = selectedKey != null && selected == null;
  useEffect(() => {
    if (lost) sheetRef.current?.close();
  }, [lost]);

  const select = (spot: Spot) => {
    haptic.light();
    setSelectedKey(spot.key);
    sheetRef.current?.snapToIndex(0);
  };

  const closeSheet = () => {
    sheetRef.current?.close();
  };

  const locationDenied = fg === 'denied' || bg === 'denied';

  return (
    <View style={styles.root}>
      <NaverMapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialCamera={{ ...SEOUL_CITY_HALL, zoom: 15 }}
        isNightModeEnabled
        isShowLocationButton={false}
        isShowZoomControls={false}
        onTapMap={closeSheet}
        locationOverlay={{ isVisible: me != null, position: me ?? undefined, circleRadius: 0 }}>
        {spots.map((spot) => {
          const on = spot.key === selectedKey;
          const text = `${spot.label} ${spot.remaining}`;
          const width = pinWidth(spot.label, spot.remaining);
          return (
            <NaverMapMarkerOverlay
              key={`${spot.key}/${on}/${text}/${spot.muted}`}
              latitude={spot.lat}
              longitude={spot.lng}
              width={width}
              height={PIN_HEIGHT}
              anchor={{ x: 0.5, y: 1 }}
              alpha={spot.muted ? 0.4 : 1}
              zIndex={on ? 10 : 1}
              onTap={() => select(spot)}>
              <View
                key={`${text}/${on}/${width}`}
                collapsable={false}
                style={[styles.pin, { width, height: PIN_HEIGHT }, on && styles.pinOn]}>
                <Text style={[styles.pinText, { color: on ? colors.onLime : colors.text }]}>
                  {spot.label}{' '}
                  <Text style={[styles.pinCount, { color: on ? colors.onLime : colors.lime }]}>{spot.remaining}</Text>
                </Text>
              </View>
            </NaverMapMarkerOverlay>
          );
        })}
      </NaverMapView>

      <SafeAreaView edges={['top']} pointerEvents="box-none">
        {!online ? <Strip text="인터넷 연결을 확인해 주세요" /> : null}
        {locationDenied ? (
          <Strip text="위치를 허용해야 알림이 와요" action="설정 열기" onAction={() => Linking.openSettings()} />
        ) : null}
        {online && placesStatus === 'error' && brands.length > 0 ? (
          <Strip text="매장 정보를 불러오지 못했어요" action="다시 시도" onAction={() => dataChanged()} />
        ) : null}
        <View style={styles.topBar} pointerEvents="box-none">
          <Logo size={24} />
          <View style={styles.countChip} accessibilityLabel={`살 것 ${remainingTotal}개`}>
            <Text variant="caption">살 것 </Text>
            <Text variant="number" color={colors.lime}>
              {remainingTotal}
            </Text>
          </View>
          <View style={{ flex: 1 }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="현위치로 이동"
            onPress={() => me && mapRef.current?.animateCameraTo({ ...me, zoom: 15, duration: 300 })}
            style={styles.roundBtn}>
            <LocateIcon color={colors.text} />
          </Pressable>
        </View>
      </SafeAreaView>

      {brands.length === 0 ? (
        <View style={[styles.empty, { bottom: 24 }]}>
          <Text variant="bodyBold">사야 할 것을 적어 두면, 근처를 지날 때 알려 드릴게요</Text>
          <Button label="사야 할 것 적기" onPress={() => router.push('/register')} />
        </View>
      ) : null}

      {brands.length > 0 && sheetIndex < 0 ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="사야 할 것 추가"
          onPress={() => router.push('/register')}
          style={[styles.fab, { bottom: 24 }]}>
          <PlusIcon color={colors.onLime} size={28} strokeWidth={2.2} />
        </PressableScale>
      ) : null}

      <BottomSheet
        ref={sheetRef}
        index={-1}
        snapPoints={SNAP_POINTS}
        enableDynamicSizing={false}
        enablePanDownToClose
        animationConfigs={reduced ? { duration: 1 } : sheetSpring}
        onChange={(i) => {
          if (i >= 0 && i !== sheetIndex) haptic.light();
          setSheetIndex(i);
          if (i < 0) setSelectedKey(null);
        }}
        backgroundStyle={{ backgroundColor: colors.card, borderRadius: radius.card }}
        handleIndicatorStyle={{ backgroundColor: colors.line, width: 40 }}
        bottomInset={0}
        topInset={insets.top}>
        {selected ? (
          <PlaceSheetContent
            spot={selected}
            expanded={sheetIndex >= 1}
            onExpand={() => sheetRef.current?.snapToIndex(1)}
          />
        ) : (
          <View />
        )}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 8 },
  countChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 999,
    paddingHorizontal: 12,
    height: 32,
    borderWidth: 1,
    borderColor: colors.line,
  },
  roundBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pin: {
    borderRadius: PIN_HEIGHT / 2,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // 마커는 뷰를 지정한 크기로 찍어 내므로 scale을 쓰면 잘린다. 색과 zIndex로만 강조한다.
  pinOn: { backgroundColor: colors.lime, borderColor: colors.lime },
  pinText: { fontFamily: fonts.bold, fontSize: 13 },
  pinCount: { fontFamily: fonts.number, fontSize: 13 },
  fab: {
    position: 'absolute',
    right: 16,
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    position: 'absolute',
    left: 16,
    right: 16,
    gap: 12,
    padding: 20,
    borderRadius: radius.card,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
});
