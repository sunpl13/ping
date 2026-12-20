import * as Location from 'expo-location';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Linking, Platform, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getRepo } from '@/db';
import { readPerms } from '@/hooks/useLocationTracking';
import { locationAccess } from '@/lib/locationPerm';
import { track } from '@/metrics';
import { DEFAULT_SETTINGS } from '@/lib/settings';
import type { TermsKind } from '@/lib/terms';
import { requestNotificationPermission } from '@/notify';
import { useLocationStore } from '@/store/location';
import { colors, radius } from '@/theme';
import { Button } from '@/ui/Button';
import { SelectCircle } from '@/ui/Checkbox';
import { BellIcon, LocateIcon } from '@/ui/icons';
import { Logo } from '@/ui/Logo';
import { Text } from '@/ui/text';
import { TimeWindowPicker } from '@/ui/TimeWindowPicker';

const TOTAL = 4;

export default function Onboarding() {
  const { step } = useLocalSearchParams<{ step: string }>();
  const n = Math.min(Math.max(Number(step) || 1, 1), TOTAL);
  const go = (next: number) => router.replace({ pathname: '/onboarding/[step]', params: { step: String(next) } });
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
        <Text variant="number" color={colors.sub} accessibilityLabel={`${TOTAL}단계 중 ${n}단계`}>
          {n} / {TOTAL}
        </Text>
      </View>
      {n === 1 ? <Terms onNext={() => go(2)} /> : null}
      {n === 2 ? <Permissions onNext={() => go(3)} /> : null}
      {n === 3 ? <Window onNext={() => go(4)} /> : null}
      {n === 4 ? <Ready /> : null}
    </SafeAreaView>
  );
}

function Body({ children, footer }: { children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <View style={{ flex: 1, padding: 20, justifyContent: 'space-between' }}>
      <View style={{ gap: 16 }}>{children}</View>
      <View style={{ gap: 8 }}>{footer}</View>
    </View>
  );
}

const TERM_ROWS: { kind: TermsKind; label: string }[] = [
  { kind: 'service', label: '(필수) 서비스 이용약관' },
  { kind: 'privacy', label: '(필수) 개인정보 처리방침' },
  { kind: 'location', label: '(필수) 위치정보 이용약관' },
];

// spec.md §5-1: 셋 다 체크해야 다음 버튼이 켜진다.
function Terms({ onNext }: { onNext: () => void }) {
  const [agreed, setAgreed] = useState<Record<TermsKind, boolean>>({ service: false, privacy: false, location: false });
  const all = TERM_ROWS.every((r) => agreed[r.kind]);
  return (
    <Body footer={<Button label="다음" onPress={onNext} disabled={!all} />}>
      <Logo />
      <Text variant="title">{'사야 할 것을 적어 두면,\n근처를 지날 때 알려 드릴게요'}</Text>
      <Text color={colors.sub}>시작하려면 아래 약관에 동의해 주세요.</Text>
      <View style={{ backgroundColor: colors.card, borderRadius: radius.card, padding: 16, gap: 4 }}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: all }}
          onPress={() => setAgreed({ service: !all, privacy: !all, location: !all })}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
          <SelectCircle selected={all} />
          <Text variant="bodyBold">전체 동의</Text>
        </Pressable>
        <View style={{ height: 1, backgroundColor: colors.line, marginVertical: 4 }} />
        {TERM_ROWS.map((r) => (
          <View key={r.kind} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: agreed[r.kind] }}
              onPress={() => setAgreed((a) => ({ ...a, [r.kind]: !a[r.kind] }))}
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
              <SelectCircle selected={agreed[r.kind]} />
              <Text>{r.label}</Text>
            </Pressable>
            <Link href={{ pathname: '/terms/[kind]', params: { kind: r.kind } }} asChild>
              <Pressable
                accessibilityRole="link"
                style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end' }}>
                <Text variant="caption" color={colors.sub}>
                  보기
                </Text>
              </Pressable>
            </Link>
          </View>
        ))}
      </View>
    </Body>
  );
}

