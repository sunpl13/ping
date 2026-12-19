// E2E 웹 빌드 전용 @gorhom/bottom-sheet 가짜. 끌기 대신 snapToIndex·close 로만 움직이고, 높이는 snapPoints를 따른다.
import { forwardRef, useImperativeHandle, useState, type ReactNode } from 'react';
import { ScrollView, View, type ScrollViewProps } from 'react-native';

type Props = {
  index?: number;
  snapPoints: (string | number)[];
  onChange?: (i: number) => void;
  children?: ReactNode;
  bottomInset?: number;
  // 아래는 받기만 하고 쓰지 않는다
  topInset?: number;
  enableDynamicSizing?: boolean;
  enablePanDownToClose?: boolean;
  animationConfigs?: unknown;
  backgroundStyle?: unknown;
  handleIndicatorStyle?: unknown;
};

const BottomSheet = forwardRef<{ snapToIndex: (i: number) => void; close: () => void }, Props>(
  function BottomSheet({ index = -1, snapPoints, onChange, children, bottomInset = 0 }, ref) {
    const [i, setI] = useState(index);
    const go = (next: number) => {
      setI(next);
      onChange?.(next);
    };
    useImperativeHandle(ref, () => ({ snapToIndex: go, close: () => go(-1) }));
    if (i < 0) return null;
    const h = snapPoints[i];
    return (
      <View
        testID="bottom-sheet"
        accessibilityLabel={`시트 ${i === 0 ? '접힘' : '펼침'}`}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: bottomInset,
          height: typeof h === 'number' ? h : (h as `${number}%`),
          backgroundColor: '#1b2027',
        }}>
        {children}
      </View>
    );
  },
);
export default BottomSheet;

export function BottomSheetScrollView(props: ScrollViewProps) {
  return <ScrollView {...props} />;
}
export const useBottomSheetSpringConfigs = (c: object) => c;
