import BottomSheet, { useBottomSheetSpringConfigs } from '@gorhom/bottom-sheet';
import { NaverMapMarkerOverlay, NaverMapView, type NaverMapViewRef } from '@mj-studio/react-native-naver-map';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Repo } from '@/db/repo';
import { PlaceSheetContent } from '@/features/map/PlaceSheetContent';
import { useOnline } from '@/hooks/useOnline';
import { useTabBarInset } from '@/hooks/useTabBarInset';
import { useRepoQuery } from '@/hooks/useRepoQuery';
import { locationAccess, locationStripText } from '@/lib/locationPerm';
import { buildSpots, type Spot } from '@/places/groups';
import { isShoppingCategory } from '@/places/category';
import { dataChanged } from '@/store/actions';
import { useLocationStore } from '@/store/location';
import { useUi } from '@/store/ui';
import { colors, radius } from '@/theme';
import { Button } from '@/ui/Button';
import { LocateIcon, PlusIcon } from '@/ui/icons';
import { Logo } from '@/ui/Logo';
import { haptic } from '@/ui/motion';
import { PressableScale } from '@/ui/PressableScale';
import { Strip } from '@/ui/Strip';
import { Text } from '@/ui/text';

const SEOUL_CITY_HALL = { latitude: 37.5666, longitude: 126.9784 };
const SNAP_POINTS = ['30%', '85%'];
const PIN = require('../../../assets/images/pin.png');
const PIN_ON = require('../../../assets/images/pin-on.png');
const SHOPPING_PIN = require('../../../assets/images/pin-shopping.png');
const SHOPPING_PIN_ON = require('../../../assets/images/pin-shopping-on.png');
const SHOPPING_PIN_MUTED = require('../../../assets/images/pin-shopping-muted.png');
const DAISO_PIN = require('../../../assets/images/pin-daiso.png');
const DAISO_PIN_ON = require('../../../assets/images/pin-daiso-on.png');
const PIN_TIP = { x: 0.5, y: 33 / 34 };
const PIN_CENTER = { x: 0.5, y: 0.5 };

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
  const tabInset = useTabBarInset();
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

  // me를 넣지 않는다: 위치가 갱신될 때마다 모든 핀과 시트가 다시 그려진다. 거리는 시트가 직접 계산한다.
  const spots = useMemo(() => buildSpots(places, brands, mutedIds), [places, brands, mutedIds]);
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

  // 토스트의 "지도에서 보기"(/?focus=지점ID)로 오면 그 핀을 골라 시트를 연다
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const focusSpot = focus ? spots.find((s) => s.entries.some((e) => e.place.id === focus)) : undefined;
  const focusReady = focusSpot ? focus : undefined; // 지점이 아직 안 그려졌으면 그려진 뒤에 고른다
  const [handledFocus, setHandledFocus] = useState<string>();
  if (focusReady !== handledFocus) {
    setHandledFocus(focusReady);
    if (focusSpot) setSelectedKey(focusSpot.key);
  }
  const focusLat = focusSpot?.lat;
  const focusLng = focusSpot?.lng;
  useEffect(() => {
    if (!focusReady || focusLat == null || focusLng == null) return;
    centered.current = true; // 첫 위치 이동이 뒤늦게 와도 고른 핀을 덮지 않게
    sheetRef.current?.snapToIndex(0);
    mapRef.current?.animateCameraTo({ latitude: focusLat, longitude: focusLng, zoom: 16, duration: 300 });
    router.setParams({ focus: undefined });
  }, [focusReady, focusLat, focusLng]);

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

  const locationStrip = locationStripText(locationAccess(fg, bg));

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
          const daiso = spot.entries.length === 1 && spot.entries[0].brand.normName === '다이소';
          const caption = daiso ? spot.entries[0].place.name.trim() || spot.label : `${spot.label} ${spot.remaining}`;
          const shopping = !daiso && spot.entries.every(({ place }) => isShoppingCategory(place.category));
          const hasTip = daiso || shopping;
          let image = on ? PIN_ON : PIN;
          if (daiso) image = on ? DAISO_PIN_ON : DAISO_PIN;
          if (shopping) image = spot.muted ? SHOPPING_PIN_MUTED : on ? SHOPPING_PIN_ON : SHOPPING_PIN;
          const dotSize = on ? 24 : 16;
          // 커스텀 뷰 마커는 iOS에서 뷰를 이미지로 찍는 시점이 어긋나 화면 폭 막대로 그려졌다.
          // 점 이미지 + 지도 엔진이 그리는 캡션으로 바꾼다.
          return (
            <NaverMapMarkerOverlay
              key={spot.key}
              latitude={spot.lat}
              longitude={spot.lng}
              image={image}
              width={hasTip ? 28 : dotSize}
              height={hasTip ? 34 : dotSize}
              anchor={hasTip ? PIN_TIP : PIN_CENTER}
              alpha={spot.muted && !shopping ? 0.4 : 1}
              zIndex={on ? 10 : 1}
              isHideCollidedSymbols
              caption={{
                text: caption,
                textSize: on ? 14 : 13,
                color: on ? colors.lime : shopping && spot.muted ? colors.sub : colors.text,
                haloColor: colors.bg,
                align: 'Bottom',
                offset: 2,
              }}
              onTap={() => select(spot)}
            />
          );
        })}
      </NaverMapView>

      <SafeAreaView edges={['top']} pointerEvents="box-none">
        {!online ? <Strip text="인터넷 연결을 확인해 주세요" /> : null}
        {locationStrip ? (
          <Strip text={locationStrip} action="설정 열기" onAction={() => Linking.openSettings()} />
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
        <View style={[styles.empty, { bottom: tabInset + 24 }]}>
          <Text variant="bodyBold">사야 할 것을 적어 두면, 근처를 지날 때 알려 드릴게요</Text>
          <Button label="사야 할 것 적기" onPress={() => router.push('/register')} />
        </View>
      ) : null}

      {brands.length > 0 && sheetIndex < 0 ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="사야 할 것 추가"
          onPress={() => router.push('/register')}
          style={[styles.fab, { bottom: tabInset + 24 }]}>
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
        topInset={insets.top}
        bottomInset={tabInset}>
        {selected ? (
          <PlaceSheetContent
            spot={selected}
            me={me}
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
