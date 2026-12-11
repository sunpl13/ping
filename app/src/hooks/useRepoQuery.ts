import { useIsFocused } from 'expo-router';
import { useMemo } from 'react';

import { getRepo } from '@/db';
import type { Repo } from '@/db/repo';
import { useUi } from '@/store/ui';

/**
 * 저장소에서 읽은 값. 저장소가 바뀌거나(bumpData) 화면에 다시 들어오면 다시 읽는다.
 * read는 컴포넌트 밖에 두거나 useCallback으로 고정한다.
 */
export function useRepoQuery<T>(read: (repo: Repo) => T): T {
  const version = useUi((s) => s.dataVersion);
  const focused = useIsFocused();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => read(getRepo()), [read, version, focused]);
}
