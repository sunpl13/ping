import { NaverMapCircleOverlay, NaverMapMarkerOverlay, NaverMapView } from '@mj-studio/react-native-naver-map';
import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { getRepo } from '@/db';
import { formatDistance } from '@/lib/geo';
import { latestOnly } from '@/lib/latestOnly';
import { searchPlaces, type SearchResult } from '@/places/api';
import { useLocationStore } from '@/store/location';
import { colors, duration, fonts, radius } from '@/theme';
import { CloseIcon, MapIcon, SearchIcon } from '@/ui/icons';
import { haptic } from '@/ui/motion';
import { Text } from '@/ui/text';

import { Field, inputStyle } from './Field';

const bold = { fontFamily: fonts.bold };
const search = latestOnly(searchPlaces);

// 검색어별 결과. 지금 입력과 검색어가 다르면 아직 찾는 중으로 본다.
type Found = { q: string; places: SearchResult[] | null };

/** "특정 장소" 모드: 가게를 검색해 한 곳을 고른다. 고르면 작은 지도와 알림 반경을 보여 준다. */
export function PlacePicker({
  picked,
  setPicked,
}: {
  picked: SearchResult | null;
  setPicked: (p: SearchResult | null) => void;
}) {
  const [radiusM] = useState(() => getRepo().getSettings().radiusM);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [focused, setFocused] = useState(false);
  // "다시 고르기" 뒤 다시 나타난 입력창에 포커스를 준다
  const [refocus, setRefocus] = useState(false);
  const q = query.trim();

  const run = (text: string) =>
    search(text, useLocationStore.getState().me)
      .then((r) => {
        if (!r.stale) setFound({ q: text, places: r.value });
      })
      .catch(() => setFound({ q: text, places: null }));

  // 입력을 멈추고 350ms 뒤에 검색한다. 늦게 온 옛 결과는 버린다.
  useEffect(() => {
    if (!q) return;
    const timer = setTimeout(() => run(q), 350);
    return () => clearTimeout(timer);
  }, [q]);

  if (picked) {
    return (
      <Animated.View entering={FadeIn.duration(duration.rowIn)} style={{ gap: 10 }}>
        <View
          style={{
            backgroundColor: colors.card,
            borderRadius: radius.card,
            borderWidth: 1.5,
            borderColor: colors.lime,
            overflow: 'hidden',
          }}>
          <View style={{ height: 132 }} pointerEvents="none">
            <NaverMapView
              style={{ flex: 1 }}
              // 100m일 때 16, 반경이 두 배가 될 때마다 한 단계 멀리 본다
              initialCamera={{ latitude: picked.lat, longitude: picked.lng, zoom: 16 - Math.log2(radiusM / 100) }}
              isNightModeEnabled
              isLiteModeEnabled
              isScrollGesturesEnabled={false}
              isZoomGesturesEnabled={false}
              isRotateGesturesEnabled={false}
              isTiltGesturesEnabled={false}
              isShowZoomControls={false}
              isShowLocationButton={false}
              isShowScaleBar={false}>
              <NaverMapCircleOverlay
                latitude={picked.lat}
                longitude={picked.lng}
                radius={radiusM}
                color="rgba(200,242,90,0.12)"
                outlineWidth={1.5}
                outlineColor="rgba(200,242,90,0.55)"
              />
              <NaverMapMarkerOverlay
                latitude={picked.lat}
                longitude={picked.lng}
                image={{ symbol: 'green' }}
                width={24}
                height={32}
              />
            </NaverMapView>
            <View
              style={{
                position: 'absolute',
                right: 10,
                bottom: 8,
                paddingHorizontal: 8,
                paddingVertical: 2,
                borderRadius: 999,
                backgroundColor: 'rgba(17,20,24,0.8)',
              }}>
              <Text variant="caption" color={colors.sub} style={{ fontSize: 11, lineHeight: 16 }}>
                반경 {radiusM}m
              </Text>
            </View>
          </View>
          <View
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14 }}>
            <View style={{ flex: 1 }}>
              <Text variant="bodyBold">{picked.name}</Text>
              {picked.roadAddress ? (
                <Text variant="caption" color={colors.dim} numberOfLines={1} style={{ fontSize: 12, marginTop: 2 }}>
                  {picked.roadAddress}
                </Text>
              ) : null}
            </View>
            <Pressable
              onPress={() => {
                haptic.light();
                setRefocus(true);
                setPicked(null);
              }}
              accessibilityRole="button"
              hitSlop={{ top: 4, bottom: 4 }}
              style={{
                height: 36,
                paddingHorizontal: 12,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: colors.line,
                justifyContent: 'center',
              }}>
              <Text variant="caption" style={{ fontFamily: fonts.medium }}>
                다시 고르기
              </Text>
            </Pressable>
          </View>
        </View>
        <Text variant="caption" color={colors.sub}>
          이 근처{' '}
          <Text variant="caption" color={colors.lime} style={bold}>
            {radiusM}m
          </Text>{' '}
          안에 들어오면 알려 드려요. (설정의 알림 반경을 따라요)
        </Text>
      </Animated.View>
    );
  }

  const done = found && found.q === q ? found.places : undefined;

  return (
    <View style={{ gap: 10 }}>
      <Field focused={focused}>
        <SearchIcon size={18} color={colors.dim} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          // 검색에 실패했을 때 검색어를 고치지 않고도 바로 다시 찾는다
          onSubmitEditing={() => q && run(q)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoFocus={refocus}
          placeholder="가게 이름이나 업종 (예: 철물점)"
          placeholderTextColor={colors.dim}
          accessibilityLabel="장소 검색"
          maxLength={40}
          returnKeyType="search"
          style={inputStyle}
        />
        {query ? (
          <Pressable
            onPress={() => setQuery('')}
            accessibilityRole="button"
            accessibilityLabel="검색어 지우기"
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <CloseIcon size={18} color={colors.dim} />
          </Pressable>
        ) : null}
      </Field>
      <Text variant="caption" color={colors.sub}>
        고른{' '}
        <Text variant="caption" color={colors.lime} style={bold}>
          한 곳
        </Text>
        에서만 알려 드려요. 가까운 곳부터 보여 드려요.
      </Text>
      {!q ? null : done === undefined ? (
        <State text="찾는 중…" />
      ) : done === null ? (
        <State text="검색하지 못했어요. 연결을 확인하고 다시 시도해 주세요." />
      ) : done.length === 0 ? (
        <State text="근처에서 찾지 못했어요. 다른 이름으로 검색해 보세요." />
      ) : (
        <Animated.View entering={FadeIn.duration(duration.rowIn)}>
          {done.map((p, i) => (
            <ResultRow
              key={p.kakaoId}
              place={p}
              query={q}
              last={i === done.length - 1}
              onPress={() => {
                haptic.light();
                setPicked(p);
              }}
            />
          ))}
        </Animated.View>
      )}
    </View>
  );
}

