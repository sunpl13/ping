import { type SyncOutcome, syncGeofences } from '@/geofence/native';
import { useLocationStore } from '@/store/location';
import { useUi } from '@/store/ui';

/**
 * 저장소를 바꾼 뒤 부른다. 화면을 다시 읽게 하고, 지점·지오펜스를 다시 맞춘다.
 * (등록·삭제·체크 완료·그만 알리기·설정 변경)
 * 동기화 결과를 돌려준다. 동기화하지 않았거나 실패하면 null.
 */
export function dataChanged(opts: { sync?: boolean } = {}): Promise<SyncOutcome | null> {
  useUi.getState().bumpData();
  if (opts.sync === false) return Promise.resolve(null);
  const me = useLocationStore.getState().me ?? undefined;
  // 백그라운드 작업이 동기화가 끝날 때까지 기다릴 수 있게 Promise를 돌려준다.
  return syncGeofences(me)
    .then((r): SyncOutcome => {
      if (r.status === 'no_location' || r.status === 'error') {
        useUi.getState().setPlacesStatus(r.status);
        return r;
      }
      const failed = r.status === 'ok' || r.status === 'no_background' ? r.failedBrands.length > 0 : false;
      const offline = (r.status === 'ok' || r.status === 'no_background') && r.source === 'cache';
      useUi.getState().setPlacesStatus(offline ? 'error' : failed ? 'partial' : 'ok');
      return r;
    })
    .catch(() => {
      useUi.getState().setPlacesStatus('error');
      return null;
    })
    .finally(() => useUi.getState().bumpData());
}
