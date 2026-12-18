import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActionSheetIOS, Alert, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getRepo } from '@/db';
import { BrandPicker } from '@/features/register/BrandPicker';
import { ItemRows, type Row } from '@/features/register/ItemRows';
import { nearestInside } from '@/geofence/select';
import { normalizeBrand } from '@/lib/brand';
import { formatDistance } from '@/lib/geo';
import { iGa } from '@/lib/josa';
import { deletePhoto, pickPhoto } from '@/lib/photos';
import { dataChanged } from '@/store/actions';
import { useLocationStore } from '@/store/location';
import { useUi } from '@/store/ui';
import { AdBanner } from '@/ui/ads';
import { Button } from '@/ui/Button';
import { haptic } from '@/ui/motion';
import { Header } from '@/ui/Header';

/**
 * 등록할 때 이미 반경 안이면 OS 진입 이벤트를 무시하므로(engine.ts INITIAL_ENTER_GRACE_MS) 알림이 오지 않는다.
 * 대신 앱 안 토스트로 알리고, 누르면 지도에서 그 지점을 골라 보여 준다.
 */
function announceNearby(brandName: string) {
  const me = useLocationStore.getState().me;
  if (!me) return;
  const repo = getRepo();
  const hit = nearestInside(me, repo.placesForBrands([normalizeBrand(brandName)]), {
    mutedPlaceIds: new Set(repo.mutedPlaces().map((m) => m.placeId)),
    radiusM: repo.getSettings().radiusM,
  });
  if (!hit) return;
  const placeName = hit.place.name.trim() || brandName;
  useUi.getState().showToast({
    text: `지금 ${iGa(placeName)} ${formatDistance(hit.distanceM)} 거리에 있어요`,
    actionLabel: '지도에서 보기 ›',
    href: `/?focus=${encodeURIComponent(hit.place.id)}`,
    kind: 'info',
  });
}

let rowSeq = 0;
const newRow = (): Row => ({ key: ++rowSeq, text: '', photoUri: null });

export default function Register() {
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

  const ready = brand.trim() !== '' && rows.some((r) => r.text.trim() !== '');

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
    dataChanged().then((out) => {
      if (out && out.status !== 'no_location' && out.status !== 'no_brands') announceNearby(name);
    });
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
          <BrandPicker brand={brand} setBrand={setBrand} recent={recent} focused={focused} setFocused={setFocused} />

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
