import { requireOptionalNativeModule } from 'expo';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { getRepo } from '@/db';

import { handleQuickAction } from './route';

export { deferQuickAdd, QUICK_ADD_HREF, registerSource, takeDeferredQuickAdd } from './route';

// modules/quick-action(iOS 전용). Android·웹·테스트에서는 null이다.
type NativeQuickAction = {
  /** 아직 처리하지 않은 빠른 실행의 type을 꺼낸다(꺼내면 비워진다). */
  takePending(): Promise<string | null>;
  addListener(event: 'onQuickAction', listener: () => void): { remove(): void };
};
const native = requireOptionalNativeModule<NativeQuickAction>('PingQuickAction');

/**
 * iOS 빠른 실행을 받아 등록 화면으로 보낸다. 내비게이터가 붙은 뒤(ready)에만 이동한다.
 * - 앱이 꺼진 상태: 네이티브가 받아 둔 값을 처음 마운트할 때 꺼낸다.
 * - 백그라운드 상태: 네이티브 이벤트나 앱이 다시 앞으로 올 때 꺼낸다. 꺼내면 비워지므로 두 번 이동하지 않는다.
 * Android는 딥링크(QUICK_ADD_URL)로 들어오므로 expo-router가 바로 등록 화면을 연다.
 */
export function useQuickActions(ready: boolean) {
  useEffect(() => {
    if (!ready || !native) return;
    const check = () => {
      native
        .takePending()
        .then((type) =>
          handleQuickAction(type, {
            onboarded: () => getRepo().getSettings().onboarded,
            navigate: (href) =>
              setTimeout(() => {
                try {
                  router.navigate(href);
                } catch {
                  // 내비게이터가 아직 없으면 무시한다(다음에 다시 누르면 된다)
                }
              }, 0),
          }),
        )
        .catch(() => {});
    };
    check();
    const sub = native.addListener('onQuickAction', check);
    const app = AppState.addEventListener('change', (s) => {
      if (s === 'active') check();
    });
    return () => {
      sub.remove();
      app.remove();
    };
  }, [ready]);
}
