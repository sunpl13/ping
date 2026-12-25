import { Redirect, router, Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';

import { getRepo } from '@/db';
import { useLocationTracking } from '@/hooks/useLocationTracking';
import { QUICK_ADD_HREF, takeDeferredQuickAdd } from '@/quickAction/route';

import { BellIcon, GearIcon, ListIcon, MapIcon } from '@/ui/icons';
import { colors, fonts, noFontPadding } from '@/theme';

// 하단 탭 4개. spec.md §6-1: 탭 전환은 움직이지 않는다.
// iOS는 시스템 탭 바를 써서 iOS 26 이상에서 리퀴드 글래스로 그린다. Android는 기존 JS 탭 바.
// 스크롤 아래 여백은 시스템 자동 인셋 대신 각 화면이 useTabBarInset()으로 직접 넣는다.
export default function TabsLayout() {
  const onboarded = getRepo().getSettings().onboarded;
  if (!onboarded) return <Redirect href="/onboarding/1" />;
  return <TabsWithTracking />;
}

function TabsWithTracking() {
  useLocationTracking();
  // 온보딩 전에 빠른 실행 "살 것 추가"를 눌렀으면, 온보딩을 마치고 여기 처음 왔을 때 등록 화면을 연다
  useEffect(() => {
    if (takeDeferredQuickAdd()) router.push(QUICK_ADD_HREF);
  }, []);
  return Platform.OS === 'ios' ? <IosTabs /> : <JsTabs />;
}

function IosTabs() {
  return (
    <NativeTabs tintColor={colors.lime} iconColor={{ default: colors.sub, selected: colors.lime }}>
      <NativeTabs.Trigger name="index" contentStyle={{ backgroundColor: colors.bg }} disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={{ default: 'map', selected: 'map.fill' }} />
        <NativeTabs.Trigger.Label>지도</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="list" contentStyle={{ backgroundColor: colors.bg }} disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf="checklist" />
        <NativeTabs.Trigger.Label>목록</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="alerts" contentStyle={{ backgroundColor: colors.bg }} disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={{ default: 'bell', selected: 'bell.fill' }} />
        <NativeTabs.Trigger.Label>알림</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings" contentStyle={{ backgroundColor: colors.bg }} disableAutomaticContentInsets>
        <NativeTabs.Trigger.Icon sf={{ default: 'gearshape', selected: 'gearshape.fill' }} />
        <NativeTabs.Trigger.Label>설정</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

function JsTabs() {
  return (
    <View style={{ flex: 1 }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          animation: 'none',
          tabBarActiveTintColor: colors.lime,
          tabBarInactiveTintColor: colors.dim,
          tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.line },
          tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11, ...noFontPadding },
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
    </View>
  );
}
