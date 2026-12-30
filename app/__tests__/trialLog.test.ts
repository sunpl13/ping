import { describeEntry, lastEntries, parseLog, tailLines, type TrialEntry } from '@/geofence/trialLog';

// expo-file-system은 네이티브라 메모리 파일로 바꾼다.
const mockFiles = new Map<string, string>();
let mockFail = false;
jest.mock('expo-file-system', () => ({
  Paths: { document: 'doc', cache: 'cache' },
  File: class {
    uri: string;
    constructor(...p: string[]) {
      this.uri = p.join('/');
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    writeSync(s: string, o?: { append?: boolean }) {
      if (mockFail) throw new Error('disk full');
      mockFiles.set(this.uri, (o?.append ? (mockFiles.get(this.uri) ?? '') : '') + s);
    }
    textSync() {
      return mockFiles.get(this.uri) ?? '';
    }
    delete() {
      mockFiles.delete(this.uri);
    }
  },
}));

const at = new Date(2026, 11, 24, 18, 3, 12).getTime();
const load = (trial: boolean) => {
  let m!: typeof import('@/geofence/trialLog');
  jest.isolateModules(() => {
    jest.doMock('@/lib/flags', () => ({ SHOW_TRIAL_TOOLS: trial }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    m = require('@/geofence/trialLog');
  });
  return m;
};

beforeEach(() => {
  mockFiles.clear();
  mockFail = false;
});

describe('기록 파일', () => {
  it('시험판에서는 한 줄씩 이어 쓰고, 지우면 빈다', () => {
    const m = load(true);
    m.logTrial(() => ({ t: 'event', id: 'a', at, region: 'place:d1', enter: true }));
    m.logTrial(() => ({ t: 'result', id: 'a', at: at + 50, outcome: 'requested' }));
    expect(parseLog(m.readTrialLog()).map((e) => e.t)).toEqual(['event', 'result']);
    m.writeExportFile(m.readTrialLog());
    expect(mockFiles.size).toBe(2);
    m.clearTrialLog();
    expect(mockFiles.size).toBe(0); // 내보내기용 사본까지
  });

  it('출시 빌드에서는 아무것도 남기지 않는다', () => {
    load(false).logTrial(() => ({ t: 'event', id: 'a', at, region: 'place:d1', enter: true }));
    expect(mockFiles.size).toBe(0);
  });

  it('쓰기에 실패해도 던지지 않는다(알림을 막으면 안 된다)', () => {
    mockFail = true;
    const m = load(true);
    expect(() => m.logTrial(() => ({ t: 'event', id: 'a', at, region: 'x', enter: true }))).not.toThrow();
  });
});

it('쓰지 못한 기록 수를 다음 줄에 남긴다', () => {
  const m = load(true);
  const write = (id: string) => m.logTrial(() => ({ t: 'result', id, at, outcome: 'exit' }));
  mockFail = true;
  write('a');
  m.logTrial(() => {
    throw new Error('db');
  });
  mockFail = false;
  write('b');
  write('c');
  expect(parseLog(m.readTrialLog()).map((e) => e.lost)).toEqual([2, undefined]);
});

it('앞 줄이 쓰다가 끊겨도 다음에 쓴 줄은 읽힌다', () => {
  const m = load(true);
  mockFiles.set('doc/geofence-trial.jsonl', '\n{"t":"ev');
  m.logTrial(() => ({ t: 'result', id: 'b', at, outcome: 'exit' }));
  expect(parseLog(m.readTrialLog())).toEqual([{ t: 'result', id: 'b', at, outcome: 'exit' }]);
});

it('쓰다가 끊긴 줄은 건너뛰고 나머지를 읽는다', () => {
  const ok: TrialEntry = { t: 'result', id: 'a', at, outcome: 'cooldown' };
  expect(parseLog(`${JSON.stringify(ok)}\n{"t":"ev\n${JSON.stringify(ok)}\n`)).toEqual([ok, ok]);
});

it('최근 기록부터 보여 준다', () => {
  const e = (n: number): TrialEntry => ({ t: 'result', id: String(n), at: n, outcome: 'exit' });
  expect(lastEntries([e(1), e(2), e(3)], 2).map((x) => x.at)).toEqual([3, 2]);
});

it('내보낼 글자가 너무 길면 오래된 줄부터 빼고 줄 수를 알려 준다', () => {
  expect(tailLines('aaa\nbbb\nccc\n', 8)).toEqual({ text: 'bbb\nccc\n', dropped: 1 });
  expect(tailLines('aaa\nbbb\n', 100)).toEqual({ text: 'aaa\nbbb\n', dropped: 0 });
});

it('화면 문구에 결과와 거리를 보여 준다', () => {
  const place = '다이소 가상점';
  expect(describeEntry({ t: 'result', id: 'a', at, place, outcome: 'requested' })).toContain(
    '다이소 가상점 · 알림 요청함',
  );
  expect(
    describeEntry({ t: 'distance', id: 'a', at, place, distanceM: 84, accuracyM: 10, fixDelayMs: -2000 }),
  ).toContain('매장까지 84m (이벤트 2초 전 위치)');
  expect(describeEntry({ t: 'result', id: 'a', at, place: '다이소 가상점', outcome: 'cooldown' })).toContain(
    '감지함, 재알림 간격이라 안 울림',
  );
});
