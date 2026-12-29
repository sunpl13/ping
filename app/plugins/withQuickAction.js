// 앱 아이콘을 길게 누르면 나오는 "살 것 추가" 빠른 실행(docs/home-widget/judgment.md "MVP").
//
// iOS: Info.plist에 정적 UIApplicationShortcutItems 하나. 누르면 modules/quick-action이 받아 JS로 넘긴다.
// Android: 정적 App Shortcut(res/xml/shortcuts.xml). 누르면 투명 중계 화면(modules/quick-action/android의
//          QuickAddActivity)이 QUICK_ADD_URL 딥링크를 기존 task의 MainActivity로 넘기고, expo-router가 등록 화면으로 보낸다.
//          정적 바로가기의 첫 intent에는 OS가 NEW_TASK | CLEAR_TASK를 붙이므로, MainActivity를 바로 열면
//          보던 화면·등록 초안이 사라진다. 중계 화면은 다른 taskAffinity라 자기 task만 지워진다.
//
// QUICK_ADD_TYPE·QUICK_ADD_URL은 src/quickAction/route.ts에도 있다(__tests__/quickAction.test.ts가 같은지 본다).
const fs = require('fs');
const path = require('path');
const {
  AndroidConfig,
  withAndroidManifest,
  withDangerousMod,
  withInfoPlist,
  withStringsXml,
} = require('expo/config-plugins');

const QUICK_ADD_TYPE = 'app.pingnear.ping.add';
const QUICK_ADD_URL = 'ping://register?source=quick_action';
const TITLE = '살 것 추가';
const LABEL_RES = 'quick_add_label';
const ICON_RES = 'ic_shortcut_add';
const TRAMPOLINE_CLASS = 'app.pingnear.quickaction.QuickAddActivity';

function iosShortcutItems(existing) {
  const others = (existing ?? []).filter((i) => i && i.UIApplicationShortcutItemType !== QUICK_ADD_TYPE);
  return [
    {
      UIApplicationShortcutItemType: QUICK_ADD_TYPE,
      UIApplicationShortcutItemTitle: TITLE,
      UIApplicationShortcutItemIconType: 'UIApplicationShortcutIconTypeAdd',
    },
    ...others,
  ];
}

function shortcutsXml(pkg) {
  return `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
  <shortcut
    android:shortcutId="quick_add"
    android:enabled="true"
    android:icon="@drawable/${ICON_RES}"
    android:shortcutShortLabel="@string/${LABEL_RES}"
    android:shortcutLongLabel="@string/${LABEL_RES}">
    <intent
      android:action="android.intent.action.VIEW"
      android:targetPackage="${pkg}"
      android:targetClass="${TRAMPOLINE_CLASS}"
      android:data="${QUICK_ADD_URL}" />
  </shortcut>
</shortcuts>
`;
}

// 밝은 원 위에 + (앱 강조색). 런처가 원형으로 잘라도 모양이 남는다.
const ICON_XML = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
  android:width="48dp"
  android:height="48dp"
  android:viewportWidth="48"
  android:viewportHeight="48">
  <path android:fillColor="#C8F25A" android:pathData="M24,0a24,24 0,1 1,0 48a24,24 0,1 1,0 -48z" />
  <path android:fillColor="#111418" android:pathData="M22,14h4v8h8v4h-8v8h-4v-8h-8v-4h8z" />
</vector>
`;

function addShortcutsMetaData(manifest) {
  const activity = AndroidConfig.Manifest.getMainActivityOrThrow(manifest);
  const meta = (activity['meta-data'] ?? []).filter((m) => m.$['android:name'] !== 'android.app.shortcuts');
  meta.push({ $: { 'android:name': 'android.app.shortcuts', 'android:resource': '@xml/shortcuts' } });
  activity['meta-data'] = meta;
  return manifest;
}

function withQuickAction(config) {
  config = withInfoPlist(config, (c) => {
    c.modResults.UIApplicationShortcutItems = iosShortcutItems(c.modResults.UIApplicationShortcutItems);
    return c;
  });

  config = withStringsXml(config, (c) => {
    c.modResults = AndroidConfig.Strings.setStringItem(
      [{ $: { name: LABEL_RES, translatable: 'false' }, _: TITLE }],
      c.modResults,
    );
    return c;
  });

  config = withAndroidManifest(config, (c) => {
    c.modResults = addShortcutsMetaData(c.modResults);
    return c;
  });

  config = withDangerousMod(config, [
    'android',
    (c) => {
      const pkg = c.android?.package;
      if (!pkg) throw new Error('withQuickAction: android.package가 필요합니다');
      const res = path.join(c.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res');
      fs.mkdirSync(path.join(res, 'xml'), { recursive: true });
      fs.mkdirSync(path.join(res, 'drawable'), { recursive: true });
      fs.writeFileSync(path.join(res, 'xml', 'shortcuts.xml'), shortcutsXml(pkg));
      fs.writeFileSync(path.join(res, 'drawable', `${ICON_RES}.xml`), ICON_XML);
      return c;
    },
  ]);

  return config;
}

module.exports = withQuickAction;
module.exports.QUICK_ADD_TYPE = QUICK_ADD_TYPE;
module.exports.QUICK_ADD_URL = QUICK_ADD_URL;
module.exports.TRAMPOLINE_CLASS = TRAMPOLINE_CLASS;
module.exports.iosShortcutItems = iosShortcutItems;
module.exports.shortcutsXml = shortcutsXml;
module.exports.addShortcutsMetaData = addShortcutsMetaData;
