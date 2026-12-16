import * as Clipboard from 'expo-clipboard';
import { Directory, Paths } from 'expo-file-system';
import { Link, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, AppState, Pressable, ScrollView, View } from 'react-native';
import Animated, { cubicBezier, useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getRepo } from '@/db';
import type { Repo } from '@/db/repo';
import { stopAllGeofences } from '@/geofence/native';
import { useRepoQuery } from '@/hooks/useRepoQuery';
import { useTabBarInset } from '@/hooks/useTabBarInset';
import { SHOW_TRIAL_TOOLS } from '@/lib/flags';
import { formatClock, formatHHMM, pauseUntilTomorrow, type Settings } from '@/lib/settings';
import { dataChanged } from '@/store/actions';
import { useUi } from '@/store/ui';
import { colors, duration, fonts, radius } from '@/theme';
import { Header } from '@/ui/Header';
import { ChevronRightIcon } from '@/ui/icons';
import { haptic } from '@/ui/motion';
import { Text } from '@/ui/text';
import { TimeWindowPicker } from '@/ui/TimeWindowPicker';

const CONTACT_EMAIL = process.env.EXPO_PUBLIC_CONTACT_EMAIL ?? '';

// 렌더 중 Date.now()를 부르지 않도록 읽을 때 "오늘은 알림 끄기"가 켜져 있는지 함께 판단한다.
// 날짜가 지나 pausedUntil이 지났으면 꺼진 것으로 보인다.
const readSettings = (repo: Repo) => {
  const settings = repo.getSettings();
  const paused = Date.now() < settings.pausedUntil;
  return { settings, muted: repo.mutedPlaces(), paused, resumeText: paused ? resumeText(settings.pausedUntil) : '' };
};

// 켠 시점 기기 시간대의 다음 날 0시까지 끈다. 그 뒤 시간대를 바꿔서 지금 시간대로 0시가 아니면 실제로 켜지는 시각을 보여 준다.
function resumeText(until: number): string {
  const d = new Date(until);
  const min = d.getHours() * 60 + d.getMinutes();
  return min === 0 ? '내일 0시에 다시 켜져요' : `${formatClock(min)}에 다시 켜져요`;
}

