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
- 도착 알림 작업이 권한 조회·알림 예약을 기다리는 사이에 지우기가 끝나면, 그 작업은 알림 내역·재알림 간격·`notification_received`를 쓰지 않는다. `settings.wipeGen`(지울 때마다 1씩 오름)을 await 앞에서 읽어 두고, 쓰기 직전에 비교한다(`app/src/geofence/deliver.ts`). 알림 자체는 이미 떴을 수 있다.
- 외부 분석 SDK를 정하면 `app/src/analytics/core.ts`의 `AnalyticsSink`를 하나 더 만들어 `addAnalyticsSink`로 넣는다. 그때 개인정보 처리방침 수정이 필요하다.
- 시험판 디버그 화면(설정 → 지오펜스 확인)에 이벤트 개수가 나온다.

## 왜 라이브러리를 쓰지 않았나

`expo-quick-actions`(MIT, Evan Bacon, 최신 6.0.2 · 2026-05)를 먼저 봤다. 코드를 읽어 보니 SDK 58에서 iOS **앱이 꺼진 상태**의 빠른 실행을 놓칠 가능성이 높아 쓰지 않았다(기기에서 재현해 본 것은 아니다).

- SDK 58은 Scene 생명주기를 쓴다(`ExpoAppSceneDelegate`). 앱이 꺼진 상태에서 빠른 실행으로 켜지면 `connectionOptions.shortcutItem`을 `application(_:performActionFor:)`로 넘긴다. `launchOptions[.shortcutItem]`에는 들어오지 않는다.
- `expo-quick-actions`는 앱이 꺼진 상태의 항목을 `launchOptions`에서만 읽고, `performActionFor`로 온 것은 JS가 듣고 있을 때만 이벤트로 보낸다. 이 시점에는 JS가 아직 없어서 이벤트가 사라진다.
- 쓰지 않는 앱 아이콘 바꾸기 모듈도 같이 들어온다.

그래서 더 작게 만들었다.

