import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActionSheetIOS,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  FadeIn,
  FadeInUp,
  FadeOut,
  LinearTransition,
  SlideOutRight,
  useReducedMotion,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getRepo } from '@/db';
import { SUGGESTED_BRANDS, suggestBrands } from '@/lib/brandSuggest';
import { deletePhoto, pickPhoto } from '@/lib/photos';
import { dataChanged } from '@/store/actions';
import { useUi } from '@/store/ui';
import { colors, duration, inputText, radius } from '@/theme';
import { AdBanner } from '@/ui/ads';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Chip';
import { CameraIcon, CloseIcon, PlusIcon } from '@/ui/icons';
import { EASE, haptic } from '@/ui/motion';
import { Header } from '@/ui/Header';
import { Text } from '@/ui/text';

type Row = { key: number; text: string; photoUri: string | null };

let rowSeq = 0;
const newRow = (): Row => ({ key: ++rowSeq, text: '', photoUri: null });

export default function Register() {
  const reduced = useReducedMotion();
  const showToast = useUi((s) => s.showToast);
  const [recent] = useState(() => getRepo().recentBrands());
  const [brand, setBrand] = useState('');
  const [rows, setRows] = useState<Row[]>(() => [newRow()]);
  const [focused, setFocused] = useState<string | null>(null);

  // 저장하지 않고 나가면 이번에 붙인 사진을 지운다
  const savedRef = useRef(false);
  const rowsRef = useRef(rows);
  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);
  useEffect(
    () => () => {
      if (!savedRef.current) rowsRef.current.forEach((r) => deletePhoto(r.photoUri));
    },
    [],
  );

  const suggestions = focused === 'brand' ? suggestBrands(brand, recent) : [];
  const ready = brand.trim() !== '' && rows.some((r) => r.text.trim() !== '');

  const pickBrand = (name: string) => {
    haptic.light();
    setBrand(name);
  };

  const addRow = () => {
    haptic.light();
    setRows((rs) => [...rs, newRow()]);
  };
  const removeRow = (key: number) => {
    deletePhoto(rows.find((r) => r.key === key)?.photoUri);
    setRows((rs) => {
      const next = rs.filter((r) => r.key !== key);
      return next.length ? next : [newRow()];
    });
  };
  const setRow = (key: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const attachPhoto = (key: number) => {
    const run = async (source: 'library' | 'camera') => {
      const r = await pickPhoto(source).catch(() => ({ status: 'cancel' as const }));
      if (r.status === 'denied') {
        Alert.alert('사진 접근을 허용해 주세요', '설정에서 사진 접근을 허용하면 사려는 물건 사진을 붙일 수 있어요.');
      } else if (r.status === 'ok') {
        const old = rows.find((x) => x.key === key)?.photoUri;
        deletePhoto(old);
        setRow(key, { photoUri: r.uri });
      }
    };
    const options = ['사진 보관함에서 고르기', '사진 찍기', '취소'];
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions({ options, cancelButtonIndex: 2 }, (i) => {
        if (i === 0) run('library');
        if (i === 1) run('camera');
      });
    } else {
      Alert.alert('사진 붙이기', undefined, [
        { text: options[0], onPress: () => run('library') },
        { text: options[1], onPress: () => run('camera') },
        { text: '취소', style: 'cancel' },
      ]);
    }
  };

  const save = () => {
    if (!ready) return;
    const name = brand.trim();
    getRepo().addBrandWithItems(
      name,
      rows.filter((r) => r.text.trim()).map((r) => ({ name: r.text, photoUri: r.photoUri })),
      Date.now(),
    );
    // 빈 줄에 붙인 사진은 지운다
    rows.filter((r) => !r.text.trim()).forEach((r) => deletePhoto(r.photoUri));
    savedRef.current = true;
    dataChanged();
    showToast({ text: `'${name}' 등록 완료!`, actionLabel: '보러가기 ›', href: '/', kind: 'success' });
    router.back();
  };

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Header title="사야 할 것 추가" back />
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, gap: 24 }}
          keyboardShouldPersistTaps="handled">
          <View style={{ gap: 10 }}>
            <Text variant="bodyBold" style={{ fontSize: 14 }} nativeID="brandLabel">
              어디서 살까요?
            </Text>
            <Field focused={focused === 'brand'}>
              <TextInput
                value={brand}
                onChangeText={setBrand}
                onFocus={() => setFocused('brand')}
                onBlur={() => setFocused(null)}
                placeholder="예: 다이소"
                placeholderTextColor={colors.dim}
                accessibilityLabelledBy="brandLabel"
                maxLength={40}
                returnKeyType="next"
                style={inputStyle}
              />
            </Field>
            {suggestions.length ? (
              <Animated.View entering={FadeIn.duration(duration.press)} style={{ gap: 2 }}>
                {suggestions.map((s) => (
                  <Pressable
                    key={s}
                    onPress={() => pickBrand(s)}
                    accessibilityRole="button"
                    accessibilityLabel={`${s} 고르기`}
                    style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
                    <Text color={colors.sub}>{s}</Text>
                  </Pressable>
                ))}
              </Animated.View>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {SUGGESTED_BRANDS.map((name) => (
                <Chip key={name} label={name} selected={brand.trim() === name} onPress={() => pickBrand(name)} />
              ))}
            </View>
            {recent.length ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Text variant="caption" color={colors.sub}>
                  최근
                </Text>
                {recent.slice(0, 15).map((r, i) => (
                  <Pressable
                    key={r}
                    onPress={() => pickBrand(r)}
                    hitSlop={14}
                    accessibilityRole="button"
                    accessibilityLabel={`최근 ${r}`}>
                    <Text variant="caption" color={colors.sub}>
                      {i > 0 ? '· ' : ''}
                      {r}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>

          {/* 두 입력 섹션 사이. 저장 버튼 바로 옆에 두면 잘못 누르기 쉬워서 옮겼다. */}
          <AdBanner placement="register" />

          <View style={{ gap: 10 }}>
            <Text variant="bodyBold" style={{ fontSize: 14 }}>
              무엇을 살까요?
            </Text>
            {rows.map((row, i) => (
              <Animated.View
                key={row.key}
                entering={reduced ? FadeIn.duration(duration.rowIn) : FadeInUp.duration(duration.rowIn).easing(EASE)}
                exiting={
                  reduced ? FadeOut.duration(duration.toastOut) : SlideOutRight.duration(duration.toastOut).easing(EASE)
                }
                layout={reduced ? undefined : LinearTransition.duration(duration.listRemove).easing(EASE)}>
                <Field focused={focused === `row${row.key}`} height={60}>
                  <TextInput
                    value={row.text}
                    onChangeText={(t) => setRow(row.key, { text: t })}
                    onFocus={() => setFocused(`row${row.key}`)}
                    onBlur={() => setFocused(null)}
                    placeholder={i === 0 ? '무엇을 살까요? (예: 건전지 AA)' : '예: 수세미'}
                    placeholderTextColor={colors.dim}
                    accessibilityLabel={`품목 ${i + 1}`}
                    maxLength={60}
                    style={inputStyle}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={row.photoUri ? '사진 바꾸기' : '사진 붙이기'}
                    onPress={() => attachPhoto(row.key)}
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 10,
                      borderWidth: row.photoUri ? 0 : 1,
                      borderStyle: 'dashed',
                      borderColor: '#4A535E',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                    }}>
                    {row.photoUri ? (
                      <Image source={{ uri: row.photoUri }} contentFit="cover" style={{ width: 44, height: 44 }} />
                    ) : (
                      <CameraIcon size={20} color={colors.sub} />
                    )}
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${row.text || '빈 품목'} 지우기`}
                    onPress={() => removeRow(row.key)}
                    style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                    <CloseIcon size={18} color={colors.dim} />
                  </Pressable>
                </Field>
              </Animated.View>
            ))}
            <Pressable
              onPress={addRow}
              accessibilityRole="button"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                height: 48,
                paddingHorizontal: 16,
                borderRadius: radius.input,
                borderWidth: 1,
                borderStyle: 'dashed',
                borderColor: colors.line,
              }}>
              <PlusIcon size={18} color={colors.sub} />
              <Text color={colors.sub}>품목 추가</Text>
            </Pressable>
          </View>
        </ScrollView>
        <View style={{ paddingHorizontal: 20, paddingTop: 12, gap: 12 }}>
          <Button label="저장" onPress={save} disabled={!ready} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const inputStyle = { ...inputText, flex: 1, height: '100%' as const };

function Field({ children, focused, height = 52 }: { children: React.ReactNode; focused: boolean; height?: number }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        height,
        paddingLeft: 16,
        paddingRight: 4,
        borderRadius: radius.input,
        backgroundColor: colors.card,
        borderWidth: 1.5,
        borderColor: focused ? colors.lime : 'transparent',
      }}>
      {children}
    </View>
  );
}
