// E2E 웹 빌드 전용. react-native-web 0.21 은 accessibilityState·accessibilityValue 를 DOM 에 옮기지 않는다.
// iOS·Android 에서는 보조기기에 전달되는 값이라, 웹에서도 aria-* 로 옮겨 테스트가 체크 상태 등을 읽게 한다.
import * as React from 'react';
import RealView from 'react-native-web/dist/exports/View/index.js';

function toAria(props) {
  const s = props.accessibilityState;
  const v = props.accessibilityValue;
  if (!s && !v) return props;
  const out = { ...props };
  delete out.accessibilityState;
  delete out.accessibilityValue;
  if (s) {
    if (s.checked != null && out['aria-checked'] == null) out['aria-checked'] = s.checked;
    if (s.selected != null && out['aria-selected'] == null) out['aria-selected'] = s.selected;
    if (s.expanded != null && out['aria-expanded'] == null) out['aria-expanded'] = s.expanded;
    if (s.busy != null && out['aria-busy'] == null) out['aria-busy'] = s.busy;
    if (s.disabled && out['aria-disabled'] == null) out['aria-disabled'] = true;
  }
  if (v) {
    if (v.text != null) out['aria-valuetext'] = v.text;
    if (v.now != null) out['aria-valuenow'] = v.now;
    if (v.min != null) out['aria-valuemin'] = v.min;
    if (v.max != null) out['aria-valuemax'] = v.max;
  }
  return out;
}

const View = React.forwardRef(function View(props, ref) {
  return React.createElement(RealView, { ...toAria(props), ref });
});
View.displayName = 'View';

export default View;
