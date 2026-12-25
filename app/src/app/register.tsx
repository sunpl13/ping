import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActionSheetIOS, Alert, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { track } from '@/analytics';
import { getRepo } from '@/db';
import { BrandPicker } from '@/features/register/BrandPicker';
import { ItemRows, type Row } from '@/features/register/ItemRows';
import { PlacePicker } from '@/features/register/PlacePicker';
import { placeNorm } from '@/db/repo';
import { nearbyOnRegisterQueued } from '@/geofence/native';
import { normalizeBrand } from '@/lib/brand';
import { formatDistance, type LatLng } from '@/lib/geo';
import { iGa } from '@/lib/josa';
import { deletePhoto, pickPhoto } from '@/lib/photos';
import type { SearchResult } from '@/places/api';
import { deferQuickAdd, registerSource } from '@/quickAction/route';
import { dataChanged } from '@/store/actions';
import { useUi } from '@/store/ui';
import { colors, radius } from '@/theme';
import { AdBanner } from '@/ui/ads';
import { Button } from '@/ui/Button';
import { haptic } from '@/ui/motion';
import { Header } from '@/ui/Header';
import { Segmented } from '@/ui/Segmented';
import { Text } from '@/ui/text';

/**
 * 등록할 때 이미 반경 안이면 OS 진입 이벤트를 무시하므로(engine.ts INITIAL_ENTER_GRACE_MS) 알림이 오지 않는다.
 * 대신 앱 안 토스트로 알리고, 누르면 지도에서 그 지점을 골라 보여 준다.
 */
async function announceNearby(brandName: string, brandNorm: string, me: LatLng) {
  const hit = await nearbyOnRegisterQueued(me, brandNorm);
  if (!hit) return;
  const placeName = hit.place.name.trim() || brandName;
  useUi.getState().showToast({
    text: `지금 ${iGa(placeName)} ${formatDistance(hit.distanceM)} 거리에 있어요`,
    actionLabel: '지도에서 보기 ›',
    href: `/?focus=${encodeURIComponent(hit.place.id)}&brand=${encodeURIComponent(hit.place.brandNorm)}`,
    kind: 'info',
  });
}

let rowSeq = 0;
const newRow = (): Row => ({ key: ++rowSeq, text: '', photoUri: null });

/**
 * 빠른 실행(Android 딥링크)은 온보딩 확인 없이 여기로 바로 들어올 수 있다. 온보딩 전이면 온보딩으로 보내고,
 * 마친 뒤 등록 화면을 다시 연다(src/quickAction/route.ts).
 */
export default function RegisterRoute() {
  const { source: sourceParam } = useLocalSearchParams<{ source?: string }>();
  const source = registerSource(sourceParam);
  const [onboarded] = useState(() => getRepo().getSettings().onboarded);
  useEffect(() => {
    if (onboarded) return;
    if (source === 'quick_action') deferQuickAdd();
    if (router.canGoBack()) router.back();
    else router.replace('/onboarding/1');
  }, [onboarded, source]);
  if (!onboarded) return null;
  return <Register source={source} />;
}

function Register({ source }: { source: 'quick_action' | 'app' }) {
  const showToast = useUi((s) => s.showToast);
  const [recent] = useState(() => getRepo().recentBrands());
  // 모드를 바꿔도 각 모드에서 입력한 값은 지우지 않는다
  const [mode, setMode] = useState<'near' | 'place'>('near');
  const [brand, setBrand] = useState('');
  const [picked, setPicked] = useState<SearchResult | null>(null);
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

  const name = mode === 'near' ? brand.trim() : (picked?.name ?? '');
  const ready = name !== '' && rows.some((r) => r.text.trim() !== '');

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
    const items = rows.filter((r) => r.text.trim()).map((r) => ({ name: r.text, photoUri: r.photoUri }));
    const placeMode = mode === 'place' && picked;
    if (placeMode) getRepo().addPlaceWithItems(picked, items, Date.now());
    else getRepo().addBrandWithItems(name, items, Date.now());
    // 특정 지점으로 등록한 브랜드는 키가 브랜드명이 아니라 place:<카카오ID>다(repo.ts placeNorm)
    const norm = placeMode ? placeNorm(picked.kakaoId) : normalizeBrand(name);
    // 빈 줄에 붙인 사진은 지운다
    rows.filter((r) => !r.text.trim()).forEach((r) => deletePhoto(r.photoUri));
    savedRef.current = true;
    track({ name: 'register_completed', source });
    dataChanged().then((out) => {
      // 토스트는 덤이다. 판정 중 저장소 오류가 나도 등록은 끝났으니 토스트만 건너뛴다.
      if (out && out.status !== 'no_location' && out.status !== 'no_brands')
        announceNearby(name, norm, out.me).catch(() => {});
    });
    showToast({ text: `'${name}' 등록 완료!`, actionLabel: '보러가기 ›', href: '/', kind: 'success' });
    // 빠른 실행(딥링크)으로 앱을 켜면 아래에 깔린 화면이 없다
    if (router.canGoBack()) router.back();
    else router.replace('/');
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
            {/* 설정 화면과 달리 바탕색 위에 놓이므로 테두리로 칸을 보인다 */}
            <View style={{ borderWidth: 1, borderColor: colors.line, borderRadius: radius.input, marginBottom: 2 }}>
              <Segmented
                options={[
                  { label: '근처 아무 곳', value: 'near' as const },
                  { label: '특정 장소', value: 'place' as const },
                ]}
                value={mode}
                onChange={setMode}
              />
            </View>
            {/* 숨긴 쪽도 그려 두어 모드를 오가도 검색어·결과가 남게 한다 */}
            <View style={{ display: mode === 'near' ? 'flex' : 'none' }}>
              <BrandPicker
                brand={brand}
                setBrand={setBrand}
                recent={recent}
                focused={focused}
                setFocused={setFocused}
              />
            </View>
            <View style={{ display: mode === 'place' ? 'flex' : 'none' }}>
              <PlacePicker picked={picked} setPicked={setPicked} />
            </View>
          </View>

          {/* 두 입력 섹션 사이. 저장 버튼 바로 옆에 두면 잘못 누르기 쉬워서 옮겼다. */}
          <AdBanner placement="register" />

          <ItemRows
            rows={rows}
            focused={focused}
            setFocused={setFocused}
            setRow={setRow}
            attachPhoto={attachPhoto}
            removeRow={removeRow}
            addRow={addRow}
          />
        </ScrollView>
        <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16, gap: 12 }}>
          <Button label="저장" onPress={save} disabled={!ready} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
