# Ping 시험판 실측 기록

> 계획: `docs/superpowers/plans/2026-12-11-ping-trial-build.md` 단계 7 · 기준: [spec.md](spec.md) §2
> 상태(2026-12-14): 번들 ID를 `app.pingnear.ping`으로 바꾸고 아이콘을 넣은 시험판(preview) 빌드를 iPhone에 설치함. 현장 측정 대기 중.

## 0. 준비

| 항목 | 값 |
|---|---|
| 앱 버전 / 커밋 | |
| iOS 기기·OS | iPhone 15 Pro Max, iOS 27.2.1 (설치 대상) |
| Android 기기·OS (가장 느린 기기 포함) | |
| 서버 배포 여부(`nearby-places`) | 서울 리전에 배포. 다이소 검색 HTTP 200, 매장 9곳, 조회 실패 0건 |
| 측정 지점 | 동네 다이소 2~3곳 (지점명만 적고 주소·좌표는 적지 않는다) |

앱 설정의 "지오펜스 확인(시험판)" 화면에서 등록된 지역 수와 최근 알림을 볼 수 있다.

### 배포와 개발 빌드

| 항목 | 확인한 내용 |
|---|---|
| Supabase | [Ping 프로젝트](https://supabase.com/dashboard/project/obsmsprdrdycuseaaxth), 서울(`ap-northeast-2`). PostGIS와 `service_role` 권한 마이그레이션 2개 적용. `nearby-places`, `brand-request` 배포 및 앱 인증 헤더 확인 |
| 환경설정 | 카카오 REST 키는 Supabase의 `KAKAO_REST_KEY`에 저장. 네이버 지도 Client ID와 Supabase URL·anon 키는 `app/.env.local` 및 EAS `development`에 설정 |
| iOS 개발 빌드 | [EAS 빌드](https://expo.dev/accounts/overall/projects/ping/builds/745fa8d1-0bf1-4a6b-9ab9-7ef920b80136) `FINISHED`. 서명된 IPA의 프로비저닝 프로파일에 테스트 iPhone이 포함된 것을 확인. 테스트 iPhone에 `devicectl`로 설치함. 잠금 상태라 실행은 대기 중 |
| Android 개발 빌드 | [EAS 빌드](https://expo.dev/accounts/overall/projects/ping/builds/f61545c2-4be3-4ab2-85b3-55ff615b1a5b) `ERRORED`: 네이버 지도 SDK(`com.naver.maps:map-sdk`)를 찾지 못함. `expo-build-properties`에 네이버 Maven 저장소를 넣은 뒤(`8d1552a`) [재빌드](https://expo.dev/accounts/overall/projects/ping/builds/64853e6d-bea6-49d4-885d-adf89407d9ac) `FINISHED`. 기기 설치 전 |
| 시험판 빌드 (2026-12-14) | 번들 ID `app.pingnear.ping`, `EXPO_PUBLIC_TRIAL=1`, B안 아이콘. [iOS](https://expo.dev/accounts/overall/projects/ping/builds/3ebd661c-a454-4ebf-8843-e7780d662447) `FINISHED`, 테스트 iPhone에 설치. [Android](https://expo.dev/accounts/overall/projects/ping/builds/ab6bef51-6eda-44f9-9854-c5ecfac20ff4) `FINISHED`, 기기 설치 전. 네이버 Maps 앱의 iOS·Android 등록 ID도 새 ID로 바꿈 |
| 자동 검증 | 앱 테스트 72개, 서버 테스트 30개, 앱 타입 검사·린트, Edge Function 2개 Deno 타입 검사 통과. 격리된 PostGIS에서 장소 조회, 캐시 갱신, 브랜드 요청 누적 및 권한 검증 |

기기 연결이 잡히면 Ping을 설치하고 실행한 뒤 지도 표시와 주변 매장 조회부터 확인한다. 네이버 콘솔 확인 중 도구 출력에 드러난 Client Secret은 콘솔에서 재발급이 필요하다. 앱에는 Client ID를 사용한다.

## 1. 알림 비율 (목표: 100m에서 10번 중 9번 이상)

진입 시각은 직접 적고, 알림 시각은 앱 알림 탭에서 옮긴다.

| # | 기기 | 지점 | 반경 | 이동 수단 | 반경 진입 시각 | 알림 시각 | 걸린 시간 | 알림 옴 |
|---|---|---|---|---|---|---|---|---|
| 1 | | | 100m | 걷기 | | | | |
| 2 | | | 100m | 걷기 | | | | |
| … | | | | | | | | |

| 반경 | 기기 | 지나간 횟수 | 알림 온 횟수 | 비율 | 걸린 시간 중앙값 |
|---|---|---|---|---|---|
| 100m | iOS | | | | |
| 100m | Android | | | | |
| 300m | iOS | | | | |
| 300m | Android | | | | |

### 1-1. 오프라인(비행기 모드) 알림

이미 등록된 지오펜스는 OS가 감시하고, 알림 판단과 표시는 폰 안에서 끝나므로 인터넷이 없어도 알림이 와야 한다(`src/geofence/native.ts`). 인터넷이 필요한 건 주변 지점 목록을 새로 받을 때뿐이다. 오프라인에서는 저장된 목록으로 다시 등록한다.

**준비**: 측정 전에 인터넷이 되는 상태에서 앱을 열고, 측정할 지점이 지도에 핀으로 뜨는지 확인한다. 설정 → "지오펜스 확인(시험판)"에서 등록된 지역 수가 0보다 큰지 본다. 그다음 앱을 닫고 아래 모드로 바꾼다.

| 모드 | 설정 |
|---|---|
| A | 비행기 모드 켬, Wi-Fi 켬(연결 안 함) |
| B | 비행기 모드 켬, Wi-Fi 끔 (GPS만) |

[추정] B는 OS가 Wi-Fi·기지국으로 위치를 보정하지 못해 알림이 늦거나 빠질 수 있다. 이 표로 확인한다.

| # | 기기 | 모드 | 지점 | 반경 | 반경 진입 시각 | 알림 시각 | 걸린 시간 | 알림 옴 |
|---|---|---|---|---|---|---|---|---|
| 1 | | A | | 100m | | | | |
| 2 | | B | | 100m | | | | |
| … | | | | | | | | |

| 모드 | 기기 | 지나간 횟수 | 알림 온 횟수 | 비율 | 걸린 시간 중앙값 |
|---|---|---|---|---|---|
| A | iOS | | | | |
| B | iOS | | | | |
| A | Android | | | | |
| B | Android | | | | |

함께 볼 것: 인터넷을 다시 켠 뒤 지점 목록이 다시 불러와지는지(spec.md §5-12), 오프라인 동안의 알림이 알림 탭 내역에 남는지.

## 2. 배터리

같은 폰으로 앱이 있는 날과 없는 날을 하루씩. 시스템 배터리 사용량 화면 캡처를 함께 둔다.

| 기기 | 앱 없음(하루 소모 %) | 앱 있음(하루 소모 %) | 앱 항목 % | 저전력 모드 |
|---|---|---|---|---|
| | | | | |

## 3. spec.md §7 기기 확인

spec.md §7 표의 "결과" 칸에 직접 적는다. 여기에는 실패한 항목과 원인만 모은다.

| §7 번호 | 무엇이 안 됐나 | 원인 추정 | 고칠 곳 |
|---|---|---|---|

## 4. 시험판에서 확인하기로 한 것

| 항목 | 결과 |
|---|---|
| 네이버 지도 앱 열기 주소(`nmap://place?lat=&lng=&name=&appname=`)가 맞는 지점을 여는지 | |
| 안드로이드에서 목록 카드 뒤집기 뒷면이 비치지 않는지 | |
| RN 0.88에서 AdMob 네이티브 광고가 도는지 | |
| iOS 백그라운드에서 재조회 영역을 벗어났을 때 서버 호출·재등록이 끝나는지 | |
| 등록 직후 "이미 안에 있음" 진입 이벤트가 무시되는지(같은 자리에서 다시 등록해도 알림이 안 오는지) | |
| 앱을 강제 종료한 상태에서도 알림이 오는지 | |
| 카카오 검색 거르기 규칙: 다이소·올리브영·이마트·약국에서 엉뚱한 지점이 섞이는지 | |
| 지하철·버스로 지나갈 때 울린 알림(spec.md §9) | |
| 오프라인(비행기 모드)에서도 알림이 오는지 — §1-1 | |

## 5. 결론

신호가 나왔는지, 다음 결정(spec.md §2)을 적는다.
