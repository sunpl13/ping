// 시험판 확인용 화면(계획 3-4): 등록된 지역·최근 알림을 본다. 출시 전에 지운다.
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Share, View } from 'react-native';

import { Redirect, useFocusEffect } from 'expo-router';

import { getRepo } from '@/db';
import { SHOW_TRIAL_TOOLS } from '@/lib/flags';
import { GEOFENCE_TASK, syncGeofences } from '@/geofence/native';
import {
  clearExportFile,
  clearTrialLog,
  describeEntry,
  lastEntries,
  parseLog,
  readTrialLog,
  tailLines,
  type TrialEntry,
  writeExportFile,
} from '@/geofence/trialLog';
import { colors } from '@/theme';
import { Text } from '@/ui/text';

// Android는 글자로만 공유할 수 있고 인텐트 하나의 한도가 약 1MB(글자당 2바이트)라 여유 있게 자른다. iOS는 사본 파일을 보낸다.
const ANDROID_SHARE_MAX = 200_000;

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

  const [entries, setEntries] = useState<TrialEntry[]>([]);
  const reload = useCallback(() => {
    try {
      setEntries(parseLog(readTrialLog()));
    } catch (e) {
      add(`기록 읽기 실패: ${String(e)}`);
    }
  }, []);
  useFocusEffect(reload);

  const shareLog = async () => {
    try {
      const text = readTrialLog();
      if (Platform.OS === 'ios') {
        try {
          await Share.share({ url: writeExportFile(text) });
        } finally {
          clearExportFile();
        }
        return;
      }
      const { text: tail, dropped } = tailLines(text, ANDROID_SHARE_MAX);
      const cut: TrialEntry = { t: 'cut', at: Date.now(), dropped };
      await Share.share({ message: dropped ? `${JSON.stringify(cut)}\n${tail}` : tail });
    } catch (e) {
      add(`내보내기 실패: ${String(e)}`);
    }
  };
  const exportLog = () => {
    if (!entries.length) return add('내보낼 실측 기록이 없어요');
    Alert.alert(
      '실측 기록을 내보낼까요?',
      '매장 이름과 그 근처를 지난 시각이 들어 있어 자주 다니는 동네를 알 수 있어요. 내 위치 좌표와 품목은 들어 있지 않아요.',
      [
        { text: '취소', style: 'cancel' },
        { text: '내보내기', onPress: shareLog },
      ],
    );
  };
  const clearLog = () =>
    Alert.alert(
      '실측 기록을 지울까요?',
      '내보내지 않은 기록은 되돌릴 수 없어요. 이미 다른 앱으로 보낸 기록은 지워지지 않아요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '지우기',
          style: 'destructive',
          onPress: () => {
            try {
              clearTrialLog();
            } catch (e) {
              add(`기록 지우기 실패: ${String(e)}`);
            }
            reload();
          },
        },
      ],
    );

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
      <Text variant="heading">실측 기록 {entries.length}줄</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn label="기록 내보내기" onPress={exportLog} />
        <Btn label="새로고침" onPress={reload} />
        <Btn label="기록 지우기" onPress={clearLog} />
      </View>
      {lastEntries(entries, 30).map((e, i) => (
        <Text key={`${e.at}-${i}`} variant="caption" color={colors.sub}>
          {describeEntry(e)}
        </Text>
      ))}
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
