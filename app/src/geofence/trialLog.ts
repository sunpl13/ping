// 시험판 실측 기록(docs/ping-mvp/trial-results.md §1). OS가 보낸 지오펜스 이벤트와 처리 결과를 휴대폰 파일에 한 줄씩 남긴다.
// 출시 빌드에서는 아무것도 쓰지 않고, 서버로 보내지 않는다. 내 위치 좌표 대신 매장까지의 거리만 남긴다.
import { File, Paths } from 'expo-file-system';

import { SHOW_TRIAL_TOOLS } from '@/lib/flags';

type Line =
  /** OS가 앱을 깨운 순간. 처리 도중 앱이 꺼진 경우를 가려내려고 가장 먼저 쓴다. id 앞부분은 앱 실행마다 바뀐다 */
  | { t: 'event'; id: string; at: number; region: string; enter: boolean }
  /** 같은 id 이벤트의 처리 결과. requested는 OS가 알림 요청을 받아들였다는 뜻이고, 실제로 보였는지는 사람이 확인한다 */
  | { t: 'result'; id: string; at: number; place?: string; outcome: string }
  /** OS가 이미 알던 위치에서 매장까지의 거리. fixDelayMs는 그 위치가 이벤트보다 얼마나 뒤(+)·앞(-)의 것인지 */
  | {
      t: 'distance';
      id: string;
      at: number;
      place: string;
      distanceM: number;
      accuracyM: number | null;
      fixDelayMs: number;
    }
  /** OS에 감시를 요청한 매장 목록. expo-location은 OS가 실제로 등록했는지 알려 주지 않는다. inside는 3분 동안 진입을 무시한다 */
  | {
      t: 'sync';
      at: number;
      /** 이 재등록을 시작한 재조회 영역 이탈의 id. 없으면 앱에서 시작한 것(등록·설정 변경·앱 열기 등) */
      event?: string;
      /** 앞 재등록이 끝나기를 기다린 시간 */
      waitMs: number;
      /** 등록에 쓴 위치가 읽을 때 얼마나 오래된 것이었는지. 앱 화면이 위치를 넘겼으면 없다 */
      fixAgeMs?: number;
      status: string;
      source?: string;
      radiusM: number;
      cooldown: string;
      /** null이면 요청하지 않았거나 실패해서 지금 무엇을 감시하는지 알 수 없다 */
      places: { id: string; name: string }[] | null;
      inside: string[];
    }
  | { t: 'task_error'; at: number; message: string }
  /** 내보낼 때만 맨 앞에 붙인다. 길이 제한으로 빠진 오래된 줄 수 */
  | { t: 'cut'; at: number; dropped: number };

export type TrialEntry = Line & {
  /** 이 줄 앞에서 쓰지 못한 기록 수. 있으면 그 사이 구간은 판정하지 않는다 */
  lost?: number;
};

// 모듈을 읽을 때가 아니라 쓸 때 만든다. 기록이 실패해도 지오펜스 작업 정의는 살아 있어야 한다.
const logFile = () => new File(Paths.document, 'geofence-trial.jsonl');
const exportFile = () => new File(Paths.cache, 'ping-trial-log.txt');

let lost = 0;
let generation = 0;

/** 기록을 지울 때마다 바뀐다. 기다리는 작업은 시작할 때 이 값을 잡아 logTrial에 넘긴다. */
export const trialLogGeneration = () => generation;

/**
 * 한 줄 남긴다. 내용을 만드는 조회까지 함수로 받아 안에서 실행한다. 조회·저장이 실패해도 알림을 막지 않고,
 * 출시 빌드에서는 조회도 하지 않는다. null을 돌려주면 쓰지 않는다.
 * 작업을 시작한 뒤(startedIn) 기록을 지웠으면 쓰지 않는다. 지운 매장 이름이 되살아나지 않게 한다.
 */
