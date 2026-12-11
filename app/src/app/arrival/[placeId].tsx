import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getRepo } from '@/db';
import { Text } from '@/ui/text';

// 도착 화면 자리. 체크·그만 알리기·광고는 단계 4·6에서 채운다.
export default function Arrival() {
  const { placeId } = useLocalSearchParams<{ placeId: string }>();
  const place = placeId ? getRepo().getPlace(placeId) : null;
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <View style={{ padding: 20, gap: 8 }}>
        <Text variant="title">{place?.name ?? '지점 정보를 찾지 못했어요'}</Text>
      </View>
    </SafeAreaView>
  );
}
