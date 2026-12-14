import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import * as Clipboard from 'expo-clipboard';
import { Linking, Pressable, View } from 'react-native';

import { getRepo } from '@/db';
import { distanceM, formatDistance, type LatLng } from '@/lib/geo';
import { naverMapUrls, type Spot } from '@/places/groups';
import { placeCategoryLabel } from '@/places/category';
import { dataChanged } from '@/store/actions';
import { useUi } from '@/store/ui';
import { AdNativeCard } from '@/ui/ads';
import { colors, fonts } from '@/theme';
import { CheckRow, DashedDivider } from '@/ui/Checkbox';
import { ChevronRightIcon, CopyIcon } from '@/ui/icons';
import { haptic } from '@/ui/motion';
import { Text } from '@/ui/text';

export async function openNaverMap(place: { name: string; lat: number; lng: number }) {
  const urls = naverMapUrls(place);
  try {
    await Linking.openURL(urls.app);
  } catch {
    await Linking.openURL(urls.web).catch(() => {});
  }
}

/** 하단 시트 내용: 30% 높이에서는 지점·거리·체크리스트, 밀어 올리면 주소·전화·네이버 지도 */
export function PlaceSheetContent({
  spot,
  me,
  expanded,
  onExpand,
}: {
  spot: Spot;
  me: LatLng | null;
  expanded: boolean;
  onExpand: () => void;
}) {
  const showToast = useUi((s) => s.showToast);
  const first = spot.entries[0].place;
  const d = me ? distanceM(me, { latitude: spot.lat, longitude: spot.lng }) : null;

  const copy = async (label: string, value: string) => {
    await Clipboard.setStringAsync(value);
    haptic.light();
    showToast({ text: `${label}를 복사했어요`, kind: 'info' });
  };

  return (
    <BottomSheetScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <Text variant="heading" style={{ flex: 1 }} numberOfLines={1}>
          {spot.entries.length === 1 ? first.name : spot.entries.map((e) => e.brand.name).join(' · ')}
        </Text>
        {d != null ? (
          <Text variant="number" color={colors.lime}>
            {formatDistance(d)}
          </Text>
        ) : null}
      </View>
      <DashedDivider />
      {spot.entries.map((e) => (
        <View key={`${e.place.id}:${e.brand.normName}`} style={{ marginBottom: 4 }}>
          {spot.entries.length > 1 ? (
            <Text variant="caption" color={colors.sub} style={{ marginTop: 8 }}>
              {e.place.name}
            </Text>
          ) : null}
          {e.brand.items.map((item) => (
            <CheckRow
              key={item.id}
              label={item.name}
              checked={item.checkedAt != null}
              photoUri={item.photoUri}
              onToggle={(next) => {
                const wasDone = e.brand.allDoneAt != null;
                const r = getRepo().setItemChecked(item.id, next, Date.now());
                // 성공 진동은 토스트(kind: success)가 한 번 낸다
                if (r?.brandDone) showToast({ text: `다 샀어요! ${e.brand.name} 알림을 멈출게요`, kind: 'success' });
                // 다 샀거나 다시 살 것이 생기면 지오펜스를 다시 맞춘다
                dataChanged({ sync: r != null && (r.brandDone || wasDone) });
              }}
            />
          ))}
        </View>
      ))}
      {!expanded ? (
        <Pressable
          onPress={onExpand}
          accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8 }}>
          <Text variant="caption" color={colors.sub} style={{ flex: 1 }} numberOfLines={1}>
            {[placeCategoryLabel(first.category), first.roadAddress].filter(Boolean).join(' · ')}
          </Text>
          <Text variant="caption" color={colors.text}>
            자세히
          </Text>
        </Pressable>
      ) : (
        <View style={{ gap: 4, marginTop: 8 }}>
          {first.category ? (
            <Text variant="caption" color={colors.sub}>
              {placeCategoryLabel(first.category)}
            </Text>
          ) : null}
          {first.roadAddress ? (
            <InfoLine
              label="도로명 주소"
              value={first.roadAddress}
              onCopy={() => copy('주소', first.roadAddress!)}
              lines={2}
            />
          ) : null}
          {first.phone ? (
            <InfoLine label="전화번호" value={first.phone} onCopy={() => copy('전화번호', first.phone!)} />
          ) : null}
          <Pressable
            accessibilityRole="link"
            onPress={() => openNaverMap(first)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 48 }}>
            <Text style={{ fontFamily: fonts.bold }} color={colors.lime}>
              네이버 지도에서 보기
            </Text>
            <ChevronRightIcon size={18} color={colors.lime} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              const repo = getRepo();
              for (const e of spot.entries) repo.mutePlace(e.place.id, e.place.name, Date.now());
              haptic.medium();
              showToast({ text: '이 지점은 그만 알릴게요', kind: 'info' });
              dataChanged();
            }}
            style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text variant="caption" color={colors.sub}>
              {spot.muted ? '그만 알리는 지점이에요 · 설정에서 되돌릴 수 있어요' : '이 지점은 그만 알리기'}
            </Text>
          </Pressable>
          {/* 사용자가 직접 펼친 상세에만 둔다. 지도와 시트 버튼을 가리지 않게. */}
          <View style={{ marginTop: 12 }}>
            <AdNativeCard placement="place" />
          </View>
        </View>
      )}
    </BottomSheetScrollView>
  );
}

function InfoLine({
  label,
  value,
  onCopy,
  lines = 1,
}: {
  label: string;
  value: string;
  onCopy: () => void;
  lines?: number;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 }}>
      <View style={{ flex: 1 }}>
        <Text variant="caption" color={colors.dim}>
          {label}
        </Text>
        <Text numberOfLines={lines}>{value}</Text>
      </View>
      <Pressable
        onPress={onCopy}
        accessibilityRole="button"
        accessibilityLabel={`${label} 복사`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 8 }}>
        <CopyIcon size={16} color={colors.sub} />
        <Text variant="caption" color={colors.sub}>
          복사
        </Text>
      </Pressable>
    </View>
  );
}