export function logTrial(make: () => TrialEntry | null, startedIn = generation) {
  if (!SHOW_TRIAL_TOOLS || startedIn !== generation) return;
  try {
    const e = make();
    if (!e) return;
    // 줄바꿈을 앞에 둔다. 앞 줄이 쓰다가 끊겼어도 이 줄은 온전히 읽힌다.
    // ponytail: 크기 제한 없음. 시험판 몇 주 분량만 쓰고 화면에서 지운다. 오래 켜 두게 되면 날짜별 파일로 나눈다.
    logFile().writeSync(`\n${JSON.stringify(lost ? { ...e, lost } : e)}`, { append: true });
    lost = 0;
  } catch {
    lost += 1;
  }
}

export function readTrialLog(): string {
  const f = logFile();
  return f.exists ? f.textSync() : '';
}

/** 기록과, 내보내려고 앱 안에 떠 둔 사본을 지운다. 이미 다른 앱으로 보낸 것은 지울 수 없다 */
export function clearTrialLog() {
  generation += 1;
  lost = 0;
  const f = logFile();
  if (f.exists) f.delete();
  clearExportFile();
}

/** 공유하는 동안 새 줄이 붙지 않게 따로 떠 둔 사본. 공유가 끝나면 clearExportFile로 지운다 */
export function writeExportFile(text: string): string {
  const f = exportFile();
  f.writeSync(text);
  return f.uri;
}

export function clearExportFile() {
  const f = exportFile();
  if (f.exists) f.delete();
}

export function parseLog(text: string): TrialEntry[] {
  return text.split('\n').flatMap((line) => {
    try {
      return line ? [JSON.parse(line) as TrialEntry] : [];
    } catch {
      return []; // 쓰다가 앱이 꺼져 잘린 줄
    }
  });
}

export const lastEntries = (entries: TrialEntry[], n: number) => entries.slice(-n).reverse();

/** 글자 수가 max를 넘으면 오래된 줄부터 뺀다. */
export function tailLines(text: string, max: number): { text: string; dropped: number } {
  const lines = text.split('\n').filter(Boolean);
  let size = 0;
  let from = lines.length;
  while (from > 0 && size + lines[from - 1].length + 1 <= max) {
    from -= 1;
    size += lines[from].length + 1;
  }
  return {
    text: lines
      .slice(from)
      .map((l) => `${l}\n`)
      .join(''),
    dropped: from,
  };
}

const OUTCOME: Record<string, string> = {
  requested: '알림 요청함',
  no_permission: '감지함, 알림 권한이 없어 안 울림',
  present_failed: '감지함, 알림 띄우기 실패',
  wiped: '감지함, 처리하는 사이 데이터를 지움',
  cooldown: '감지함, 재알림 간격이라 안 울림',
  window: '감지함, 알림 시간대 밖이라 안 울림',
  paused: '감지함, 오늘은 알림 끄기라 안 울림',
  muted: '감지함, 그만 알린 지점이라 안 울림',
  done: '감지함, 살 품목이 없어 안 울림',
  initial_inside: '감지함, 등록할 때 이미 반경 안이라 무시',
  unknown_place: '감지함, 저장된 매장이 아니라 무시',
  exit: '이탈',
  refresh: '동네를 벗어나 매장 목록 다시 받음',
  refresh_limited: '동네를 벗어났다는 신호가 30초에 2번을 넘어 건너뜀',
};

/** 시험판 화면에 보일 한 줄 */
export function describeEntry(e: TrialEntry): string {
  const time = new Date(e.at).toLocaleString();
  switch (e.t) {
    case 'event':
      return `${time} · OS ${e.enter ? '진입' : '이탈'} 이벤트 · ${e.region}`;
    case 'result':
      return [time, e.place, OUTCOME[e.outcome] ?? e.outcome].filter(Boolean).join(' · ');
    case 'distance':
      return `${time} · ${e.place} · 매장까지 ${e.distanceM}m (이벤트 ${Math.abs(Math.round(e.fixDelayMs / 1000))}초 ${e.fixDelayMs < 0 ? '전' : '뒤'} 위치)`;
    case 'sync':
      return `${time} · 감시 요청 ${e.places ? `${e.places.length}곳` : '알 수 없음'} · 반경 ${e.radiusM}m · ${e.status}`;
    case 'cut':
      return `길이 제한으로 오래된 ${e.dropped}줄이 빠짐`;
    case 'task_error':
      return `${time} · 작업 오류 · ${e.message}`;
  }
}
