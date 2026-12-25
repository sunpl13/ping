import { NaverMapMarkerOverlay, NaverMapView } from '@mj-studio/react-native-naver-map';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeIn, SlideInDown, useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Repo } from '@/db/repo';
import { getRepo } from '@/db';
import { useRepoQuery } from '@/hooks/useRepoQuery';
import { distanceM, formatDistance } from '@/lib/geo';
import { bundleNearby } from '@/notify/compose';
import { type StoreVisit, trackStoreVisit } from '@/metrics';
import { placeCategoryLabel } from '@/places/category';
import { type AllBoughtVisit, noteAllBoughtInVisit, requestReviewAfterNavigation } from '@/review/request';
import { dataChanged } from '@/store/actions';
import { useLocationStore } from '@/store/location';
import { useUi } from '@/store/ui';
import { colors, duration, radius } from '@/theme';
import { AdNativeCard } from '@/ui/ads';
import { Button } from '@/ui/Button';
import { CheckRow, DashedDivider } from '@/ui/Checkbox';
import { Header } from '@/ui/Header';
import { EASE, haptic } from '@/ui/motion';
import { Text } from '@/ui/text';

const DONE_HOLD_MS = 1600;

/** 알림을 눌러 들어온 도착 화면(spec.md §5-7, §5-8). 진입한 지점 + 반경 안 다른 브랜드 품목을 함께 보여 준다. */
export default function Arrival() {
  const { placeId } = useLocalSearchParams<{ placeId: string }>();
  const reduced = useReducedMotion();
  const me = useLocationStore((s) => s.me);
  const showToast = useUi((s) => s.showToast);
  const [doneBrands, setDoneBrands] = useState<string[]>([]);
  // 들어온 순간 품목이 남아 있던 브랜드만 보여 준다(이미 다 산 브랜드는 빼고, 여기서 다 산 브랜드는 남김)
  const [shownIds, setShownIds] = useState<Set<number> | null>(null);
  // "모두 샀어요"로 기준을 넘으면, 화면을 닫은 뒤 스토어 리뷰 창을 한 번 요청한다(src/review/policy.ts)
  const askReview = useRef(false);
  // 이 화면(한 번 방문)에서 "모두 샀어요"를 이미 셌는지. 체크를 풀었다 다시 눌러도 한 번만 센다
  const visit = useRef<AllBoughtVisit>({ counted: false });
  // 이 화면에서 처음 품목을 체크하면 매장 방문 1번으로 센다(docs/marketing/tracking-plan.md)
  const storeVisit = useRef<StoreVisit>({ tracked: false });

  const read = useCallback(
    (repo: Repo) => {
      const place = placeId ? repo.getPlace(placeId) : null;
      if (!place) return null;
      const settings = repo.getSettings();
      const brands = repo.listBrands();
      const relevantNorms = new Set(
        bundleNearby(place, repo.placesForBrands(brands.map((b) => b.normName)), settings.radiusM).map(
          (p) => p.brandNorm,
        ),
      );
      const shown = brands.filter((b) => relevantNorms.has(b.normName) && b.items.length > 0);
      return { place, brands: shown };
    },
    [placeId],
  );
  const raw = useRepoQuery(read);
  if (raw && shownIds == null) {
    setShownIds(new Set(raw.brands.filter((b) => b.allDoneAt == null).map((b) => b.id)));
  }
  const data = raw && shownIds ? { place: raw.place, brands: raw.brands.filter((b) => shownIds.has(b.id)) } : raw;

  // 이 화면에서 다 산 경우에만 잠시 뒤 돌아간다
  const allDone =
    data != null && doneBrands.length > 0 && data.brands.length > 0 && data.brands.every((b) => b.allDoneAt != null);
  // 이 화면이 앞에 있을 때만 타이머를 건다. 기다리는 사이 다른 도착 알림으로 새 화면이 위에 쌓이면
  // 포커스를 잃으며 타이머가 취소되므로, 뒤에 깔린 화면이 위 화면을 닫지 않는다(돌아오면 다시 건다)
  useFocusEffect(
    useCallback(() => {
      if (!allDone) return;
      const t = setTimeout(() => {
        if (router.canGoBack()) router.back();
        else router.replace('/');
        // 버튼을 누른 즉시가 아니라, "다 샀어요" 안내를 보여 주고 목록으로 돌아가는 전환이 끝난 다음에 묻는다
        if (askReview.current) {
          askReview.current = false;
          requestReviewAfterNavigation(getRepo());
        }
      }, DONE_HOLD_MS);
      return () => clearTimeout(t);
    }, [allDone]),
  );

  if (!data) {
    return (
      <SafeAreaView style={{ flex: 1 }}>
        <Header title="도착" back />
        <View style={{ padding: 20 }}>
          <Text color={colors.sub}>지점 정보를 찾지 못했어요. 지도에서 다시 확인해 주세요.</Text>
        </View>
      </SafeAreaView>
    );
  }
  const { place, brands } = data;
  const d = me ? distanceM(me, { latitude: place.lat, longitude: place.lng }) : null;

  const onBrandDone = (name: string) => {
    haptic.success();
    setDoneBrands((xs) => (xs.includes(name) ? xs : [...xs, name]));
  };

  const checkAll = () => {
    const repo = getRepo();
    const now = Date.now();
    const names: string[] = [];
    let changed = 0;
    for (const b of brands) {
      if (b.allDoneAt == null) {
        // 화면에 그려진 값은 늦을 수 있으니, 실제로 체크된 품목이 있는 브랜드만 센다
        const n = repo.checkAllItems(b.id, now);
        if (n > 0) names.push(b.name);
        changed += n;
      }
    }
    if (changed > 0) trackStoreVisit(repo, storeVisit.current, now);
    if (noteAllBoughtInVisit(repo, visit.current, changed, now)) askReview.current = true;
    if (names.length) {
      haptic.success();
      setDoneBrands((xs) => [...new Set([...xs, ...names])]);
    }
    dataChanged();
  };

  const mute = () => {
    getRepo().mutePlace(place.id, place.name, Date.now());
    haptic.medium();
    showToast({ text: '이 지점은 그만 알릴게요', kind: 'info' });
    dataChanged();
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
      <Header title="" back />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24, gap: 16 }}>
        <View style={{ height: 140, borderRadius: radius.card, overflow: 'hidden' }} pointerEvents="none">
          <NaverMapView
            style={{ flex: 1 }}
            initialCamera={{ latitude: place.lat, longitude: place.lng, zoom: 16 }}
            isNightModeEnabled
            isLiteModeEnabled
            isScrollGesturesEnabled={false}
            isZoomGesturesEnabled={false}
            isRotateGesturesEnabled={false}
            isTiltGesturesEnabled={false}
            isShowZoomControls={false}
            isShowLocationButton={false}
            isShowScaleBar={false}
            locationOverlay={{ isVisible: me != null, position: me ?? undefined }}>
            <NaverMapMarkerOverlay
              latitude={place.lat}
              longitude={place.lng}
              image={{ symbol: 'lightblue' }}
              width={24}
              height={32}
            />
          </NaverMapView>
        </View>

        <View style={{ backgroundColor: colors.card, borderRadius: radius.card, padding: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <Text variant="heading" style={{ flex: 1 }}>
              {place.name}
            </Text>
            {d != null ? (
              <Text variant="number" color={colors.lime}>
                {formatDistance(d)}
              </Text>
            ) : null}
          </View>
          <Text variant="caption" color={colors.sub}>
            {[placeCategoryLabel(place.category), place.roadAddress].filter(Boolean).join(' · ')}
          </Text>
          <DashedDivider />
          {brands.length === 0 ? <Text color={colors.sub}>이 지점에서 살 것이 남아 있지 않아요</Text> : null}
          {brands.map((b) => (
            <View key={b.id}>
              {brands.length > 1 ? (
                <Text variant="caption" color={colors.sub} style={{ marginTop: 8 }}>
                  {b.name}
                </Text>
              ) : null}
              {b.items.map((item) => (
                <CheckRow
                  key={item.id}
                  label={item.name}
                  checked={item.checkedAt != null}
                  photoUri={item.photoUri}
                  onToggle={(next) => {
                    const wasDone = b.allDoneAt != null;
                    const r = getRepo().setItemChecked(item.id, next, Date.now());
                    if (r && next) trackStoreVisit(getRepo(), storeVisit.current);
                    if (r?.brandDone) onBrandDone(b.name);
                    if (!r?.brandDone) {
                      setDoneBrands((xs) => xs.filter((n) => n !== b.name));
                      // "모두 샀어요"를 되돌렸으면 리뷰도 묻지 않는다(다시 하나씩 체크해 끝내도 마찬가지)
                      askReview.current = false;
                    }
                    dataChanged({ sync: r != null && (r.brandDone || wasDone) });
                  }}
                />
              ))}
            </View>
          ))}
          {doneBrands.length ? (
            <Animated.View
              key={doneBrands.join('|')}
              entering={
                reduced ? FadeIn.duration(duration.toastIn) : SlideInDown.duration(duration.toastIn).easing(EASE)
              }
              accessibilityLiveRegion="polite"
              style={{ marginTop: 12, padding: 12, borderRadius: radius.input, backgroundColor: colors.lime }}>
              <Text variant="bodyBold" color={colors.onLime}>
                다 샀어요! {doneBrands.join('·')} 알림을 멈출게요
              </Text>
            </Animated.View>
          ) : null}
        </View>

        <Button
          label="모두 샀어요"
          onPress={checkAll}
          disabled={brands.length === 0 || brands.every((b) => b.allDoneAt != null)}
        />
        <Pressable
          onPress={mute}
          accessibilityRole="button"
          style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Text color={colors.sub}>이 지점은 그만 알리기</Text>
        </Pressable>
        <AdNativeCard placement="arrival" />
      </ScrollView>
    </SafeAreaView>
  );
}
