# 앱 E2E 테스트 (Playwright)

Ping 앱을 **Expo 웹 빌드**로 띄워 Chromium(Pixel 7 화면 크기)에서 사용자 흐름을 따라가는 테스트다.
테스트 이름과 화면 찾기는 모두 한국어(화면에 보이는 글자·접근성 이름)로 쓴다.

## 실행

```bash
cd app
npm ci
npx playwright install chromium   # 처음 한 번
npm run e2e:build                 # 웹 빌드 → dist-e2e/ (앱 코드를 바꿨으면 다시)
npm run e2e                       # 전체 실행
npm run e2e -- e2e/specs/map.spec.ts   # 한 파일만
npm run e2e -- -g "그만 알리기"        # 이름으로 골라서
npm run e2e:ui                    # 화면을 보며 실행
```

`npm run e2e` 는 `dist-e2e/` 를 `http://localhost:8790` 에 띄운다(`e2e/support/server.mjs`).
**빌드는 자동으로 하지 않는다.** 앱 코드를 바꾼 뒤에는 `npm run e2e:build` 를 다시 돌려야 바뀐 코드가 테스트된다.

## 구조

| 경로 | 역할 |
| --- | --- |
| `../playwright.config.ts` | 실행 설정(한국어·서울 시간대·동작 줄이기·휴대폰 화면) |
| `../metro.config.js` | `PING_E2E=1` 일 때만 웹에서 네이티브 모듈을 가짜로 바꾼다. 평소 iOS·Android 빌드에는 영향 없음 |
| `web-mocks/` | 가짜 네이티브 모듈과 테스트 연결(`window.__ping`) |
| `support/fixtures.ts` | 가짜 서버, 앱 열기·데이터 넣기, 자주 쓰는 동작 |
| `support/server.mjs` | 웹 빌드 정적 서버(SQLite 웹에 필요한 COOP·COEP 헤더) |
| `specs/*.spec.ts` | 화면별 테스트 |

### 무엇이 진짜이고 무엇이 가짜인가

- **진짜**: 앱의 화면·라우팅(expo-router), 저장소(expo-sqlite 웹, 브라우저 OPFS), 지오펜스 판단 로직(engine/gate), 알림 문구, 토스트, 설정 저장.
- **가짜(`web-mocks/`)**
  - 네이버 지도: 지도 대신 판을 그리고, 핀은 `지도 핀 <캡션>` 버튼, 지도 빈 곳 누르기는 `지도 빈 곳` 버튼.
  - 위치(expo-location)·지오펜스: 권한 답과 내 위치를 테스트가 정한다. 진입·이탈 이벤트는 `app.enter(regionId)`.
  - 알림(expo-notifications): 띄운 알림은 `app.notifications()` 로 보고, 알림 누르기는 `window.__ping.tapNotification()`.
  - 광고·사진 고르기·파일·클립보드·진동·하단 시트.
  - `Alert.alert`: react-native-web 에서는 아무것도 하지 않아서 `role=alertdialog` 대화상자로 그린다.
  - react-native-web 의 `View`: `accessibilityState`·`accessibilityValue` 를 `aria-*` 로 옮긴다(체크·선택 상태 확인용).
- **서버(Supabase Edge Function)**: `FakeServer` 가 `nearby-places`·`place-search`·`brand-request` 에 답한다.
  실패(`nearbyDown`·`searchDown`·`requestDown`)도 흉내 낸다.
- **시각**: 2026-12-19(토) 낮 12시(한국 시간)로 고정(`NOW`). 타이머는 실제로 흐른다.
- 지점·주소·전화번호는 모두 가상 데이터다(`PLACES`, `SEARCH_RESULTS`).

### 다루지 못하는 것(기기에서 직접 확인)

- 실제 네이버 지도 렌더링·제스처, 하단 시트 끌기
- OS 지오펜스가 실제로 진입 이벤트를 보내는지, 백그라운드·앱 종료 상태 동작
- 잠금 화면 알림 모양, 안드로이드 알림 버튼 백그라운드 작업, iOS 액션 시트
- 실제 광고, 카메라·사진 보관함, 시스템 설정 화면 열기
- iOS 시스템 탭 바(NativeTabs) — 웹은 안드로이드와 같은 JS 탭 바를 쓴다

## 테스트 작성 요령