/** 설정 탭(spec.md §5-11). 선택 칸은 0.2초 동안 옆으로 미끄러진다(§6-1). */
export default function SettingsScreen() {
  const { settings, muted, paused, resumeText: resumeLabel } = useRepoQuery(readSettings);
  const tabInset = useTabBarInset();
  const showToast = useUi((s) => s.showToast);
  const bumpData = useUi((s) => s.bumpData);
  const [windowOpen, setWindowOpen] = useState(false);

  // 켜 둔 채 이 화면을 보고 있다가 다시 켜지는 시각이 지나면 다시 읽어 꺼진 것으로 보이게 한다.
  // 잠금 등으로 타이머가 늦으면 앱이 앞으로 돌아올 때 확인한다.
  const { pausedUntil } = settings;
  useEffect(() => {
    if (!paused) return;
    const check = () => {
      if (Date.now() >= pausedUntil) bumpData();
    };
    const timer = setTimeout(check, pausedUntil - Date.now() + 1000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') check();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [paused, pausedUntil, bumpData]);

  const set = <K extends keyof Settings>(key: K, value: Settings[K], sync: boolean) => {
    getRepo().setSetting(key, value);
    dataChanged({ sync });
  };

  const contact = () => {
    if (!CONTACT_EMAIL) {
      Alert.alert('문의하기', '문의 메일 주소를 준비하고 있어요.');
      return;
    }
    Alert.alert('문의하기', CONTACT_EMAIL, [
      { text: '닫기', style: 'cancel' },
      {
        text: '주소 복사',
        onPress: async () => {
          await Clipboard.setStringAsync(CONTACT_EMAIL);
          showToast({ text: '메일 주소를 복사했어요', kind: 'info' });
        },
      },
    ]);
  };

  const wipe = () => {
    Alert.alert('내 데이터를 모두 지울까요?', '등록한 브랜드·품목·사진·알림 내역이 모두 지워지고 되돌릴 수 없어요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '모두 지우기',
        style: 'destructive',
        onPress: async () => {
          getRepo().wipeUserData();
          try {
            const dir = new Directory(Paths.document, 'photos');
            if (dir.exists) dir.delete();
          } catch {
            // 사진 폴더가 없으면 무시
          }
          await stopAllGeofences();
          dataChanged({ sync: false });
          showToast({ text: '내 데이터를 모두 지웠어요', kind: 'info' });
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <Header title="설정" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: tabInset + 32, gap: 12 }}>
        <Section title="오늘은 알림 끄기">
          <Segmented
            options={[
              { label: '알림 받기', value: 'off' as const },
              { label: '오늘은 끄기', value: 'on' as const },
            ]}
            value={paused ? 'on' : 'off'}
            // 지오펜스는 그대로 두고 알림 직전에 검사한다(gate.ts)
            onChange={(v) => set('pausedUntil', v === 'on' ? pauseUntilTomorrow(new Date()) : 0, false)}
          />
          {paused ? (
            <Text variant="caption" color={colors.sub}>
              {resumeLabel}
            </Text>
          ) : null}
        </Section>

        <Section title="알림 반경">
          <Segmented
            options={[
              { label: '100m', value: 100 as const },
              { label: '300m', value: 300 as const },
            ]}
            value={settings.radiusM}
            onChange={(v) => set('radiusM', v, true)}
          />
          <Text variant="caption" color={colors.sub}>
            {settings.radiusM === 300
              ? '300m는 걸어서 4분쯤 되는 거리예요. 조금 일찍 알려 드려요.'
              : '100m는 매장이 거의 보이는 거리예요.'}
          </Text>
        </Section>

        <Section title="같은 브랜드 다시 알림">
          <Segmented
            options={[
              { label: '1시간 뒤', value: 'hour' as const },
              { label: '하루 뒤', value: 'day' as const },
            ]}
            value={settings.cooldown}
            onChange={(v) => set('cooldown', v, false)}
          />
        </Section>

        <Section title="알림 시간대">
          <Pressable
            onPress={() => setWindowOpen((o) => !o)}
            accessibilityRole="button"
            accessibilityState={{ expanded: windowOpen }}
            style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}>
            <Text variant="number" style={{ flex: 1, fontSize: 17 }}>
              {formatHHMM(settings.windowStartMin)} –{' '}
              {settings.windowEndMin >= 1440 ? '24:00' : formatHHMM(settings.windowEndMin)}
            </Text>
            <Text variant="caption" color={colors.sub}>
              {windowOpen ? '닫기' : '바꾸기'}
            </Text>
          </Pressable>
          {windowOpen ? (
            <TimeWindowPicker
              startMin={settings.windowStartMin}
              endMin={settings.windowEndMin}
              onChange={(s, e) => {
                const repo = getRepo();
                repo.setSetting('windowStartMin', s);
                repo.setSetting('windowEndMin', e);
                dataChanged({ sync: false });
              }}
            />
          ) : null}
        </Section>

        <Section title="그만 알린 지점">
          {muted.length === 0 ? (
            <Text color={colors.sub}>그만 알린 지점이 없어요</Text>
          ) : (
            muted.map((m) => (
              <View key={m.placeId} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}>
                <Text style={{ flex: 1 }}>{m.placeName}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${m.placeName} 다시 알리기`}
                  onPress={() => {
                    getRepo().unmutePlace(m.placeId);
                    dataChanged();
                  }}
                  style={{ minHeight: 44, justifyContent: 'center', paddingLeft: 12 }}>
                  <Text variant="caption" color={colors.lime}>
                    다시 알리기
                  </Text>
                </Pressable>
              </View>
            ))
          )}
        </Section>

        <View style={{ backgroundColor: colors.card, borderRadius: radius.card, overflow: 'hidden' }}>
          <LinkRow
            label="약관 및 개인정보 처리방침"
            onPress={() => router.push({ pathname: '/terms/[kind]', params: { kind: 'privacy' } })}
          />
          <LinkRow label="이 브랜드도 추가해 주세요 (요청 보내기)" onPress={() => router.push('/request')} />
          <LinkRow label="문의하기" onPress={contact} />
          <LinkRow label="내 데이터 모두 지우기" danger onPress={wipe} />
        </View>

        {SHOW_TRIAL_TOOLS ? (
          <Link href="/debug" style={{ padding: 8 }}>
            <Text variant="caption" color={colors.dim}>
              지오펜스 확인(시험판)
            </Text>
          </Link>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ backgroundColor: colors.card, borderRadius: radius.card, padding: 16, gap: 10 }}>
      <Text variant="bodyBold">{title}</Text>
      {children}
    </View>
  );
}

// 선택 칸이 옆으로 미끄러진다. 칸 너비는 같으므로 위치(translateX)만 바꾼다. 글자색은 함께 바뀐다.
const SEGMENT_EASE = cubicBezier(0.77, 0, 0.175, 1);

function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const reduced = useReducedMotion();
  const [segW, setSegW] = useState(0);
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const ms = duration.segment;
  return (
    <View
      accessibilityRole="radiogroup"
      onLayout={(e) => setSegW((e.nativeEvent.layout.width - 8) / options.length)}
      style={{ flexDirection: 'row', backgroundColor: colors.bg, borderRadius: radius.input, padding: 4 }}>
      {segW ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 4,
            bottom: 4,
            left: 4,
            width: segW,
            borderRadius: 10,
            backgroundColor: colors.lime,
            transform: [{ translateX: index * segW }],
            // 동작 줄이기면 미끄러지지 않고 바로 옮긴다
            transitionProperty: 'transform',
            transitionDuration: reduced ? 0 : ms,
            transitionTimingFunction: SEGMENT_EASE,
          }}
        />
      ) : null}
      {options.map((o, i) => {
        const on = i === index;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (on) return;
              haptic.select();
              onChange(o.value);
            }}
            style={{
              flex: 1,
              minHeight: 44,
              borderRadius: 10,
              alignItems: 'center',
              justifyContent: 'center',
              // 너비를 재기 전에는 칸 배경으로 선택을 보인다
              backgroundColor: on && !segW ? colors.lime : 'transparent',
            }}>
            <Animated.Text
              style={{
                fontFamily: fonts.bold,
                fontSize: 15,
                lineHeight: 22,
                color: on ? colors.onLime : colors.sub,
                transitionProperty: 'color',
                transitionDuration: ms,
                transitionTimingFunction: SEGMENT_EASE,
              }}>
              {o.label}
            </Animated.Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function LinkRow({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 52,
        paddingHorizontal: 16,
        borderBottomWidth: 1,
        borderColor: colors.line,
      }}>
      <Text style={{ flex: 1 }} color={danger ? colors.danger : colors.text}>
        {label}
      </Text>
      {!danger ? <ChevronRightIcon size={18} color={colors.dim} /> : null}
    </Pressable>
  );
}
