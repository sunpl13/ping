/**
 * 앱 아이콘을 길게 누르면 나오는 "살 것 추가" 빠른 실행(docs/home-widget/judgment.md "MVP").
 * iOS: Info.plist 정적 항목 → 네이티브 모듈(modules/quick-action)이 받아 두면 JS가 가져가 등록 화면으로 보낸다.
 * Android: 정적 App Shortcut(res/xml/shortcuts.xml)이 QUICK_ADD_URL 딥링크로 MainActivity를 연다.
 * 두 값은 plugins/withQuickAction.js에도 있다. 테스트가 둘이 같은지 본다.
 */
import type { RegisterSource } from '@/analytics/core';

export const QUICK_ADD_TYPE = 'app.pingnear.ping.add';
export const QUICK_ADD_URL = 'ping://register?source=quick_action';
export const QUICK_ADD_HREF = { pathname: '/register', params: { source: 'quick_action' } } as const;

/** 등록 화면의 source 파라미터를 분석 출처로 바꾼다. 모르는 값은 앱 안에서 연 것으로 본다. */
export function registerSource(param: unknown): RegisterSource {
  return param === 'quick_action' ? 'quick_action' : 'app';
}

export type QuickActionTarget = 'register' | 'after_onboarding' | null;

/** 빠른 실행을 어디로 보낼지. 온보딩 전이면 온보딩을 먼저 끝내고 등록 화면을 연다. */
export function quickActionTarget(type: string | null | undefined, onboarded: boolean): QuickActionTarget {
  if (type !== QUICK_ADD_TYPE) return null;
  return onboarded ? 'register' : 'after_onboarding';
}

// 온보딩 중에 빠른 실행을 눌렀으면, 온보딩을 마치고 탭 화면이 처음 뜰 때 등록 화면을 연다.
// 메모리에만 둔다: 온보딩 도중 앱을 끄면 잊는다(다시 누르면 된다).
let deferred = false;
export function deferQuickAdd() {
  deferred = true;
}
export function takeDeferredQuickAdd(): boolean {
  const d = deferred;
  deferred = false;
  return d;
}

/** 받은 빠른 실행 하나를 처리한다. 화면 이동은 deps.navigate로 받아 테스트할 수 있게 한다. */
export function handleQuickAction(
  type: string | null | undefined,
  deps: { onboarded: () => boolean; navigate: (href: typeof QUICK_ADD_HREF) => void },
): QuickActionTarget {
  const target = quickActionTarget(type, deps.onboarded());
  if (target === 'register') deps.navigate(QUICK_ADD_HREF);
  else if (target === 'after_onboarding') deferQuickAdd();
  return target;
}