```ts
import { expect, FAR, PLACES, test } from '../support/fixtures';

test('예시', async ({ app, server }) => {
  server.nearbyDown = false;                     // 서버 응답 정하기
  await app.open({
    position: FAR,                               // 내 위치(기본 HOME = 서울시청)
    location: 'always',                          // always | whileInUse | denied | none
    brands: [{ name: '다이소', items: ['건전지'] }],
    settings: { radiusM: 200 },
  });
  await app.goTab('목록');                       // 탭 이동(전환이 끝날 때까지 기다림)
  await app.checkbox('건전지').click();
  await expect(app.text('1개 중 1개 샀어요')).toBeVisible();
  expect((await app.brands())[0].done).toBe(true);
});
```

- 버튼·체크박스·글자는 `app.button()`·`app.checkbox()`·`app.text()` 로 찾는다. 지금 화면에서 보이는 것만 고른다
  (하단 탭은 지난 화면을 그려 둔 채 숨기기 때문).
- 저장소를 직접 보거나 바꿀 때는 `app.repo((r, arg) => ..., arg)`. 함수는 브라우저에서 돌므로 바깥 변수는 `arg` 로 넘긴다.
- 등록 직후 반경 안이면 OS 진입 이벤트를 무시하고 근처 토스트로 대신 알린다. 지오펜스 알림을 시험할 때는 `position: FAR` 로 연다.

## 케이스 목록

| 파일 | 다루는 것 |
| --- | --- |
| `onboarding.spec.ts` | 약관 동의(전체·개별·보기), 위치 권한(항상·앱 사용 중·거부·건너뛰기 없음), 알림 시간대 기본값·끌기, 시작하기, 다시 열기, 잘못된 단계 주소 |
| `register.spec.ts` | 저장 버튼 조건, 안내 문구, 추천 칩·자동 추천·최근 브랜드, 품목 줄 추가·삭제, 저장·합치기, 뒤로, 근처 토스트, 사진(고르기·찍기·취소·거부), 특정 장소 검색·선택·다시 고르기·결과 없음·실패·지우기·모드 전환 |
| `map.spec.ts` | 빈 상태, 핀·서버 요청 내용, 살 것 개수, 복합 매장 핀, 시트(접힘·펼침·복사·네이버 지도·광고), 시트에서 다 샀어요·그만 알리기, 지오펜스 등록, 위치 권한 띠, 오프라인 띠, 불러오기 실패·다시 시도, 캐시 유지, 위치 없음 |
| `list.spec.ts` | 빈 상태, 정렬·거리·근처 매장 없음, 체크·합계, 다 샀어요 배지·감시 해제, 추가 요청(성공·실패), km 표시, 품목 편집 이동, 편집 모드(선택·전체 선택·삭제) |
| `brand-edit.spec.ts` | 품목 추가(버튼·엔터·공백), 체크, 다 산 브랜드에 추가, 삭제, 마지막 품목 삭제 확인(취소·지우기), 사진(붙이기·거부·취소), 뒤로, 없는 브랜드 |
| `alerts.spec.ts` | 알림 내역(빈 상태·순서·시각 표기·30일), 지오펜스 진입 알림·토스트·묶음 알림, 재알림 간격·오늘은 끄기·시간대·그만 알리기·다 산 브랜드·알림 권한 없음·처음 진입 무시·이탈·재조회, 알림 누르기·"샀어요" |
| `arrival.spec.ts` | 지점 정보·거리, 하나씩 다 사면 돌아가기, 체크 풀기, 모두 샀어요, 반경 안 다른 브랜드, 그만 알리기, 살 것 없음, 알 수 없는 지점 |
| `settings.spec.ts` | 오늘은 끄기, 알림 반경(누르기·끌기·지오펜스 반경·유지·특정 장소 반영), 재알림 간격, 알림 시간대(열기·24:00·끌기), 그만 알린 지점, 약관·요청·문의·지오펜스 확인 화면, 내 데이터 모두 지우기(취소·지우기) |
| `brand-request.spec.ts` | 빈 이름, 보내기, 실패와 재시도, 같은 이름 한 번만, 40자 제한, 뒤로 |
| `navigation.spec.ts` | 하단 탭 이동, 온보딩 전 리다이렉트, 약관 주소, 바로 들어온 화면의 뒤로, 토스트 "보러가기" |
