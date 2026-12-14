import { useLocalSearchParams } from 'expo-router';
import { ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TERMS, type TermsKind } from '@/lib/terms';
import { colors } from '@/theme';
import { Header } from '@/ui/Header';
import { Text } from '@/ui/text';

export default function Terms() {
  const { kind } = useLocalSearchParams<{ kind: TermsKind }>();
  const t = TERMS[kind as TermsKind] ?? TERMS.service;
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <Header title={t.title} back />
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <Text color={colors.sub}>{t.body}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}
