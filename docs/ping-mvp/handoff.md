# Ping — 작업 인수인계 (다른 머신에서 이어 하기)

> 갱신일 2026-12-14 · 브랜치 `sunpl13/docs-next-steps-ping` · 현재 단계: 시험판(preview) 빌드를 iPhone에 설치함, 현장 실측 대기

이 문서 하나만 읽으면 다른 머신에서 이어 할 수 있게 적었다. 계획은 [roadmap.md](roadmap.md), 실측 기록은 [trial-results.md](trial-results.md)에 있다.

## 1. 지금 상태 한눈에

| 영역 | 상태 |
|---|---|
| 앱 코드 (`app/`) | 시험판 단계 1~6 완료. 앱 테스트 72개, 서버 테스트 30개 통과(마지막 확인 2026-12-12) |
| 장소 서버 (`supabase/`) | 서울 리전 Supabase에 배포. `nearby-places`, `brand-request` Edge Function. 카카오 카테고리는 전체 경로로 저장 |
| 번들 ID | `app.pingnear.ping` (iOS·Android 같음). 회사 앱이 아니므로 `com.sooplive.*`는 쓰지 않는다 |
| EAS 계정 | `overall`은 회사 조직이 아니라 개인 Expo 계정의 사용자 이름이다. 그대로 쓰기로 함(2026-12-14) |
| 앱 이름·아이콘 | "Ping", B안 라임 책갈피. iOS는 `app/assets/expo.icon`, Android는 adaptive icon |
| iOS 시험판 빌드 | [3ebd661c](https://expo.dev/accounts/overall/projects/ping/builds/3ebd661c-a454-4ebf-8843-e7780d662447) `FINISHED`, 테스트 iPhone에 설치. 실행 확인 전 |
| Android 시험판 빌드 | [44a69abe](https://expo.dev/accounts/overall/projects/ping/builds/44a69abe-a935-41f8-88a5-e344e1a3e6d4) `FINISHED`(커밋 `cbff109`, 새 현위치 아이콘·처리방침 포함). Firebase App Distribution에 0.1.0 (1)로 올림, 테스터 초대 전 |
| Firebase | 프로젝트 `ping-250f4`(개인 Google 계정, Spark 무료). App Distribution만 씀, SDK·애널리틱스 없음. 이 Mac의 Firebase CLI는 다른 계정이라 콘솔에서 올림 |
| 네이버 콘솔 | Maps Application의 iOS Bundle ID·Android 패키지를 `app.pingnear.ping`으로 바꿈 |
| 카카오 | `Ping` 앱, REST 키는 Supabase 비밀값 `KAKAO_REST_KEY`에만 있다 |

## 2. 다른 머신 준비

1. `git clone https://github.com/sunpl13/ping && git checkout sunpl13/docs-next-steps-ping`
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
| 개발 빌드 | `--profile development` |
| iPhone에 설치 | `xcrun devicectl list devices` → `xcrun devicectl device install app --device <UDID> <앱 경로>` (폰 잠금 해제 필요) |
| 회사 네트워크에서 EAS CLI | 인증서 오류가 나면 `NODE_OPTIONS=--use-system-ca`를 앞에 붙인다 |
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

## 4. 다음 할 일

1. **iPhone에서 시험판 확인**: 아이콘이 라임 책갈피인지, 지도와 다이소 핀이 뜨는지(새 번들 ID로 네이버 인증 통과), 위치 권한 "항상"
2. **Android 시험판 설치**: 빌드 링크의 QR 또는 USB
3. **현장 실측**: 동네 다이소 2~3곳, 100m 10번 중 9번 목표. 비행기 모드 측정 포함([trial-results.md §1-1](trial-results.md#1-1-오프라인비행기-모드-알림))
4. **네이버 Client Secret 재발급**: 콘솔 확인 중 도구 출력에 드러났다. 앱은 Client ID만 쓴다
5. **법령 검색 다시 시도**: k-skill `korean-law-search` 프록시가 법제처를 못 불러와 실패했다(2026-12-14). 되면 [privacy-policy.md §3](privacy-policy.md#3-법률-검토-때-물어볼-것)의 질문에 조문 근거를 붙인다
6. 폰에 남은 옛 `com.sooplive.ping` 개발 앱은 지워도 된다(앱 안 데이터는 새 앱으로 넘어가지 않음)

## 5. 출시 전에 남은 것

- 다이소 로고 사용 허락(상표)
- Edge Function 호출 횟수 제한
- 약관·개인정보 처리방침 법률 검토, 위치기반서비스사업 신고 필요 여부
- 광고 수익을 받으려면 사업자 등록 후 AdMob 실제 광고 ID로 교체(지금은 테스트 광고)
- 비슷한 이름의 App Store 알림 앱이 있어 스토어 설명으로 구분