function State({ text }: { text: string }) {
  return (
    <Text
      variant="caption"
      color={colors.dim}
      accessibilityLiveRegion="polite"
      style={{ textAlign: 'center', paddingVertical: 16, paddingHorizontal: 4 }}>
      {text}
    </Text>
  );
}

function ResultRow({
  place,
  query,
  last,
  onPress,
}: {
  place: SearchResult;
  query: string;
  last: boolean;
  onPress: () => void;
}) {
  // 이름에서 검색어 부분만 라임색으로
  const at = place.name.toLowerCase().indexOf(query.toLowerCase());
  const distance = place.distanceM == null ? null : formatDistance(place.distanceM);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[place.name, place.roadAddress, distance].filter(Boolean).join(', ')}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 60,
        paddingVertical: 8,
        paddingHorizontal: 4,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.line,
      }}>
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: 10,
          backgroundColor: colors.card,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <MapIcon size={16} color={colors.sub} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: fonts.medium }}>
          {at < 0 ? (
            place.name
          ) : (
            <>
              {place.name.slice(0, at)}
              <Text color={colors.lime} style={{ fontFamily: fonts.medium }}>
                {place.name.slice(at, at + query.length)}
              </Text>
              {place.name.slice(at + query.length)}
            </>
          )}
        </Text>
        {place.roadAddress ? (
          <Text variant="caption" color={colors.dim} numberOfLines={1} style={{ fontSize: 12, marginTop: 2 }}>
            {place.roadAddress}
          </Text>
        ) : null}
      </View>
      {distance ? (
        <Text variant="number" color={colors.sub} style={{ fontSize: 13 }}>
          {distance}
        </Text>
      ) : null}
    </Pressable>
  );
}
