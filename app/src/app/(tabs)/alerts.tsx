import { router } from 'expo-router';
import { FlatList, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Repo } from '@/db/repo';
import { useRepoQuery } from '@/hooks/useRepoQuery';
import { useTabBarInset } from '@/hooks/useTabBarInset';
import { formatAlertTime } from '@/lib/dates';
import { colors, radius } from '@/theme';
import { Header } from '@/ui/Header';
import { BellIcon } from '@/ui/icons';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/text';

// 렌더 중 Date.now()를 부르지 않도록 읽을 때 시각을 함께 잡는다.
const readAlerts = (repo: Repo) => {
  const now = Date.now();
  return { now, alerts: repo.listAlerts(now) };
};

/** 받은 알림 목록. 휴대폰에만 있고 최근 30일만 보인다(spec.md §5-13). */
export default function AlertsScreen() {
  const { now, alerts } = useRepoQuery(readAlerts);
  const tabInset = useTabBarInset();
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <Header title="알림" />
      <FlatList
        data={alerts}
        keyExtractor={(a) => String(a.id)}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: tabInset + 24, gap: 8 }}
        ListEmptyComponent={
          <Text color={colors.sub} style={{ padding: 4 }}>
            아직 받은 알림이 없어요
          </Text>
        }
        ListFooterComponent={
          alerts.length ? (
            <Text variant="caption" color={colors.dim} style={{ textAlign: 'center', marginTop: 12 }}>
              최근 30일 동안 받은 알림만 보여요
            </Text>
          ) : undefined
        }
        renderItem={({ item }) => (
          <PressableScale
            accessibilityRole="button"
            accessibilityHint="도착 화면 열기"
            onPress={() => router.push({ pathname: '/arrival/[placeId]', params: { placeId: item.placeId } })}
            style={{
              flexDirection: 'row',
              gap: 12,
              padding: 16,
              backgroundColor: colors.card,
              borderRadius: radius.card,
            }}>
            <BellIcon size={20} color={colors.lime} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyBold">{item.title || item.placeName}</Text>
              <Text variant="caption" color={colors.sub}>
                {item.summary || item.itemsSummary}
              </Text>
            </View>
            <Text variant="caption" color={colors.dim}>
              {formatAlertTime(item.firedAt, now)}
            </Text>
          </PressableScale>
        )}
      />
    </SafeAreaView>
  );
}
