import { nextRepoQueryState, type RepoQueryState } from '@/lib/repoQuery';

const start: RepoQueryState = { version: 0, focused: true, reads: 0 };

it('포커스 중에 dataVersion이 바뀌면 다시 읽는다', () => {
  expect(nextRepoQueryState(start, 1, true)).toEqual({ version: 1, focused: true, reads: 1 });
});

it('바뀐 게 없으면 같은 객체(다시 읽지 않음)', () => {
  expect(nextRepoQueryState(start, 0, true)).toBe(start);
});

it('포커스를 잃어도 다시 읽지 않고, 포커스가 없는 동안 dataVersion이 바뀌어도 다시 읽지 않는다', () => {
  const blurred = nextRepoQueryState(start, 0, false);
  expect(blurred.reads).toBe(0);
  const bumped = nextRepoQueryState(nextRepoQueryState(blurred, 1, false), 2, false);
  expect(bumped.reads).toBe(0);
});

it('포커스가 없는 동안 바뀐 데이터는 포커스를 다시 얻을 때 최신 version으로 읽는다', () => {
  let s = nextRepoQueryState(start, 0, false);
  s = nextRepoQueryState(s, 1, false);
  s = nextRepoQueryState(s, 2, false);
  s = nextRepoQueryState(s, 2, true);
  expect(s).toEqual({ version: 2, focused: true, reads: 1 });
});

it('데이터가 그대로여도 화면에 다시 들어오면 다시 읽는다(기존 동작)', () => {
  const s = nextRepoQueryState(nextRepoQueryState(start, 0, false), 0, true);
  expect(s.reads).toBe(1);
});