// spec.md §5-1-2: 위치 설명 → 시스템 허용 창. 거부해도 다음으로 간다(홈에 안내 띠).
// "앱 사용 중"만 받으면 바로 넘기지 않고 "항상 허용" 안내를 한 번 더 보여 준다.
function Permissions({ onNext }: { onNext: () => void }) {
  const [busy, setBusy] = useState(false);
  const [askAlways, setAskAlways] = useState(false);
  const setPerms = useLocationStore((s) => s.setPerms);
  const ask = async () => {
    setBusy(true);
    let whileInUse = false;
    try {
      const fg = await Location.requestForegroundPermissionsAsync();
      let bgGranted = false;
      if (fg.granted) {
        // Android 11+는 창 대신 앱 설정 화면이 열리고, 돌아오면 끝난다.
        const bg = await Location.requestBackgroundPermissionsAsync();
        bgGranted = bg.granted;
        if (bgGranted) track(getRepo(), 'location_always');
      }
      const perms = {
        foreground: fg.granted ? 'granted' : 'denied',
        background: bgGranted ? 'granted' : 'denied',
      } as const;
      setPerms(perms);
      whileInUse = locationAccess(perms.foreground, perms.background) === 'whileInUse';
      await requestNotificationPermission();
    } catch {
      // 허용 창을 띄우지 못해도 다음으로 간다.
    } finally {
      setBusy(false);
      if (whileInUse) setAskAlways(true);
      else onNext();
    }
  };
  if (askAlways) return <AlwaysAllow onNext={onNext} />;
  return (
    <Body
      footer={
        <>
          <Button label="허용하기" onPress={ask} loading={busy} />
          <Button label="나중에 할게요" variant="ghost" onPress={onNext} />
        </>
      }>
      <Text variant="title">매장 근처 알림에 위치가 필요해요</Text>
      <Text>
        Ping은 앱이 종료되었거나 사용 중이 아닐 때도 위치 데이터를 수집하여 매장 근처 알림 기능을 지원합니다.
      </Text>
      <InfoRow
        icon={<LocateIcon color={colors.lime} />}
        title="위치"
        body="주변 지점을 찾기 위해 대략적인 위치와 등록한 브랜드를 서버로 보내요. 정확한 위치는 서버로 보내지 않아요."
      />
      <InfoRow
        icon={<BellIcon color={colors.lime} />}
        title="알림"
        body="휴대폰에서 매장까지 거리를 확인해, 정한 시간에 선택한 반경(100m 또는 300m)에 들어오면 살 물건을 알려 드려요."
      />
    </Body>
  );
}

const ALWAYS_PATH = Platform.OS === 'ios' ? "위치 → '항상'" : "권한 → 위치 → '항상 허용'";

// "앱 사용 중"만 있을 때: 설정에서 바꾸고 돌아오면 권한을 다시 읽어 허용됐으면 다음으로 간다.
function AlwaysAllow({ onNext }: { onNext: () => void }) {
  useEffect(() => {
    let done = false;
    const sub = AppState.addEventListener('change', async (s) => {
      if (s !== 'active' || done) return;
      await readPerms().catch(() => false);
      if (!done && useLocationStore.getState().background === 'granted') {
        done = true;
        onNext();
      }
    });
    return () => {
      done = true;
      sub.remove();
    };
  }, [onNext]);
  return (
    <Body
      footer={
        <>
          <Button label="설정 열기" onPress={() => Linking.openSettings()} />
          <Button label="나중에 할게요" variant="ghost" onPress={onNext} />
        </>
      }>
      <Text variant="title">{'앱을 닫아도 알림을 받으려면\n항상 허용이 필요해요'}</Text>
      <Text color={colors.sub}>
        지금은 앱을 쓰는 동안에만 위치를 볼 수 있어요. 설정에서 <Text variant="bodyBold">{ALWAYS_PATH}</Text>을 골라
        주세요.
      </Text>
      <InfoRow
        icon={<LocateIcon color={colors.lime} />}
        title="항상 허용"
        body="바꾸고 돌아오면 바로 다음으로 넘어가요."
      />
    </Body>
  );
}

function InfoRow({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <View
      style={{ flexDirection: 'row', gap: 12, backgroundColor: colors.card, borderRadius: radius.card, padding: 16 }}>
      {icon}
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyBold">{title}</Text>
        <Text variant="caption" color={colors.sub}>
          {body}
        </Text>
      </View>
    </View>
  );
}

// spec.md §5-1-3: 고르지 않고 넘어가면 기본값(오전 8시~오후 10시)
function Window({ onNext }: { onNext: () => void }) {
  const [win, setWin] = useState({ start: DEFAULT_SETTINGS.windowStartMin, end: DEFAULT_SETTINGS.windowEndMin });
  const save = () => {
    const repo = getRepo();
    repo.setSetting('windowStartMin', win.start);
    repo.setSetting('windowEndMin', win.end);
    onNext();
  };
  return (
    <Body footer={<Button label="다음" onPress={save} />}>
      <Text variant="title">{'이 시간에만\n알려 드릴게요'}</Text>
      <Text color={colors.sub}>
        밤늦게나 이른 아침에는 매장 근처를 지나도 조용히 있을게요. 설정에서 언제든 바꿀 수 있어요.
      </Text>
      <View style={{ backgroundColor: colors.card, borderRadius: radius.card, padding: 20 }}>
        <TimeWindowPicker startMin={win.start} endMin={win.end} onChange={(start, end) => setWin({ start, end })} />
      </View>
    </Body>
  );
}

function Ready() {
  const start = () => {
    getRepo().setSetting('onboarded', true);
    router.replace('/');
  };
  return (
    <Body footer={<Button label="시작하기" onPress={start} />}>
      <View style={{ gap: 16, paddingTop: 80 }}>
        <Logo size={40} />
        <Text variant="title">준비 완료!</Text>
        <Text color={colors.sub}>{'이제 사야 할 것을 적어 두면,\n근처를 지날 때 알려 드릴게요.'}</Text>
      </View>
    </Body>
  );
}