- **Android**: 정적 App Shortcut(`res/xml/shortcuts.xml`)이 투명 중계 화면 `QuickAddActivity`(`app/modules/quick-action/android`, Kotlin 약 30줄)를 연다. 중계 화면이 `ping://register?source=quick_action`을 `MainActivity`로 넘기고 바로 닫힌다. 앱이 꺼져 있으면 첫 URL로, 백그라운드면 `singleTask` → `onNewIntent` → expo-router가 받는다.
  - 중계 화면을 둔 이유: 정적 바로가기의 첫 intent에는 OS가 `FLAG_ACTIVITY_NEW_TASK | FLAG_ACTIVITY_CLEAR_TASK`를 붙인다([Android 문서](https://developer.android.com/develop/ui/compose/system/shortcuts/managing-shortcuts)). `MainActivity`를 바로 열면 앱 task가 지워져, 보던 화면과 쓰던 등록 초안이 사라지고 저장 뒤 보던 화면으로 돌아오지 못한다. 중계 화면은 `taskAffinity=""`라 자기 task만 지워진다.
  - 비교한 다른 방법: 동적 바로가기는 플래그를 직접 정할 수 있지만 `ShortcutManager`를 부르는 네이티브 코드와 JS 호출이 필요하고, 앱을 한 번 켜기 전에는 보이지 않는다. `launchMode`만 바꾸는 것은 `CLEAR_TASK`를 막지 못한다. 중계 화면이 문서가 권하는 방법이고 코드가 가장 작다.
  - 중계 화면은 런처가 열 수 있게 `exported="true"`다. `ping://` 딥링크만 앱 안으로 넘기므로 `MainActivity`가 이미 받는 것 이상은 열지 않는다.
- **iOS**: Info.plist 정적 `UIApplicationShortcutItems` + 로컬 Expo 모듈(`app/modules/quick-action`, Swift 약 70줄). `performActionFor`가 type을 받아 두면 JS(`useQuickActions`)가 마운트될 때, 네이티브 이벤트가 올 때, 앱이 앞으로 올 때 `takePending()`으로 꺼낸다. 꺼내면 비워지므로 두 번 이동하지 않는다.
- 둘 다 `app/plugins/withQuickAction.js` config plugin이 만든다(`ios/`·`android/`는 손대지 않는다).

## 온보딩 전

- 등록 화면은 온보딩을 마치지 않았으면 열리지 않고 온보딩으로 보낸다(Android 딥링크는 탭 화면의 온보딩 확인을 거치지 않으므로).
- 빠른 실행으로 들어왔으면 기억해 두었다가(메모리), 온보딩을 마치고 탭 화면이 처음 뜰 때 등록 화면을 연다. 온보딩 중에 앱을 끄면 잊는다.

## 알려진 제약

- **다운그레이드 뒤 지우기**: 이 PR이 든 빌드(DB v5)를 쓰다가 이전 빌드(v4 코드)를 설치하고 "모두 지우기"를 누르면, 이전 코드는 `analytics_events`를 모른다. 그래서 다시 새 빌드로 올렸을 때 그 전 이벤트가 남는다. 스토어 배포에서는 이전 버전을 설치할 수 없다(App Store, Play `versionCode`). 그래서 TestFlight에서 이전 빌드를 고르거나 개발 빌드를 바꿔 깔 때만 생긴다. 이전 코드의 지우기를 나중에 알아낼 확실한 표시가 없어 고치지 않았다(브랜드·알림 내역이 비어 있는 것만으로는 직접 다 지운 사용자와 구별되지 않는다). 이벤트에는 이름·출처·시각만 있어 남아도 개인정보는 아니다.
- **Android 빌드 미확인**: 이 맥에는 Android SDK가 없어 중계 화면(Kotlin)과 바로가기를 빌드하지 못했다. `npx expo prebuild` 결과(`shortcuts.xml`의 `targetClass`)와 autolinking이 모듈을 찾는 것까지만 확인했다.

## 기기에서 확인할 것

개발 빌드나 시험판 빌드가 필요하다(Expo Go 안 됨). 각 항목에서 등록을 하나 저장한 뒤 설정 → 지오펜스 확인 → "분석 이벤트"에서 `register_completed (quick_action)`이 하나 늘었는지 본다.

| # | 상태 | 하는 일 | 기대 |
|---|---|---|---|
| 1 | 앱 꺼짐(앱 전환기에서 위로 밀어 종료) | 아이콘 길게 누르기 → "살 것 추가" | 스플래시 뒤 등록 화면. 저장하면 지도 탭으로 돌아감 |
| 2 | 백그라운드(홈으로 나감) | 같음 | 보던 화면 위에 등록 화면. 저장하면 보던 화면으로 |
| 3 | 등록 화면을 띄운 채 백그라운드 | 같음 | 등록 화면이 하나만 있다(겹쳐 쌓이지 않음) |
| 3a | **Android**: 등록 화면에 브랜드·품목을 적다가(저장 안 함) 홈으로 나감 | 같음 | 적던 내용이 그대로 남아 있다(앱이 다시 시작되지 않음). 최근 앱 목록에 빈 화면이 따로 생기지 않는다 |
| 3b | **Android**: 목록 탭을 보다가 홈으로 나감 | 같음 → 저장 | 저장하면 목록 탭으로 돌아온다 |
| 4 | 새로 설치(온보딩 전) | 같음 | 온보딩 1단계. 마치면 등록 화면 |
| 5 | 앱 안에서 + 로 등록 | — | `register_completed (app)` |
| 6 | 지오펜스 알림을 받고 본문을 누름 | — | `notification_received`, `arrival_opened (notification)` |
| 7 | 설정 → 내 데이터 모두 지우기 | — | 이벤트가 "없음" |
| 8 | Android 빌드 | `npx expo run:android` 또는 시험판 빌드 | 빌드 성공. `adb shell dumpsys shortcut`에서 `quick_add`가 보인다 |

Android는 정적 바로가기라 설치 직후부터 보인다. iOS도 정적 항목이라 설치 직후부터 보인다.

## 기기 확인 결과

### iOS (2026-12-25)

- 빌드: 커밋 `de07a46`, EAS `preview` 프로필 로컬 빌드, iPhone 15 Pro Max에 USB로 설치(`xcrun devicectl device install app`)
- 확인 방법: 사람이 기기에서 직접 눌러 보고 결과를 알려 줌. 이벤트 개수는 디버그 화면에서 사람이 봄(자동으로 읽어서 확인하지는 않음)

| # | 결과 |
|---|---|
| 1 앱 꺼짐 | 통과 |
| 2 백그라운드 | 통과 |
| 3 등록 화면을 띄운 채 백그라운드 | 통과 |
| 4 새로 설치(온보딩 전) | 안 함. 앱을 지웠다 다시 깔아야 해서 미룸 |
| 5 앱 안에서 + 로 등록 | 통과 |
| 6 지오펜스 알림 → 도착 화면 | 안 함. 매장 근처 현장 확인 필요 |
| 7 내 데이터 모두 지우기 | 통과 |

### Android

- 아직 안 함(3a, 3b, 8 포함). 이 맥에 Android SDK가 없어 빌드도 하지 못했다. 중계 화면(`QuickAddActivity`)은 기기에서 확인한 적이 없다.
