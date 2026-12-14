/** useRepoQuery가 언제 다시 읽을지 정하는 상태. reads가 바뀔 때만 다시 읽는다. */
export type RepoQueryState = { version: number; focused: boolean; reads: number };

/**
 * 포커스가 없는 화면은 dataVersion이 바뀌어도 다시 읽지 않는다(직전 값 유지).
 * 포커스를 다시 얻으면, 또는 포커스 중에 dataVersion이 바뀌면 최신 version으로 다시 읽는다.
 * 바뀔 게 없으면 같은 객체를 돌려준다(렌더 중 setState 반복 방지).
 */
export function nextRepoQueryState(s: RepoQueryState, version: number, focused: boolean): RepoQueryState {
  if (!focused) return s.focused ? { ...s, focused: false } : s;
  if (s.focused && s.version === version) return s;
  return { version, focused: true, reads: s.reads + 1 };
}
