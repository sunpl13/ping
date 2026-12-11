import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { requestBrand } from '@/places/brandRequest';
import { useUi } from '@/store/ui';
import { colors, fonts, radius } from '@/theme';
import { Button } from '@/ui/Button';
import { Header } from '@/ui/Header';
import { Text } from '@/ui/text';

/** 설정 > "이 브랜드도 추가해 주세요" */
export default function RequestBrand() {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  // 모달 위에서는 토스트가 가려지므로 실패는 화면 안에 적는다
  const [error, setError] = useState(false);
  const showToast = useUi((s) => s.showToast);
  const send = async () => {
    setBusy(true);
    const r = await requestBrand(name);
    setBusy(false);
    if (r === 'failed') {
      setError(true);
      return;
    }
    showToast({ text: '요청을 보냈어요', kind: 'success' });
    router.back();
  };
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <Header title="이 브랜드도 추가해 주세요" back />
      <View style={{ padding: 20, gap: 12 }}>
        <Text color={colors.sub}>지도에 나오지 않는 브랜드나 가게 이름을 적어 주세요.</Text>
        <TextInput
          value={name}
          onChangeText={(t) => {
            setName(t);
            setError(false);
          }}
          placeholder="예: 가상문구"
          placeholderTextColor={colors.dim}
          maxLength={40}
          accessibilityLabel="브랜드 이름"
          style={{
            height: 52,
            paddingHorizontal: 16,
            borderRadius: radius.input,
            backgroundColor: colors.card,
            color: colors.text,
            fontFamily: fonts.regular,
            fontSize: 16,
          }}
        />
        {error ? (
          <Text variant="caption" color={colors.danger} accessibilityLiveRegion="polite">
            요청을 보내지 못했어요. 잠시 뒤 다시 해 주세요
          </Text>
        ) : null}
        <Button label="요청 보내기" onPress={send} disabled={!name.trim()} loading={busy} />
      </View>
    </SafeAreaView>
  );
}
