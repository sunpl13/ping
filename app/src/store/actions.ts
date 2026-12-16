import { syncGeofences } from '@/geofence/native';
import { useLocationStore } from '@/store/location';
import { useUi } from '@/store/ui';

/**
 * 저장소를 바꾼 뒤 부른다. 화면을 다시 읽게 하고, 지점·지오펜스를 다시 맞춘다.
 * (등록·삭제·체크 완료·그만 알리기·설정 변경)
 */
export function dataChanged(opts: { sync?: boolean } = {}): Promise<void> {
  useUi.getState().bumpData();
  if (opts.sync === false) return Promise.resolve();
  const me = useLocationStore.getState().me ?? undefined;
  // 백그라운드 작업이 동기화가 끝날 때까지 기다릴 수 있게 Promise를 돌려준다.
  return syncGeofences(me)
    .then((r) => {
      if (r.status === 'no_location') {
        useUi.getState().setPlacesStatus('no_location');
        return;
      }
      const failed = r.status === 'ok' || r.status === 'no_background' ? r.failedBrands.length > 0 : false;
      const offline = (r.status === 'ok' || r.status === 'no_background') && r.source === 'cache';
      useUi.getState().setPlacesStatus(offline ? 'error' : failed ? 'partial' : 'ok');
    })
    .catch(() => useUi.getState().setPlacesStatus('error'))
    .finally(() => useUi.getState().bumpData());
}
