import { useIsFocused } from 'expo-router';
import { useMemo, useState } from 'react';

import { getRepo } from '@/db';
import type { Repo } from '@/db/repo';
import { nextRepoQueryState } from '@/lib/repoQuery';
import { useUi } from '@/store/ui';

/**
 * 저장소에서 읽은 값. 포커스가 있는 화면만 저장소가 바뀔 때(bumpData) 다시 읽고,
 * 포커스가 없는 화면은 직전 값을 두었다가 다시 들어올 때 읽는다.
 * read는 컴포넌트 밖에 두거나 useCallback으로 고정한다.
 */
export function useRepoQuery<T>(read: (repo: Repo) => T): T {
  const version = useUi((s) => s.dataVersion);
  const focused = useIsFocused();
  const [state, setState] = useState(() => ({ version, focused, reads: 0 }));
  const next = nextRepoQueryState(state, version, focused);
  if (next !== state) setState(next);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => read(getRepo()), [read, next.reads]);
}
