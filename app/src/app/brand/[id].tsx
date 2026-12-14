import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image } from 'expo-image';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeOut, LinearTransition, SlideOutRight, useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Repo } from '@/db/repo';
import { getRepo } from '@/db';
import { useRepoQuery } from '@/hooks/useRepoQuery';
import { eulReulOnly } from '@/lib/josa';
import { deletePhoto, pickPhoto } from '@/lib/photos';
import { dataChanged } from '@/store/actions';
import { colors, duration, inputText, radius } from '@/theme';
import { Button } from '@/ui/Button';
import { CheckRow } from '@/ui/Checkbox';
import { CameraIcon, CloseIcon } from '@/ui/icons';
import { Header } from '@/ui/Header';
import { EASE, haptic } from '@/ui/motion';
import { Text } from '@/ui/text';

/** 목록에서 브랜드를 누르면 오는 품목 편집(spec.md §5-10) */
export default function BrandEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const reduced = useReducedMotion();
  const read = useCallback((repo: Repo) => repo.getBrand(Number(id)), [id]);
  const brand = useRepoQuery(read);
  const [draft, setDraft] = useState('');

  if (!brand) {
    return (
      <SafeAreaView style={{ flex: 1 }}>
        <Header title="" back />
      </SafeAreaView>
    );
  }

  const add = () => {
    if (!draft.trim()) return;
    getRepo().addItem(brand.id, draft, Date.now());
    haptic.light();
    setDraft('');
    dataChanged();
  };

  const remove = (itemId: number, photoUri: string | null) => {
    const last = brand.items.length === 1;
    const doRemove = () => {
      getRepo().removeItem(itemId, Date.now());
      deletePhoto(photoUri);
      haptic.medium();
      dataChanged();
      if (last) router.back();
    };
    if (last) {
      Alert.alert(
        `'${brand.name}'${eulReulOnly(brand.name)} 지울까요?`,
        '마지막 품목을 지우면 브랜드도 목록에서 빠져요.',
        [
          { text: '취소', style: 'cancel' },
          { text: '지우기', style: 'destructive', onPress: doRemove },
        ],
      );
    } else doRemove();
  };

  const photo = async (itemId: number, old: string | null) => {
    const r = await pickPhoto('library').catch(() => ({ status: 'cancel' as const }));
    if (r.status === 'denied')
      Alert.alert('사진 접근을 허용해 주세요', '설정에서 사진 접근을 허용하면 사진을 붙일 수 있어요.');
    if (r.status !== 'ok') return;
    deletePhoto(old);
    getRepo().setItemPhoto(itemId, r.uri);
    dataChanged({ sync: false });
  };

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <Header title={brand.name} back />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }} keyboardShouldPersistTaps="handled">
        {brand.items.map((item) => (
          <Animated.View
            key={item.id}
            exiting={
              reduced ? FadeOut.duration(duration.toastOut) : SlideOutRight.duration(duration.toastOut).easing(EASE)
            }
            layout={reduced ? undefined : LinearTransition.duration(duration.listRemove).easing(EASE)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              backgroundColor: colors.card,
              borderRadius: radius.input,
              paddingLeft: 12,
            }}>
            <View style={{ flex: 1 }}>
              <CheckRow
                label={item.name}
                checked={item.checkedAt != null}
                onToggle={(next) => {
                  const r = getRepo().setItemChecked(item.id, next, Date.now());
                  dataChanged({ sync: r != null });
                }}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.photoUri ? `${item.name} 사진 바꾸기` : `${item.name} 사진 붙이기`}
              onPress={() => photo(item.id, item.photoUri)}
              style={{
                width: 44,
                height: 44,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 10,
                overflow: 'hidden',
              }}>
              {item.photoUri ? (
                <Image
                  source={{ uri: item.photoUri }}
                  contentFit="cover"
                  style={{ width: 40, height: 40, borderRadius: 8 }}
                />
              ) : (
                <CameraIcon size={20} color={colors.sub} />
              )}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.name} 지우기`}
              onPress={() => remove(item.id, item.photoUri)}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <CloseIcon size={18} color={colors.dim} />
            </Pressable>
          </Animated.View>
        ))}
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={add}
            placeholder="품목 추가"
            placeholderTextColor={colors.dim}
            maxLength={60}
            returnKeyType="done"
            accessibilityLabel="새 품목"
            style={{
              flex: 1,
              height: 52,
              paddingHorizontal: 16,
              borderRadius: radius.input,
              backgroundColor: colors.card,
              ...inputText,
            }}
          />
          <Button label="추가" size="md" onPress={add} disabled={!draft.trim()} style={{ height: 52 }} />
        </View>
        <Text variant="caption" color={colors.dim}>
          체크한 품목은 줄이 그어지고, 모두 체크하면 이 브랜드 알림이 멈춰요.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
