// 시험판 확인용 화면(계획 3-4): 등록된 지역·최근 알림을 본다. 출시 전에 지운다.
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Redirect } from 'expo-router';

import { getRepo } from '@/db';
import { SHOW_TRIAL_TOOLS } from '@/lib/flags';
import { GEOFENCE_TASK, syncGeofences } from '@/geofence/native';
import { colors } from '@/theme';
import { Text } from '@/ui/text';

type TaskInfo = { taskName: string; options?: { regions?: { identifier?: string; radius: number }[] } };

export default function DebugScreen() {
  if (!SHOW_TRIAL_TOOLS) return <Redirect href="/" />;
  return <Debug />;
}

function Debug() {
  const [log, setLog] = useState<string[]>([]);
  const add = (s: string) => setLog((l) => [`${new Date().toLocaleTimeString()} ${s}`, ...l].slice(0, 50));

  const inspect = useCallback(async () => {
    const tasks = (await TaskManager.getRegisteredTasksAsync()) as TaskInfo[];
    const geo = tasks.find((t) => t.taskName === GEOFENCE_TASK);
    const regions = geo?.options?.regions ?? [];
    add(`지역 ${regions.length}개: ${regions.map((r) => `${r.identifier}(${r.radius}m)`).join(', ') || '없음'}`);
    const bg = await Location.getBackgroundPermissionsAsync();
    add(`백그라운드 위치: ${bg.status}`);
  }, []);

  const [alerts] = useState(() => getRepo().listAlerts(Date.now()).slice(0, 10));
  const [events, setEvents] = useState(() => getRepo().eventCounts());

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {/* 결과의 me(실제 위치)는 찍지 않는다: 시험판 화면을 캡처해 보낼 때 위치가 같이 나간다 */}
        <Btn
          label="지역 다시 등록"
          onPress={async () => add(JSON.stringify(await syncGeofences(), (k, v) => (k === 'me' ? undefined : v)))}
        />
        <Btn label="등록 상태 보기" onPress={inspect} />
      </View>
      <Text variant="heading">로그</Text>
      {log.map((l, i) => (
        <Text key={i} variant="caption" color={colors.sub}>
          {l}
        </Text>
      ))}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="heading">분석 이벤트(휴대폰 안)</Text>
        <Btn label="새로고침" onPress={() => setEvents(getRepo().eventCounts())} />
      </View>
      {events.length === 0 ? (
        <Text variant="caption" color={colors.sub}>
          없음
        </Text>
      ) : null}
      {events.map((e) => (
        <Text key={`${e.name}:${e.source ?? ''}`} variant="caption" color={colors.sub}>
          {e.name}
          {e.source ? ` (${e.source})` : ''} · {e.count}회
        </Text>
      ))}
      <Text variant="heading">최근 알림</Text>
      {alerts.map((a) => (
        <Text key={a.id} variant="caption" color={colors.sub}>
          {new Date(a.firedAt).toLocaleString()} · {a.placeName} · {a.brands} · {a.itemsSummary}
        </Text>
      ))}
    </ScrollView>
  );
}

function Btn({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        backgroundColor: colors.card,
        borderRadius: 14,
        paddingHorizontal: 14,
        minHeight: 44,
        justifyContent: 'center',
      }}>
      <Text variant="bodyBold">{label}</Text>
    </Pressable>
  );
}
