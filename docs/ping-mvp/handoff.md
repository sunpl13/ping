# Ping — 작업 인수인계 (다른 머신에서 이어 하기)

> 갱신일 2026-12-24 (§3-5와 §4 맨 위, 시험판 관련 줄만. 스토어 상태는 12-18에 확인한 값) · 배포 브랜치 `main` · 현재 단계: 1.0.0 출시 준비와 알림 성공률 실측 준비(§3-5). iOS 1.0.0은 App Store 심사 대기 중, Android는 Google Play 비공개 테스트(버전 4)를 검토에 제출함(§3-4). 현장 실측은 출퇴근길 사용으로 대신하는 중

이 문서 하나만 읽으면 다른 머신에서 이어 할 수 있게 적었다. 계획은 [roadmap.md](roadmap.md), 실측 기록은 [trial-results.md](trial-results.md)에 있다.

## 1. 지금 상태 한눈에

| 영역 | 상태 |
|---|---|
| 앱 코드 (`app/`) | 앱 버전 1.0.0. 시험판 단계 1~6 이후 Android 수정·리팩토링·광고(§3-1, §3-2), 출시 준비·"샀어요"·특정 장소 등록·지점 단위 재알림(§3-3). 앱 테스트 119개, 서버 테스트 40개 통과(2026-12-17) |
| 장소 서버 (`supabase/`) | 서울 리전 Supabase에 배포. `nearby-places`, `brand-request` Edge Function. 카카오 카테고리는 전체 경로로 저장. 새 함수 `place-search`(PR #21)는 배포했는지 이 문서 작성 때 확인하지 못함(§4) |
| 번들 ID | `app.pingnear.ping` (iOS·Android 같음). 회사 앱이 아니므로 `com.sooplive.*`는 쓰지 않는다 |
| EAS 계정 | `overall`은 회사 조직이 아니라 개인 Expo 계정의 사용자 이름이다. 그대로 쓰기로 함(2026-12-14) |
| 앱 이름·아이콘 | "Ping", B안 라임 책갈피. iOS는 `app/assets/expo.icon`, Android는 adaptive icon |
| iOS 출시 빌드 | production 프로필, EAS 원격 빌드 번호. 2026-12-17 로컬 빌드는 실패한 첫 시도에서 8, 성공한 재시도에서 9가 됐다. TestFlight에는 1.0.0 (9)가 있다(§3-3) |
| 스토어 | App Store Connect 1.0.0은 "심사 대기 중"(2026-12-18 확인, 붙은 빌드는 7). Google Play는 앱을 만들고 비공개 테스트 Alpha에 버전 4를 검토 제출(2026-12-18). 값은 [store/listing.md](../../store/listing.md), 경과는 §3-4 |
| 개인정보 처리방침 | 2026-12-17 공지, 2026-12-24 시행. `gh-pages`에 게시함(`8f6775e`) |
| iOS 시험판 빌드 | [a07db1cc](https://expo.dev/accounts/overall/projects/ping/builds/a07db1cc-26e8-4bc3-9c3a-b3b80a8b67de)(`main` `693c5f5`, 0.1.0 (1)). Firebase `internal` 그룹(3명)에 배포. ad hoc 서명이라 등록된 iPhone(7대)에만 설치된다. 테스터 기기가 들어 있는지는 확인 전 |
| Android 시험판 빌드 | [0165211f](https://expo.dev/accounts/overall/projects/ping/builds/0165211f-8c20-4c3d-af7a-cdde396e7d95)(`main` `693c5f5`, 0.1.0 (1)). Firebase `internal` 그룹(3명)에 배포. 같은 내용 + 저장 버튼 여백 전 빌드(`205199e3`)를 Galaxy(SM-S918N)에 덮어 설치해 실행 확인. 죽던 빌드와 이전 릴리스는 Firebase에서 지움 |
| 실측용 시험판 (2026-12-24) | `f86560d`(#43 + #44를 합친 로컬 커밋. GitHub에는 없고, 내용이 같은 커밋은 #44의 `4c72a19`). iOS 1.0.0 (11), Android 1.0.0 (7). 이 Mac에서 로컬 빌드해 iPhone 15 Pro Max와 Galaxy(SM-S918N)에 직접 설치함. **`main` 빌드가 아니라 팀에 배포하지 않는다**(§3-5) |
| Firebase | 프로젝트 `ping-250f4`(개인 Google 계정, Spark 무료). 앱 `Ping Android`, `Ping iOS`(2026-12-14 등록). App Distribution만 씀, SDK·애널리틱스 없음. 이 Mac의 Firebase CLI는 다른 계정이라 콘솔에서 올림 |
| 네이버 콘솔 | Maps Application의 iOS Bundle ID·Android 패키지를 `app.pingnear.ping`으로 바꿈 |
| 카카오 | `Ping` 앱, REST 키는 Supabase 비밀값 `KAKAO_REST_KEY`에만 있다 |

### 브랜치 규칙 (2026-12-14부터)

- **배포에 나가는 빌드(Firebase App Distribution, TestFlight, 스토어)는 `main`에서만 만든다.**
- 작업은 브랜치(또는 Orca 하위 워크트리)에서 하고, PR로 `main`에 머지한 뒤 `main`에서 빌드한다.

## 2. 다른 머신 준비

1. `git clone https://github.com/sunpl13/ping` (배포 기준은 `main`)
2. `cd app && npm install`
3. `app/.env.example`을 `app/.env.local`로 복사해 값을 채운다. 값은 레포에 없다. 아래 중 편한 곳에서 가져온다.
   - EAS: `npx eas-cli login` 후 `npx eas-cli env:pull --environment development` (EAS 프로젝트 `overall/ping`)
   - 네이버 클라우드 콘솔(Client ID), Supabase 대시보드(URL·anon 키)
4. 서버 작업이 필요하면 [supabase/README.md](../../supabase/README.md)의 배포 절을 따른다(프로젝트 ref는 [trial-results.md](trial-results.md#배포와-개발-빌드)의 대시보드 링크에 있다). 카카오 키는 Supabase 비밀값에 이미 있다
5. iOS 실기기 확인은 Xcode가 있는 Mac에서. 개발 빌드는 Metro가 필요하다: `cd app && npx expo start --dev-client --lan --port 8081`. 시험판(preview) 빌드는 Metro 없이 돈다

### 자주 쓴 명령

| 목적 | 명령 |
|---|---|
| 테스트 | `cd app && npm test` / 서버는 [supabase/README.md](../../supabase/README.md)의 테스트 절 |
| 타입·린트 | `cd app && npm run typecheck && npm run lint` |
| 시험판 빌드 | `cd app && npx eas-cli build --profile preview --platform all` (iOS 자격증명이 필요하면 대화형으로) |
| iOS 출시 빌드(로컬) → TestFlight | `cd app && NODE_OPTIONS=--use-system-ca eas build --profile production --platform ios --local --output <경로>/ping.ipa` → `eas submit -p ios --path <경로>/ping.ipa`. `main`에서만 |
| 로컬 빌드가 `pod install`에서 실패 | "could not find compatible versions for pod"면 이 Mac의 스펙 목록이 낡은 것이다. `pod repo update` 후 다시 빌드(2026-12-17 `Google-Mobile-Ads-SDK 13.13.0`) |
| 개발 빌드 | `--profile development` |
| iPhone에 설치 | `xcrun devicectl list devices` → `xcrun devicectl device install app --device <UDID> <앱 경로>` (폰 잠금 해제 필요) |
| 회사 네트워크에서 EAS CLI | 인증서 오류가 나면 `NODE_OPTIONS=--use-system-ca`를 앞에 붙인다. 로컬 Gradle 릴리스 빌드는 같은 이유(PKIX)로 실패해서 EAS로 빌드한다 |
| Android 덮어 설치(데이터 유지) | `adb install -r <apk>`: 서명 키가 같은 EAS 빌드끼리만 된다 |
| Android 처음부터 다시 | `adb uninstall app.pingnear.ping && adb install <apk>`: 권한·온보딩·데이터가 모두 지워진다 |
| Android 죽음 원인 | `adb logcat -b crash -d` |
| EAS 로그 보기 | 내려받은 로그는 brotli 압축이다: `brotli -dc <파일>` |

## 3. 이번 세션에서 한 일 (2026-12-12 ~ 12-14)

커밋 순서대로. 자세한 변경은 `git log main..HEAD`.

| 커밋 | 내용 |
|---|---|
| `8d1552a` | Android 빌드 실패(`com.naver.maps:map-sdk` 못 찾음) 수정: `expo-build-properties`에 네이버 Maven 저장소 추가. EAS 프로젝트 연결 |
| `e78ee5a`, `73108aa` | 지도 핀이 가로로 긴 빈 막대로 나오던 문제. 원인: iOS에서 커스텀 뷰 마커를 레이아웃 전에 이미지로 캡처함. 해결: PNG 이미지(1x/2x/3x) + 네이티브 caption으로 바꿈 |
| `2c92e3b` | Codex가 디자인한 핀(다이소 로고 핀, 쇼핑백 핀), 카카오 지점명 표시, iOS 26+ 리퀴드 글래스 하단 탭(`expo-router/native-tabs`, Android는 기존 탭 유지) |
| `b302531` | 글래스 탭 바 아래로 설정·알림·목록 내용이 가려지던 문제: `useTabBarInset()`로 아래 여백을 줌 |
| `a87862c` | EAS `preview` 프로필이 시험판(`EXPO_PUBLIC_TRIAL=1`)으로 빌드되게 함. 환경변수를 `preview` 환경에도 공유 |
| `aedabf5` | 번들 ID·패키지를 `app.pingnear.ping`으로 변경. 네이버 지도 앱 열기 `appname`도 바꿈 |
| `45bda2f` | 앱 아이콘 B안(라임 책갈피). Codex가 5안 중 골라 만듦 |
| `14908bb` 이후 | 기록 문서: 시험판 빌드, 오프라인(비행기 모드) 측정 항목, 이 인수인계 문서 |

Codex(별도 Orca 세션)가 맡은 것: 핀 디자인, 앱 아이콘, 카카오 카테고리 전체 경로 저장(서버 배포 완료), `isShoppingCategory`.

### 알아 둘 함정

- `@mj-studio/react-native-naver-map` iOS: 마커에 커스텀 뷰를 넣으면 빈 이미지가 된다. `image` + `caption`을 쓴다
- NativeTabs: 각 탭이 자체 SafeArea를 가져서 iOS의 `insets.bottom`에 탭 바 높이가 들어 있다. `disableAutomaticContentInsets`는 핫 리로드로 바뀌지 않으니 앱을 다시 띄운다
- 새 번들 ID로 iOS를 빌드할 때는 비대화형 모드가 자격증명을 못 찾는다. 대화형으로 한 번 돌린다
- Metro는 백그라운드 2시간 한도에 걸려 꺼질 수 있다

## 3-1. 이어서 한 일 (2026-12-14 오후)

이슈마다 Orca 하위 워크트리에서 고치고 이 브랜치에 머지했다(워크트리는 머지 후 지움).

| 커밋 | 내용 |
|---|---|
| `4462970` | **Android 릴리스가 켜자마자 죽음**: AdMob SDK가 끌어오는 옛 WorkManager 2.7/Room 2.2가 DB 클래스를 리플렉션으로 만드는데, R8 전체 모드가 기본 생성자를 지웠다. `extraProguardRules`로 `RoomDatabase` 하위 클래스 생성자를 남김 |
| `fc6ca3e` | 스플래시: Expo 기본 그림 → 라임 책갈피(`imageWidth` 200). JS에서 같은 그림을 이어 받아 고리 두 개가 퍼지고 사라짐(`ui/AnimatedSplash.tsx`, 동작 줄이기면 페이드만). 온보딩 4단계가 비어 보이던 문제(`flex: 1`로 높이 0) |
| `9567fba` | "항상 허용" 안내: 온보딩 2단계에서 "앱 사용 중"만 받으면 설정 안내 화면을 한 장 더 보여 주고, 설정에서 돌아오면 권한을 다시 읽어 자동으로 넘어감. 홈 안내 띠는 "거부"와 "앱 사용 중만"을 나눔(`lib/locationPerm.ts`) |
| `e008261` | 사야 할 것 추가 화면의 배너를 저장 버튼 아래 → "어디서/무엇을" 두 섹션 사이로 옮김(잘못 누르기 방지) |
| `459c9db`, `0ec593e` | Android 글자가 입력창·칩·탭 이름에서 아래로 밀려 잘림: `includeFontPadding: false`(`theme.ts`의 `noFontPadding`, `inputText`) |
| `1aa0259` | 리팩토링 H1: 지도 핀 목록이 내 위치에 의존하지 않게 함(위치 갱신마다 핀 전체가 다시 그려지던 문제). 거리는 시트에서 계산 |
| `fec04d7`, `756e84b` | 리팩토링 H2: 앞 화면 위치 갱신을 10m 이동마다로(`distanceInterval`). `timeInterval`은 Android 전용이라 iOS에서는 5초가 지켜지지 않았다. spec §5-4 문구도 바꿈 |
| `3ccb1fe` | 리팩토링 M2: 포커스가 없는 탭은 데이터가 바뀌어도 다시 읽지 않고, 돌아올 때 읽음(`lib/repoQuery.ts`) |
| `856dc01` | 리팩토링 M3: 품목 사진을 `expo-image`로 표시 |
| `58b295f` | `Register`(236줄)를 `features/register/`의 `BrandPicker`·`ItemRows`·`Field`로 나눔. 원칙: 컴포넌트 하나는 200줄 아래 |

리팩토링 검토(vercel-react-native-skills 기준)에서 남긴 낮음 항목: 목록 탭 정렬이 걸을 때 흔들림(M1, H2로 줄었는지 기기 확인), 눌림 애니메이션을 제스처 핸들러로(L4), 시간 범위 선택기 측정 방식(L5), 글꼴을 빌드 때 포함(L7), iOS `borderCurve`(L8). 기기에서 문제가 보일 때만 고친다.

### 알아 둘 함정 (Android)

- 릴리스 빌드는 R8 전체 모드다(SDK 58 템플릿). 리플렉션을 쓰는 옛 라이브러리가 들어오면 `extraProguardRules`가 필요할 수 있다
- Noto Sans KR은 Android 글꼴 여백이 커서(줄 높이가 글자 크기의 약 2.9배) `lineHeight` 없이 높이가 고정된 칸에 넣으면 잘린다. `noFontPadding`을 쓴다
- Android 11+는 "항상 허용"을 창으로 묻지 않고 앱 설정 화면을 연다. iOS도 처음 창에는 "앱 사용 중"까지만 있다
- 컴포넌트 길이 재기: 파일 길이가 아니라 함수 단위로 잰다(온보딩 파일은 246줄이지만 단계별 컴포넌트는 짧다)

## 3-2. 이어서 한 일 (2026-12-14 저녁)

| 커밋·PR | 내용 |
|---|---|
| `5e592ff` | 지도 하단 시트를 펼친 화면에 네이티브 광고 카드(`AdNativeCard placement="place"`) |
| `25db614` | 시험판(`EXPO_PUBLIC_TRIAL=1`)과 개발 빌드는 실제 광고 ID가 있어도 Google 테스트 광고만 씀(`lib/adUnit.ts`). 자기 앱 광고를 누르는 무효 트래픽 방지 |
| PR #7 (`dfee1c9`) | 위 작업과 §3-1 전체를 `main`에 머지 |
| PR #8 (`693c5f5`) | 등록 화면 저장 버튼 아래 여백(`paddingBottom: 16`). 기기에서 확인함 |

- AdMob: 계정 정보 확인이 끝나 광고 게재가 켜짐. 애드센스 결제 계정 본인 확인(서류 제출)이 남음: AdMob → 지급 → 결제 계정 문제 → 지금 확인하기. 하기 전에는 지급 지연·최대 원천징수 세율이 걸릴 수 있다
- 회사 네트워크는 TLS를 회사 인증서로 검사한다. EAS CLI는 §2 표의 `NODE_OPTIONS=--use-system-ca`로 통과한다(2026-12-14 다시 확인)

## 3-3. 이어서 한 일 (2026-12-15 ~ 12-17)

모두 PR로 `main`에 머지했다. 자세한 내용은 각 PR 본문.

| PR | 내용 |
|---|---|
| #9 | 2026-12-14 저녁 인수인계(§3-2) |
| #10 | `eas.json` production 프로필(`autoIncrement`, Android `app-bundle`, Play 내부 테스트 트랙 초안), Expo 패치 업데이트 |
| #11, #12 | 개인정보 처리방침 웹페이지(`site/privacy`)와 본문 정리 |
| #13 | App Store·Google Play 스크린샷과 그래픽 이미지(`store/`). 다시 뽑는 소스는 `store/source/` |
| #14 | **같은 알림이 3번 뜨던 문제**: iOS가 진입 이벤트를 거의 동시에 여러 번 보내 재알림 간격 검사를 동시에 통과했다. 이벤트를 하나씩 처리(`lib/serial.ts`)하고 브랜드 묶음별 고정 알림 ID를 씀. 광고 수위 G, ATT 문구 제거, 처리방침을 비맞춤형 광고로 맞춤 |
| #15 | 앱 버전 0.1.0 → 1.0.0(App Store Connect 버전과 맞춤) |
| #16 | 이마트·올리브영·약국 핀(`BRAND_PINS`). 상표 사용 허락은 다이소와 마찬가지로 출시 전에 필요 |
| #17 | 도착 알림 "샀어요" 버튼(iOS는 앱을 열어 처리, Android는 백그라운드 작업), 설정 "오늘은 알림 끄기"(`pausedUntil`) |
| #18 | 설정 선택 칸이 미끄러지는 움직임과 선택 진동(`ui/Segmented.tsx`) |
| #19, #20 | 스토어 이름 "Ping - 사고 싶은 게 생긴 순간, 핑", [store/listing.md](../../store/listing.md)를 App Store Connect 값과 맞춤 |
| #21 | 등록 화면 "근처 아무 곳 / 특정 장소" 전환. 특정 장소는 새 Edge Function `place-search`로 검색해 한 지점만 감시(단일 지점 브랜드, SQLite 마이그레이션 3). 카테고리 이름("편의점")으로도 매칭. 설계는 `docs/superpowers/specs/2026-12-17-place-pick-design.md` |
| #22 | 개인정보 처리방침 공지 2026-12-17, 시행 2026-12-24 |
| #23 | **재알림 간격을 브랜드 단위에서 지점 단위로**: 지하철로 목동을 지나며 받은 다이소 알림 때문에, 내린 고속터미널역 앞 다이소에서 하루 종일 울리지 않았다. 이제 1시간/하루 간격은 같은 지점에만 적용하고, 같은 브랜드의 다른 지점은 30분(`BRAND_GAP_MS`, 추정값) 뒤 다시 울린다. 새 테이블 `last_place_alert`(마이그레이션 4), 설정 제목 "같은 매장 다시 알림". spec §8 결정 기록 갱신 |

- TestFlight(2026-12-17): `main` `e9f2d02`로 iOS 로컬 빌드 1.0.0 (9). 첫 시도(8)는 `pod install` 실패(§2 표), `pod repo update` 후 성공. IPA 안 JS 번들에 #23 변경(`last_place_alert`)이 들어 있는 것을 확인하고 `eas submit`으로 업로드([제출 기록](https://expo.dev/accounts/overall/projects/ping/submissions/7b96a65b-880b-4705-94bc-4ada23229a4d)). Apple 처리 완료와 테스터 배포는 App Store Connect에서 확인
- `expo doctor`가 SDK 기대 버전보다 낮은 패키지 7개를 경고한다(`expo` 58.1.3 → ~58.1.4, `@expo/ui`, `expo-notifications`, `expo-router`, `expo-task-manager`, `react-native-worklets`, `jest-expo`). 빌드를 막지는 않는다

### 알아 둘 함정

- 지오펜스 백그라운드 작업이 알림을 거른 이유(`cooldown`, `initial_inside` 등)는 시험판에서만 휴대폰 파일에 남는다(`src/geofence/trialLog.ts`, 2026-12-24). 보는 방법과 판정은 [trial-results.md §1](trial-results.md). 출시 빌드에서는 실제로 울린 알림 내역만 알 수 있다
- 마이그레이션 번호는 브랜치끼리 겹치기 쉽다(#21과 #23이 둘 다 3단계를 썼다). 리베이스할 때 뒤에 머지되는 쪽 번호를 올린다

## 3-4. 이어서 한 일 (2026-12-18): Google Play 비공개 테스트 제출

| PR | 내용 |
|---|---|
| #24 | 2026-12-17 인수인계 |
| #25, #27 | App Store 헤더·검색 결과용 크리에이티브 자산, 자산 보관함 기록 |
| #26, #28 | 반경 안에서 등록하면 근처 지점을 토스트로 알림, 토스트가 알림 설정·재알림 간격을 따르게 함 |
| #29 | **백그라운드 위치 안내 문구**: 권한 창 전 온보딩 화면에 Google 권장 문장 "Ping은 앱이 종료되었거나 사용 중이 아닐 때도 위치 데이터를 수집하여 매장 근처 알림 기능을 지원합니다."를 넣음. Play 백그라운드 위치 권한 선언 요건 |
| #30 | [store/listing.md](../../store/listing.md)에 Play 선언·데이터 보안·콘텐츠 등급·비공개 테스트 기록 |

- **Play 앱 만들기와 앱 콘텐츠**: 개발자 계정(개인) 확인 후 앱 생성(패키지 `app.pingnear.ping`, 무료, 카테고리 쇼핑). 스토어 등록정보, 앱 콘텐츠 선언 10개, 데이터 보안, 콘텐츠 등급(전체이용가)을 모두 저장. 세부 값은 listing.md
- **결정(2026-12-18)**
  - 만 14세 미만도 막지 않는다. Play 타겟층은 13~15세·16~17세·만 18세 이상(Play가 13세 미만 선택을 막음). 법정대리인 동의 문제는 [privacy-policy.md §3](privacy-policy.md#3-법률-검토-때-물어볼-것) 법률 질문으로 남음
  - Play 자세한 설명의 재알림 문구는 지점 단위로 고침. App Store 설명은 심사 중인 iOS 빌드 7(`a2977a7`, #23 이전)의 동작과 맞아서 다음 iOS 버전에서 바꾼다
  - 비공개 테스트 빌드는 production 그대로 실제 광고를 쓴다(테스터 57명에게 실제 광고 노출)
- **비공개 테스트**: 개인 계정은 프로덕션 신청 전에 테스터 12명 이상으로 14일 이상 비공개 테스트가 필요하다. 도플리(크몽) 테스터 서비스와 계약했고, 업체 가이드는 https://kyulabs.notion.site/1beb1a95c66380f8a879ca1e13089215 . 트랙 Alpha, 국가 대한민국, 이메일 목록 "도플리 테스터"(업체 CSV 57명 전원)
- **빌드**: 버전 3(`547ca5e`)을 먼저 올렸다가, 백그라운드 위치 권한 선언에 시연 영상이 필수라 #29 문구를 넣은 버전 4(EAS `f557ace5`, `547ca5e` + #29, **#28은 빠짐**)로 바꿈. 버전 3은 Play 번들 라이브러리에만 남음
- **백그라운드 위치 권한 선언**: 앱의 목적·기능 설명(한국어)과 시연 영상 https://youtube.com/shorts/GSnyM21bYjw (일부 공개). 영상은 Codex 작업자가 Android 14 에뮬레이터에서 실제 앱을 녹화(안내 화면 → 권한 창 → 항상 허용 → 등록 → 앱 종료 상태에서 다이소 명동역점 100m 알림 → 목록). 원본·AAB는 이 Mac의 `~/Movies/Ping-Play-Disclosure`. 에뮬레이터와 작업 공간은 정리함
- **검토 제출(2026-12-18)**: 게시 개요에서 변경사항 14개 제출. 관리형 게시가 꺼져 있어 승인되면 바로 테스터에게 배포된다. 테스터 링크(승인 뒤 목록에 있는 계정만 열림): 참여 https://play.google.com/apps/testing/app.pingnear.ping , 설치 https://play.google.com/store/apps/details?id=app.pingnear.ping . 첫 출시라 승인 전에는 "요청한 URL을 찾을 수 없습니다"가 정상
- **EAS `production` 환경**: 2026-12-18 `env:list`로 이름만 확인. AdMob 6개, `EXPO_PUBLIC_CONTACT_EMAIL`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `NAVER_MAP_CLIENT_ID`가 있고 `EXPO_PUBLIC_TRIAL`은 없다

### 알아 둘 함정

- **App Store 심사 대기 중인 1.0.0에 붙은 빌드는 7**(`a2977a7`, #23 지점 단위 재알림 이전)이다. §3-3의 TestFlight 1.0.0 (9)가 아니다(2026-12-18 App Store Connect 화면에서 확인). 9로 바꾸려면 심사에서 빼고 빌드를 바꿔 다시 제출해야 한다
- Play Console의 Angular 폼은 브라우저 자동화의 `click`/`check`로는 값이 바뀌지 않는 경우가 많다. 좌표 클릭이나 포커스 후 입력이 통했다
- 백그라운드 위치 선언의 동영상 칸은 HTML상 필수 표시가 없지만, 비어 있으면 저장 버튼이 켜지지 않는다

## 3-5. 이어서 한 일 (2026-12-24): 알림 성공률 측정, 데이터 지우기 수정, 시험판 설치

### 왜 했나

수익 모델을 검토해 보니 가장 위험한 가정이 "매장 앞에서 알림이 제때 온다"였다. 이 값이 비어 있어서, 재는 방법부터 두 가지로 만들었다.

| | 실측 로그 (#43) | 자동 집계 (#42) |
|---|---|---|
| 누가 재나 | 우리가 매장에 직접 가서 | 유저가 할 일 없음 |
| 어디서 | 시험판·개발 빌드만 | 출시 빌드만 |
| 남는 것 | 휴대폰 안 파일: 이벤트, 결과, 거리, 감시 요청 목록 | 서버로 날짜·횟수·OS·앱 버전만 |
| 답하는 질문 | 10번 중 9번 오는가, 안 왔다면 왜 | 버전이 바뀌며 좋아지나 나빠지나 |
| 한계 | 직접 가야 해서 횟수가 적다 | **실제 성공률이 아니다.** 매장 근처에서 앱을 연 경우만 센다 |

처음에는 실측 로그를 여러 사람에게서 모으려 했다. 유저가 기록을 내보낼 리 없다는 지적에 따라 유저 쪽은 자동 집계로 따로 만들었다.

### PR 상태 (2026-12-24 오후 확인)

| PR | 내용 | Codex 검토 | 상태 |
|---|---|---|---|
| [#43](https://github.com/sunpl13/ping/pull/43) | 시험판 실측 로그 | 5회 만에 "머지 가능" | 열림. **먼저 머지** |
| [#44](https://github.com/sunpl13/ping/pull/44) | 지운 데이터가 되살아나는 문제 | 3회 만에 "머지 가능" | 열림. #43과의 충돌을 이 브랜치에서 미리 풀었다 |
| [#42](https://github.com/sunpl13/ping/pull/42) | 알림 성공·놓침 자동 집계 | 4회 만에 "머지 가능" | 열림. base가 `sunpl13/funnel-metrics`(#39)라 **#39를 먼저 머지하고 base를 `main`으로 바꾼다** |

- #42는 서버와 개인정보 처리방침이 함께 바뀐다. 사람이 읽고 승인한 뒤 **DB → Edge Function → 앱** 순서로 배포한다. 배포와 처리방침 공고는 아직 하지 않았다.
- #42와 #44는 둘 다 `app/src/geofence/engine.ts`·`native.ts`를 고친다. git 충돌은 없지만(`git merge-tree`), 합친 코드로 테스트하지는 않았다. 나중에 머지하는 쪽에서 전체 검사를 다시 돌린다.

### 데이터 지우기에서 고친 것 (#44)

"내 데이터 모두 지우기"를 누를 때 이미 기다리던 작업이 끝나면서 지운 내용을 다시 저장했다. 네 경로를 테스트로 재현하고 막았다.

| 지우는 순간 하던 일 | 되살아나던 것 | 막은 방법 |
|---|---|---|
| 알림을 띄우는 중 | 알림 내역의 매장·품목 | 저장 직전에 브랜드가 남아 있는지 확인 |
| 주변 매장을 받아오는 중 | 매장 캐시 | 같음 |
| 브랜드 추가 요청의 응답 대기 | 요청한 가게 이름 | 지운 횟수(`repo.wipeCount()`) 비교 |
| 알림 권한 확인 중 | 지운 매장의 새 알림 | 권한을 먼저 확인하고 알림 내용을 나중에 만듦 |

남은 한계: 이미 뜬 알림은 지우지 않는다. 묶음 알림에서 브랜드 일부만 지우면 묶음 전체가 내역에 남는다. 마지막 "샀어요" 알림의 식별자가 내부 설정값에 남는다.

### 확인한 것과 하지 않은 것

- 확인: #43과 #44를 합친 코드로 타입 검사, 린트, 앱 테스트 170개, E2E 143개 통과. 두 폰에서 앱이 켜지고, Galaxy는 지도와 현재 위치까지 화면으로 확인.
- 하지 않음: 잠금 상태에서 로그가 남는지, 기록 내보내기, 실제 매장 앞 알림, iPhone 화면. 첫 연습 방문에서 본다([trial-results.md §1](trial-results.md)).

### 알아 둘 함정

- E2E는 다른 작업과 동시에 돌리면 화면이 뜨지 않아 몇 개가 실패할 때가 있다. 합친 코드에서 143개 중 5개가 실패했다가 다시 돌리니 모두 통과했다. 부하 때문으로 추정하며 확정하지 못했다. 포트 8790을 같이 쓰므로 두 작업 폴더에서 동시에 돌리지 않는다
- 로컬 빌드 중에 `ps`나 `pgrep -fl`로 인자를 출력하면 환경변수 값(키, 메일)이 그대로 보인다
- iPhone에 있던 앱과 시험판의 빌드 번호가 둘 다 11이다. 버전으로 구분하지 말고 설정 맨 아래 "지오펜스 확인(시험판)"이 있는지 본다
- Android 로컬 빌드는 이번에 PKIX 오류 없이 성공했다(Gradle 약 15분). §2 표의 "로컬 Gradle 릴리스 빌드는 실패한다"가 항상 맞지는 않는다
- 이 Mac의 남은 용량이 약 9GB다. 네이티브 빌드 전에 확인한다

## 4. 다음 할 일

**2026-12-24 기준 먼저 할 것**

1. #43 → #44 순서로 머지(버튼은 사람이 누른다)
2. 연습 방문 1회: 로그가 쌓이고 내보내지는지 확인
3. iPhone·Galaxy 각각 10회 실측 → 기록과 메모로 판정([trial-results.md §1](trial-results.md))
4. #39 → #42 검토와 머지, 서버 배포와 처리방침 공고 승인
5. 팀에 배포하려면 #43, #44를 머지한 `main`에서 시험판을 다시 빌드

**2026-12-18에 적은 목록** (그 뒤 끝났는지 확인하지 않음)

0. **TestFlight 1.0.0 (9)로 기기 확인**: 다른 지점 30분 뒤 재알림(#23), "샀어요"(#17, 앱 종료 상태 포함), 특정 장소 등록과 알림(#21), 중복 알림이 사라졌는지(#14), 설정 선택 칸 움직임(#18)
   - **#21 머지 뒤 할 일(각각 승인 필요)**: `supabase functions deploy place-search`·`nearby-places`, 운영 DB `public.cells` 비우기(새 카테고리 규칙 바로 적용), "편의점"·"철물점" 실데이터 확인. 배포했는지 확인하지 못했다
   - **Play 검토 결과 확인**(보통 7일 안). 승인되면 도플리에 알리고 14일 테스트 시작일을 적는다. 14일이 지나면 프로덕션 액세스 신청
   - **App Store 1.0.0 빌드 7 문제 정하기**(§3-4 함정): 그대로 둘지, 9로 바꿔 다시 제출할지. 다음 iOS 버전에서 설명의 재알림 문구도 바꾼다
   - 다음 Android 빌드에는 #28이 들어간다(버전 4에는 없음)
1. **iPhone에서 시험판 확인**: 아이콘이 라임 책갈피인지, 지도와 다이소 핀이 뜨는지(새 번들 ID로 네이버 인증 통과), 위치 권한 "항상"
2. **Android 확인**: 스플래시, 온보딩 2단계 "항상 허용" 안내, 4단계, 입력창·칩·탭 글자, 등록 화면 광고 위치, 지도 시트 광고 카드(테스트 광고), 지도 핀·거리·사진. 테스터 의견 모으기
   - 테스터 iPhone이 ad hoc 프로필에 없으면 `eas device:create`로 등록하고 iOS를 다시 빌드한다
3. **현장 실측**: 동네 다이소 2~3곳, 100m 10번 중 9번 목표. 비행기 모드 측정 포함([trial-results.md §1-1](trial-results.md#1-1-오프라인비행기-모드-알림))
4. **네이버 Client Secret 재발급**: 콘솔 확인 중 도구 출력에 드러났다. 앱은 Client ID만 쓴다
5. **법령 검색 다시 시도**: k-skill `korean-law-search` 프록시가 법제처를 못 불러와 실패했다(2026-12-14). 되면 [privacy-policy.md §3](privacy-policy.md#3-법률-검토-때-물어볼-것)의 질문에 조문 근거를 붙인다
6. 폰에 남은 옛 `com.sooplive.ping` 개발 앱은 지워도 된다(앱 안 데이터는 새 앱으로 넘어가지 않음)
7. **AdMob 결제 계정 본인 확인**(본인이 직접, §3-2)
8. **정할 것**: 맞춤형 광고를 쓸지(UMP 동의 화면, iOS 추적 허용). 만 14세 미만은 받기로 했다(2026-12-18, 법률 검토 질문은 남음)

## 5. 출시 전에 남은 것

- 다이소 로고 사용 허락(상표)
- Edge Function 호출 횟수 제한
- 약관·개인정보 처리방침 법률 검토, 위치기반서비스사업 신고 필요 여부
- AdMob: 개인 Gmail 계정(기존 애드센스 게시자 계정에 연결)에 앱 `Ping Android`·`Ping iOS`와 광고 단위(`register-banner`, `native-card`)를 만듦(2026-12-14). ID는 EAS `production` 환경에만 넣었다. 시험판·개발 빌드는 코드에서 항상 테스트 광고를 쓴다(`lib/adUnit.ts`). 계정 정보 확인은 끝남(광고 게재 켜짐). 남은 것: 애드센스 결제 계정 본인 확인(서류 제출), 출시 후 AdMob 앱에 스토어 연결(그 전까지 광고 게재 제한), 수익 지급을 위한 사업자 등록 여부
- 비슷한 이름의 App Store 알림 앱이 있어 스토어 설명으로 구분
