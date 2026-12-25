import {
  handleQuickAction,
  QUICK_ADD_HREF,
  QUICK_ADD_TYPE,
  QUICK_ADD_URL,
  quickActionTarget,
  registerSource,
  takeDeferredQuickAdd,
} from '@/quickAction/route';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const plugin = require('../plugins/withQuickAction') as {
  QUICK_ADD_TYPE: string;
  QUICK_ADD_URL: string;
  TRAMPOLINE_CLASS: string;
  iosShortcutItems(existing?: Record<string, string>[]): Record<string, string>[];
  shortcutsXml(pkg: string): string;
  addShortcutsMetaData(manifest: unknown): {
    manifest: { application: { activity: { 'meta-data'?: { $: Record<string, string> }[] }[] }[] };
  };
};

beforeEach(() => {
  takeDeferredQuickAdd();
});

describe('빠른 실행 → 등록 화면', () => {
  it('온보딩을 마쳤으면 source=quick_action으로 등록 화면을 연다', () => {
    const navigate = jest.fn();
    expect(handleQuickAction(QUICK_ADD_TYPE, { onboarded: () => true, navigate })).toBe('register');
    expect(navigate).toHaveBeenCalledWith({ pathname: '/register', params: { source: 'quick_action' } });
    expect(takeDeferredQuickAdd()).toBe(false);
  });

  it('온보딩 전이면 이동하지 않고, 온보딩을 마친 뒤 한 번만 열도록 남겨 둔다', () => {
    const navigate = jest.fn();
    expect(handleQuickAction(QUICK_ADD_TYPE, { onboarded: () => false, navigate })).toBe('after_onboarding');
    expect(navigate).not.toHaveBeenCalled();
    expect(takeDeferredQuickAdd()).toBe(true);
    expect(takeDeferredQuickAdd()).toBe(false);
  });

  it('받은 것이 없거나 모르는 type이면 아무것도 하지 않는다', () => {
    const navigate = jest.fn();
    expect(handleQuickAction(null, { onboarded: () => true, navigate })).toBeNull();
    expect(handleQuickAction('other', { onboarded: () => true, navigate })).toBeNull();
    expect(quickActionTarget(undefined, false)).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
    expect(takeDeferredQuickAdd()).toBe(false);
  });

  it('Android 딥링크는 등록 화면 경로와 source=quick_action을 가리킨다', () => {
    const url = new URL(QUICK_ADD_URL);
    expect(url.protocol).toBe('ping:');
    // ping://register → 호스트가 경로 첫 칸(expo-router가 /register로 연다)
    expect(url.host + url.pathname).toBe(QUICK_ADD_HREF.pathname.slice(1));
    expect(registerSource(url.searchParams.get('source'))).toBe('quick_action');
  });

  it('등록 화면 source 파라미터: quick_action만 빠른 실행으로 본다', () => {
    expect(registerSource('quick_action')).toBe('quick_action');
    expect(registerSource(undefined)).toBe('app');
    expect(registerSource('widget')).toBe('app');
    expect(registerSource(['quick_action'])).toBe('app');
  });
});

describe('config plugin(withQuickAction)', () => {
  it('앱 코드와 같은 type·URL을 쓴다', () => {
    expect(plugin.QUICK_ADD_TYPE).toBe(QUICK_ADD_TYPE);
    expect(plugin.QUICK_ADD_URL).toBe(QUICK_ADD_URL);
  });

  it('iOS: "살 것 추가" 항목을 하나만 넣고 다른 항목은 남긴다', () => {
    const once = plugin.iosShortcutItems([{ UIApplicationShortcutItemType: 'x' }]);
    const twice = plugin.iosShortcutItems(once);
    expect(twice.filter((i) => i.UIApplicationShortcutItemType === QUICK_ADD_TYPE)).toHaveLength(1);
    expect(twice[0]).toMatchObject({ UIApplicationShortcutItemTitle: '살 것 추가' });
    expect(twice.map((i) => i.UIApplicationShortcutItemType)).toContain('x');
  });

  it('Android: 바로가기가 중계 화면을 거쳐 등록 딥링크를 연다(기존 task를 지우지 않도록)', () => {
    const xml = plugin.shortcutsXml('app.pingnear.ping');
    expect(xml).toContain('android:targetPackage="app.pingnear.ping"');
    expect(xml).toContain('android:targetClass="app.pingnear.quickaction.QuickAddActivity"');
    expect(xml).not.toContain('MainActivity');
    expect(xml).toContain(`android:data="${QUICK_ADD_URL}"`);
  });

  it('Android: 중계 화면은 앱과 다른 task에서 뜨고, 바로가기가 가리키는 클래스와 이름이 같다', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { readFileSync } = require('fs') as { readFileSync(p: string, enc: 'utf8'): string };
    const manifest = readFileSync('modules/quick-action/android/src/main/AndroidManifest.xml', 'utf8');
    expect(manifest).toContain(`android:name="${plugin.TRAMPOLINE_CLASS}"`);
    expect(manifest).toContain('android:taskAffinity=""');
    expect(manifest).toContain('android:noHistory="true"');
    expect(manifest).toContain('android:excludeFromRecents="true"');
  });

  it('Android: 메인 액티비티에 shortcuts 메타데이터를 한 번만 붙인다', () => {
    const manifest = {
      manifest: {
        application: [
          {
            $: { 'android:name': '.MainApplication' },
            activity: [
              {
                $: { 'android:name': '.MainActivity' },
                'intent-filter': [
                  {
                    action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
                    category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
                  },
                ],
              },
            ],
          },
        ],
      },
    };
    const out = plugin.addShortcutsMetaData(plugin.addShortcutsMetaData(manifest));
    const meta = out.manifest.application[0].activity[0]['meta-data'] ?? [];
    expect(meta).toEqual([{ $: { 'android:name': 'android.app.shortcuts', 'android:resource': '@xml/shortcuts' } }]);
  });
});
