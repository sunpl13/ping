import { Link } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SHOW_TRIAL_TOOLS } from '@/lib/flags';
import { colors } from '@/theme';
import { Text } from '@/ui/text';

export default function Screen() {
  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <View style={{ padding: 20, gap: 16 }}>
        <Text variant="title">설정</Text>
        {SHOW_TRIAL_TOOLS ? (
          <Link href="/debug">
            <Text color={colors.sub}>지오펜스 확인(시험판)</Text>
          </Link>
        ) : null}
      </View>
    </SafeAreaView>
  );
}
