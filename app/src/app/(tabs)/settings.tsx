import { Link } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '@/theme';
import { Text } from '@/ui/text';

export default function Screen() {
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <View style={{ padding: 20, gap: 16 }}>
        <Text variant="title">설정</Text>
        <Link href="/debug">
          <Text color={colors.sub}>지오펜스 확인(시험판)</Text>
        </Link>
      </View>
    </SafeAreaView>
  );
}
