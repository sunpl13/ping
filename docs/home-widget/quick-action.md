# 빠른 실행 "살 것 추가" + 최소 분석 — 구현 메모

> 작성일 2026-12-25 · 근거: [`judgment.md`](judgment.md) "MVP"

## 무엇을 넣었나

- 앱 아이콘을 길게 누르면 "살 것 추가" 하나가 나온다. 누르면 등록 화면(`/register?source=quick_action`)이 열린다.
- 이벤트 3개를 휴대폰 안 SQLite(`analytics_events`)에만 남긴다. 외부로 보내지 않는다.

| 이벤트 | 남기는 곳 | source |
|---|---|---|
| `register_completed` | 등록 화면 저장(`app/src/app/register.tsx`) | `quick_action` · `app` |
| `notification_received` | 지오펜스 작업이 도착 알림을 실제로 띄운 직후(`app/src/geofence/native.ts`) | 없음 |
| `arrival_opened` | 도착 화면을 열 때(`app/src/app/arrival/[placeId].tsx`) | `notification`(알림 본문을 누름) · `app`(토스트·알림 탭) |

- 표에는 이름·출처·시각(`id, name, source, at`)만 있다. 품목명·브랜드명·위치·좌표·기기 식별자는 넣지 않는다.
- "내 데이터 모두 지우기"가 이 표도 지운다. 90일이 지난 이벤트는 앱을 켤 때 지운다.
- 외부 분석 SDK를 정하면 `app/src/analytics/core.ts`의 `AnalyticsSink`를 하나 더 만들어 `addAnalyticsSink`로 넣는다. 그때 개인정보 처리방침 수정이 필요하다.
- 시험판 디버그 화면(설정 → 지오펜스 확인)에 이벤트 개수가 나온다.

## 왜 라이브러리를 쓰지 않았나

`expo-quick-actions`(MIT, Evan Bacon, 최신 6.0.2 · 2026-05)를 먼저 봤다. 코드를 읽어 보니 SDK 58에서 iOS **앱이 꺼진 상태**의 빠른 실행을 놓칠 가능성이 높아 쓰지 않았다(기기에서 재현해 본 것은 아니다).

- SDK 58은 Scene 생명주기를 쓴다(`ExpoAppSceneDelegate`). 앱이 꺼진 상태에서 빠른 실행으로 켜지면 `connectionOptions.shortcutItem`을 `application(_:performActionFor:)`로 넘긴다. `launchOptions[.shortcutItem]`에는 들어오지 않는다.
- `expo-quick-actions`는 앱이 꺼진 상태의 항목을 `launchOptions`에서만 읽고, `performActionFor`로 온 것은 JS가 듣고 있을 때만 이벤트로 보낸다. 이 시점에는 JS가 아직 없어서 이벤트가 사라진다.
- 쓰지 않는 앱 아이콘 바꾸기 모듈도 같이 들어온다.

그래서 더 작게 만들었다.

- **Android**: 정적 App Shortcut(`res/xml/shortcuts.xml`)이 `ping://register?source=quick_action` 딥링크로 `MainActivity`를 연다. 네이티브 코드가 없다. 앱이 꺼져 있으면 첫 URL로, 백그라운드면 `singleTask` → `onNewIntent` → expo-router가 받는다.
- **iOS**: Info.plist 정적 `UIApplicationShortcutItems` + 로컬 Expo 모듈(`app/modules/quick-action`, Swift 약 70줄). `performActionFor`가 type을 받아 두면 JS(`useQuickActions`)가 마운트될 때, 네이티브 이벤트가 올 때, 앱이 앞으로 올 때 `takePending()`으로 꺼낸다. 꺼내면 비워지므로 두 번 이동하지 않는다.
- 둘 다 `app/plugins/withQuickAction.js` config plugin이 만든다(`ios/`·`android/`는 손대지 않는다).

## 온보딩 전

- 등록 화면은 온보딩을 마치지 않았으면 열리지 않고 온보딩으로 보낸다(Android 딥링크는 탭 화면의 온보딩 확인을 거치지 않으므로).
- 빠른 실행으로 들어왔으면 기억해 두었다가(메모리), 온보딩을 마치고 탭 화면이 처음 뜰 때 등록 화면을 연다. 온보딩 중에 앱을 끄면 잊는다.

## 기기에서 확인할 것 (아직 안 함)

개발 빌드나 시험판 빌드가 필요하다(Expo Go 안 됨). 각 항목에서 등록을 하나 저장한 뒤 설정 → 지오펜스 확인 → "분석 이벤트"에서 `register_completed (quick_action)`이 하나 늘었는지 본다.

| # | 상태 | 하는 일 | 기대 |
|---|---|---|---|
| 1 | 앱 꺼짐(앱 전환기에서 위로 밀어 종료) | 아이콘 길게 누르기 → "살 것 추가" | 스플래시 뒤 등록 화면. 저장하면 지도 탭으로 돌아감 |
| 2 | 백그라운드(홈으로 나감) | 같음 | 보던 화면 위에 등록 화면. 저장하면 보던 화면으로 |
| 3 | 등록 화면을 띄운 채 백그라운드 | 같음 | 등록 화면이 하나만 있다(겹쳐 쌓이지 않음) |
| 4 | 새로 설치(온보딩 전) | 같음 | 온보딩 1단계. 마치면 등록 화면 |
| 5 | 앱 안에서 + 로 등록 | — | `register_completed (app)` |
| 6 | 지오펜스 알림을 받고 본문을 누름 | — | `notification_received`, `arrival_opened (notification)` |
| 7 | 설정 → 내 데이터 모두 지우기 | — | 이벤트가 "없음" |

Android는 정적 바로가기라 설치 직후부터 보인다. iOS도 정적 항목이라 설치 직후부터 보인다.
