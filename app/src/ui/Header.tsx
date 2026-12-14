import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { colors } from '@/theme';

import { ChevronLeftIcon } from './icons';
import { Text } from './text';

export function Header({ title, back, right }: { title: string; back?: boolean; right?: ReactNode }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: back ? 8 : 20,
        paddingVertical: 8,
        minHeight: 56,
      }}>
      {back ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="뒤로"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <ChevronLeftIcon color={colors.text} />
        </Pressable>
      ) : null}
      <Text variant={back ? 'heading' : 'title'} style={{ flex: 1 }} accessibilityRole="header">
        {title}
      </Text>
      {right}
    </View>
  );
}
