import { Tabs } from 'expo-router';

import { BellIcon, GearIcon, ListIcon, MapIcon } from '@/ui/icons';
import { colors, fonts } from '@/theme';

// 하단 탭 4개. spec.md §6-1: 탭 전환은 움직이지 않는다.
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: 'none',
        tabBarActiveTintColor: colors.lime,
        tabBarInactiveTintColor: colors.dim,
        tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.line },
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11 },
        sceneStyle: { backgroundColor: colors.bg },
      }}>
      <Tabs.Screen
        name="index"
        options={{ title: '지도', tabBarIcon: ({ color }) => <MapIcon color={String(color)} /> }}
      />
      <Tabs.Screen
        name="list"
        options={{ title: '목록', tabBarIcon: ({ color }) => <ListIcon color={String(color)} /> }}
      />
      <Tabs.Screen
        name="alerts"
        options={{ title: '알림', tabBarIcon: ({ color }) => <BellIcon color={String(color)} /> }}
      />
      <Tabs.Screen
        name="settings"
        options={{ title: '설정', tabBarIcon: ({ color }) => <GearIcon color={String(color)} /> }}
      />
    </Tabs>
  );
}
