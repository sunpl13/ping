import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// iOS는 시스템 탭 바(NativeTabs)를 쓴다. iOS 26 이상에서는 유리 탭 바가 화면 위에 떠 있고,
// 탭마다 SafeAreaProvider가 탭 바 높이를 bottom 인셋에 넣어 준다.
// Android의 JS 탭 바는 화면을 탭 바 위에서 끝내므로 따로 띄울 필요가 없다.
export function useTabBarInset(): number {
  const insets = useSafeAreaInsets();
  return Platform.OS === 'ios' ? insets.bottom : 0;
}
