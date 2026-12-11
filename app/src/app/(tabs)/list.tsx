import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getRepo } from '@/db';
import type { Repo } from '@/db/repo';
import { MemoBack } from '@/features/list/MemoBack';
import { MemoFront } from '@/features/list/MemoFront';
import { buildListRows, countSummary } from '@/features/list/model';
import { useRepoQuery } from '@/hooks/useRepoQuery';
import { deletePhoto } from '@/lib/photos';
import { dataChanged } from '@/store/actions';
import { useLocationStore } from '@/store/location';
import { useUi } from '@/store/ui';
import { colors, duration, fonts } from '@/theme';
import { Button } from '@/ui/Button';
import { Header } from '@/ui/Header';
import { PlusIcon } from '@/ui/icons';
import { haptic } from '@/ui/motion';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/text';

const readList = (repo: Repo) => {
  const brands = repo.listBrands();
  return { brands, places: repo.placesForBrands(brands.map((b) => b.normName)) };
};

export default function ListScreen() {
  const me = useLocationStore((s) => s.me);
  const placesStatus = useUi((s) => s.placesStatus);
  const { brands, places } = useRepoQuery(readList);
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  const rows = buildListRows(brands, places, me);
  const summary = countSummary(brands);
  const allSelected = rows.length > 0 && selected.size === rows.length;

  const toggleEdit = () => {
    setEditing((e) => !e);
    setSelected(new Set());
  };
  const toggle = (id: number) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const remove = () => {
    const ids = [...selected];
    for (const b of brands.filter((x) => selected.has(x.id))) b.items.forEach((i) => deletePhoto(i.photoUri));
    getRepo().deleteBrands(ids);
    haptic.medium();
    setSelected(new Set());
    if (ids.length === rows.length) setEditing(false);
    dataChanged();
  };

  if (!brands.length) {
    return (
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <Header title="살 것" />
        <View style={{ padding: 20, gap: 16 }}>
          <Text color={colors.sub}>아직 등록한 브랜드가 없어요</Text>
          <Button label="사야 할 것 적기" onPress={() => router.push('/register')} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <Header
        title={editing ? '편집' : '살 것'}
        right={
          <Pressable
            onPress={toggleEdit}
            accessibilityRole="button"
            style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end' }}>
            <Text style={{ fontFamily: fonts.bold }} color={editing ? colors.lime : colors.text}>
              {editing ? '완료' : '편집'}
            </Text>
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 120 }}>
        {editing ? (
          <Animated.View
            key="back"
            entering={FadeIn.duration(duration.check)}
            exiting={FadeOut.duration(duration.press)}>
            <MemoBack rows={rows} selected={selected} onToggle={toggle} showCircles />
          </Animated.View>
        ) : (
          <Animated.View
            key="front"
            entering={FadeIn.duration(duration.check)}
            exiting={FadeOut.duration(duration.press)}>
            <MemoFront
              rows={rows}
              summary={summary}
              placesLoaded={placesStatus === 'ok' || placesStatus === 'partial'}
            />
          </Animated.View>
        )}
      </ScrollView>
      {editing ? (
        <View
          style={{
            flexDirection: 'row',
            gap: 8,
            padding: 16,
            borderTopWidth: 1,
            borderColor: colors.line,
            backgroundColor: colors.bg,
          }}>
          <Button
            label={allSelected ? '선택 해제' : '전체 선택'}
            variant="secondary"
            onPress={() => setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.brand.id)))}
            style={{ flex: 1 }}
          />
          <Button
            label={`삭제 ${selected.size}`}
            variant="danger"
            onPress={remove}
            disabled={selected.size === 0}
            style={{ flex: 1, borderWidth: 1, borderColor: colors.line }}
          />
        </View>
      ) : (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="사야 할 것 추가"
          onPress={() => router.push('/register')}
          style={{
            position: 'absolute',
            right: 16,
            bottom: 24,
            width: 56,
            height: 56,
            borderRadius: 18,
            backgroundColor: colors.lime,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <PlusIcon color={colors.onLime} size={28} strokeWidth={2.2} />
        </PressableScale>
      )}
    </SafeAreaView>
  );
}
