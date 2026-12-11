# Ping 시험판 구현 계획

> 작성일 2026-12-11 · 상태: 초안 (검토 대기) · 범위: 로드맵 2~8번(시험판 + 실측)
> 근거 문서: [spec.md](../../ping-mvp/spec.md)(기능·문구 정본), [design.md](../../ping-mvp/design.md)(디자인 값), [설계 문서](../specs/2026-12-11-ping-design.md)(구조), [roadmap.md](../../ping-mvp/roadmap.md)
> 표기: **[제안]** 은 이 계획에서 처음 정하는 것(설계 문서 9절 "구현자에게 맡기는 것"), **[미확인]** 은 시험판에서 확인해야 하는 것.

## 0. 이 계획의 목표

실제 폰에 개발 빌드를 깔고 들고 다니며 spec.md §2의 신호를 잰다.

- 100m 반경에서 10번 중 9번 이상 알림이 온다.
- 반경 안에 들어간 뒤 알림까지 걸린 시간을 잰다.
- 하루 배터리 소모를 앱이 없을 때와 비교한다.

시험판에서 기능이 다 예쁘게 돌 필요는 없다. **알림이 제때 오는지**가 먼저고, 화면·움직임은 그다음이다. 그래서 단계 순서를 "지오펜스 실측을 최대한 빨리 할 수 있게" 짰다(단계 4의 지오펜스 뼈대를 단계 3과 병행할 수 있음).

## 1. 버전 (npm에서 2026-12-11 확인)

| 패키지 | 버전 | 비고 |
|---|---|---|
| `expo` | 58.1.2 (SDK 58, RN 0.88.2) | 나머지 Expo 모듈은 `npx expo install`로 SDK에 맞는 버전 |
| `@mj-studio/react-native-naver-map` | 2.11.1 | 개발 빌드 필요(Expo Go 불가) |
| `react-native-google-mobile-ads` | 17.5.0 | RN 0.88에서 네이티브 광고 동작 [미확인] |
| `react-native-reanimated` | 4.8.1 | `npx expo install`이 고르는 버전을 우선 |
| `@gorhom/bottom-sheet` | 5.2.14 | [제안] 하단 시트. 아래 4절 참고 |
| `zustand` | 5.1.0 | [제안] 화면 상태 |
| `expo-sqlite` | 58.0.18 | [제안] 로컬 저장 |
| `ngeohash` | 0.6.4 | [제안] 셀 ID 계산(앱·서버 공통) |

## 2. 구조 [제안]

레포 하나에 앱과 서버를 둔다.

```
app/                      # Expo 프로젝트 (expo-router)
  app/                    # 화면 라우트
    _layout.tsx           # 온보딩 여부로 분기, 폰트·테마 로드
    onboarding/[step].tsx # 1~4
    (tabs)/_layout.tsx    # 하단 탭 4개, animation: 'none'
    (tabs)/index.tsx      # 지도 홈
    (tabs)/list.tsx
    (tabs)/alerts.tsx
    (tabs)/settings.tsx
    register.tsx          # 모달
    arrival/[placeId].tsx # 도착 화면
  src/
    theme.ts              # design.md §3 값
    db/                   # expo-sqlite 스키마·마이그레이션·쿼리
    store/                # zustand (설정, 온보딩, 화면 상태)
    places/               # 서버 호출, 캐시, 거리 계산
    geofence/             # 지역 고르기, TaskManager 작업, 알림 거르기
    notify/               # expo-notifications 문구·묶기
    ui/                   # Checkbox, PressableScale, Toast, Sheet 등
  __tests__/
supabase/
  migrations/             # places, cells, brand_requests
  functions/nearby-places/
  functions/brand-request/
```

- **내비게이션:** expo-router. 알림을 누르면 `ping://arrival/<placeId>`로 연다.
- **상태:** 지속되는 데이터(브랜드·품목·알림 내역·그만 알린 지점·지점 캐시)는 SQLite, 화면 상태와 설정은 zustand(설정은 SQLite에 저장하고 앱 시작 때 읽음). 지오펜스 작업은 앱이 꺼진 상태에서도 돌기 때문에 **zustand가 아니라 SQLite만 읽는다.**
- **하단 시트:** spec.md §10은 `Gesture.Pan` + `withSpring`을 직접 쓰라고 적었다. `@gorhom/bottom-sheet` v5가 같은 Reanimated·Gesture Handler 위에서 스냅·속도 이어받기를 이미 해 주므로 먼저 써 보고, 느낌이 §6-1과 다르면 직접 구현으로 바꾼다 [제안].

## 3. 로컬 데이터 [제안]

```sql
brands(id, name, norm_name UNIQUE, created_at, all_done_at)
items(id, brand_id, name, photo_uri, checked_at, created_at)
recent_brands(name PRIMARY KEY, used_at)            -- 최대 15개
places_cache(id, brand_norm, name, category, lat, lng, phone, road_address, fetched_at)
muted_places(place_id PRIMARY KEY, muted_at)
alert_log(id, place_ids, brands, items_summary, fired_at)  -- 30일 지나면 지움
last_alert(brand_norm PRIMARY KEY, fired_at)       -- 재알림 간격 검사용
settings(key PRIMARY KEY, value)                    -- radius, cooldown, quiet_start, quiet_end, onboarded
```

- 사진은 `expo-file-system`의 문서 폴더로 복사해 경로만 저장한다(서버로 안 보냄, spec.md §8).
- 브랜드 정규화(`norm_name`): 공백 제거 + 소문자 + 전각→반각. 같은 정규화 이름을 다시 등록하면 품목을 합친다(spec.md §5-2).

## 4. 서버 [제안]

### 4.1 테이블

```sql
places(id uuid, brand_norm text, name text, category text, phone text, road_address text,
       geom geography(Point), source text check (source in ('kakao','public','user')),
       source_place_id text, fetched_at timestamptz,
       unique (source, source_place_id, brand_norm))
cells(cell text, brand_norm text, fetched_at timestamptz, primary key (cell, brand_norm))
brand_requests(brand_norm text primary key, raw_name text, count int, first_at, last_at)
```

- RLS를 켜고 앱(anon 키)은 Edge Function만 부른다. 테이블 직접 조회는 막는다.

### 4.2 `nearby-places` 함수

입력: `{ cell: "wydm9q", brands: ["다이소", "올리브영"] }` (정확한 좌표는 보내지 않음, 설계 문서 6절)

1. 셀과 이웃 8칸을 구한다(geohash 6자리 ≈ 1.2km × 0.6km).
2. 브랜드마다 `cells`를 보고 없거나 30일 지났으면 카카오 키워드 검색(셀 중심, 반경 2km)을 부르고 `places`에 upsert, `cells`에 시각을 적는다.
3. 셀 중심 기준 반경 2km 안의 지점을 브랜드별로 돌려준다.
4. 카카오 결과 거르기: 지점명을 정규화했을 때 브랜드 정규화 이름으로 시작하는 것만 남긴다(예: "다이소 강남역점"은 통과, "다이소 앞 주차장"류는 업종 코드로 한 번 더 거름). 규칙은 실데이터를 보고 다듬는다 [미확인].

- 카카오 키(`KAKAO_REST_KEY`)는 Supabase 비밀값에만 둔다. 앱 번들·레포에 넣지 않는다.
- 카카오 키워드 검색은 한 번에 15건, 페이지를 넘겨 최대 45건이라고 알고 있다 [미확인: 이번에 문서 재확인 안 함]. 도심에서 2km 안에 45건이 넘으면 반경을 줄여 나눠 부른다.
- 같은 셀·브랜드를 동시에 여러 명이 부를 때 카카오 중복 호출을 막는 잠금은 시험판에서 생략한다.

### 4.3 `brand-request` 함수

`brand_norm` 기준 upsert, `count += 1`. 같은 기기의 중복 요청은 앱에서 막는다(로컬에 보낸 이름 기록).

## 5. 지오펜스와 알림 [제안]

### 5.1 지역 고르기 (순수 함수, 단위 테스트 대상)

```
selectRegions(currentPos, places, mutedIds, doneBrands, radius) →
  가까운 순으로 최대 19개 지점(그만 알린 지점·다 산 브랜드 제외) + 재조회 영역 1개(현재 위치 중심 1km)
```

- 등록·삭제·체크 완료·그만 알리기·설정 변경·재조회 영역 이탈 때마다 `stopGeofencingAsync` 후 다시 등록한다.

### 5.2 백그라운드 작업 (`TaskManager.defineTask`, 앱 진입 파일 최상단에서 정의)

```
진입(enter) 이벤트
 ├ 재조회 영역 이탈(exit)이면 → 현재 위치 한 번 받기 → 서버 조회 → 지역 다시 등록
 └ 지점 진입이면 → shouldNotify 검사 → 통과한 브랜드를 묶어 로컬 알림 1개
```

`shouldNotify(now, settings, lastAlert, muted, brand)` 순수 함수:
1. 지금이 알림 시간대 안인가(자정을 넘는 시간대도 처리)
2. 같은 브랜드 마지막 알림 뒤 재알림 간격(1시간/하루)이 지났나
3. 그만 알린 지점이 아닌가, 남은 품목이 있나

- **여러 브랜드 묶기:** 진입한 지점 좌표에서 반경 안에 있는 다른 등록 브랜드 지점을 캐시에서 찾아 한 알림으로 묶는다(spec.md §6 묶음 문구). 서로 다른 지오펜스 이벤트가 몇 초 차이로 따로 들어오는 경우는 `last_alert`가 막아 주지만, 두 번째 브랜드가 묶이지 않고 따로 울릴 수 있다 → 실측에서 보고 필요하면 짧은 지연 후 묶는다.
- **앱을 보고 있을 때:** `setNotificationHandler`에서 시스템 알림을 끄고 앱 안 토스트를 띄운다.
- **권한:** iOS "항상 허용"(`NSLocationAlwaysAndWhenInUseUsageDescription`), Android `ACCESS_BACKGROUND_LOCATION` + 알림 권한(13 이상). 문구는 spec.md §6 초안.
- **위험 [미확인]:** 백그라운드 작업 안에서 서버 호출(재조회)이 iOS에서 시간 안에 끝나는지. 안 되면 마지막 캐시로 지역만 다시 등록하고, 다음에 앱을 열 때 서버를 부른다.

## 6. 단계

각 단계는 브랜치/PR 하나로 끝낸다. "확인" 칸은 자동 테스트와 기기 확인을 나눠 적는다. spec.md §7 번호를 같이 단다.

### 단계 1 — 기반 (로드맵 2)

| 작업 | 내용 |
|---|---|
| 1-1 | `npx create-expo-app@latest app` (SDK 58, TypeScript), expo-router, ESLint·Prettier, Jest(`jest-expo`) |
| 1-2 | `app.config.ts`: 번들 ID, `ping` 스킴, 위치·알림 권한 문구, 네이버 지도 플러그인(클라이언트 ID는 `.env` → EAS 비밀값, 레포에 넣지 않음) |
| 1-3 | `eas build --profile development` iOS·Android |
| 1-4 | 하단 탭 4개(빈 화면) + 지도 탭에 네이버 지도 + 현위치 버튼, `theme.ts`, 폰트(Noto Sans KR·Space Grotesk) |

확인: 실제 폰 두 대(iOS·Android)에서 지도와 탭이 보인다. 탭 전환이 움직이지 않는다.
필요한 사람: 네이버 클라우드 지도 클라이언트 ID, Apple·Google 개발자 계정.

### 단계 2 — 장소 서버 (로드맵 3)

| 작업 | 내용 |
|---|---|
| 2-1 | Supabase 프로젝트, PostGIS 확장, 4.1 마이그레이션 |
| 2-2 | `nearby-places` 함수 + 카카오 호출 + 거르기 규칙 |
| 2-3 | `brand-request` 함수 |
| 2-4 | 앱 `places/` 모듈: 셀 계산, 호출, `places_cache` 저장, 실패 시 마지막 캐시 사용 |

확인(자동): 함수 단위 테스트(Deno) — 거르기 규칙, 셀 이웃 계산, 30일 캐시 판정. 카카오는 녹화한 응답으로 대체.
확인(수동): `curl`로 동네 셀 + "다이소"를 부르면 지점 목록이 오고, 두 번째 호출은 카카오를 부르지 않는다(로그).
필요한 사람: 카카오 REST 키, Supabase 계정. **사람 리뷰:** 카카오 데이터 저장 구조(약관).

### 단계 3 — 지오펜스 뼈대 + 알림 (로드맵 5, 실측을 앞당기려고 먼저)

| 작업 | 내용 |
|---|---|
| 3-1 | SQLite 스키마(3절), 설정 기본값(100m, 하루, 08:00~22:00) |
| 3-2 | `selectRegions`, `shouldNotify`, 알림 묶기·문구 함수 + 단위 테스트 |
| 3-3 | TaskManager 작업, 지역 재등록, 재조회 영역 |
| 3-4 | 임시 디버그 화면: 브랜드 텍스트 입력 → 등록된 지역 목록·마지막 이벤트 로그 보기 |
| 3-5 | 알림 눌러 `arrival/[placeId]` 열기(빈 화면이어도 됨), 알림 내역 저장 |

확인(자동): 시간대 경계(21:59/22:00, 자정 넘는 시간대), 재알림 간격, 19개 자르기, 그만 알린 지점 제외.
확인(기기): §7-5, 7-10, 7-12, 7-17. **이 단계가 끝나면 단계 8 실측의 1차 측정을 바로 시작한다.**

### 단계 4 — 온보딩·등록·목록·체크 (로드맵 4)

| 작업 | 내용 |
|---|---|
| 4-1 | 온보딩 1~4(약관 동의, 위치·알림 허용, 시간대, 준비 완료). 거부 시 홈 상단 띠 |
| 4-2 | 등록 화면: 추천 칩 4개, 최근 15개, 글자 맞는 브랜드 최대 3개, 품목 줄 추가·삭제, 사진(1장), 같은 브랜드 합치기, 완료 토스트 |
| 4-3 | 지도 홈: 브랜드 핀("다이소 2"), 하단 시트 30% / 상세(주소·전화 복사, 네이버 지도에서 보기), 빈 상태, 불러오기 실패 |
| 4-4 | 도착 화면: 체크, 모두 샀어요, 이 지점은 그만 알리기 |
| 4-5 | 목록 탭(가까운 순, 편집·여러 개 삭제), 알림 탭, 설정 탭(그만 알린 지점 되돌리기, 문의, 데이터 모두 지우기) |
| 4-6 | 오프라인 띠(`@react-native-community/netinfo`), 등록 못 찾음 → 브랜드 요청 |

확인(기기): §7-1~4, 6~9, 11, 13~16, 18. 시안(`design/screens/*.dc.html`)과 나란히 놓고 비교.
[미확인] 네이버 지도 앱 열기 주소(`nmap://`) 형식 — 4-3에서 확인하고 spec.md §10에 적는다.

### 단계 5 — 움직임과 진동 (로드맵 6)

spec.md §6-1 표를 한 줄씩 구현한다. 공통 부품 먼저: `PressableScale`(0.97배, 0.12초), `Checkbox`(0.88배 → 라임, 체크 그리기, 줄 긋기), `Toast`(entering/exiting), 진동 헬퍼(`expo-haptics`, 동작 하나에 한 번). 그다음 시트 스냅, 핀 선택, 목록 카드 뒤집기, 줄 삭제 레이아웃 애니메이션, 등록 화면 칩·줄.

확인: `useReducedMotion` 켜고 끈 상태 둘 다. **릴리스 빌드**, 가장 느린 안드로이드 기기에서 끊김 없음. 안드로이드 카드 뒤집기 뒷면 비침 [미확인].

### 단계 6 — 광고 자리 (로드맵 7)

| 작업 | 내용 |
|---|---|
| 6-1 | AdMob 테스트 광고 ID로 등록 화면 배너 |
| 6-2 | 도착 화면 네이티브 광고 카드. RN 0.88에서 안 돌면 배너로 대신하고 기록 |
| 6-3 | 광고 요청에 위치를 넘기지 않는지 확인. iOS ATT 문구 자리 |

**사람 리뷰:** 광고 SDK에 위치·식별자를 어떻게 넘기는지.

### 단계 7 — 실측 (로드맵 8)

| 항목 | 방법 |
|---|---|
| 알림 비율 | 동네 다이소 2~3곳 × 100m/300m × 각 10번 이상 지나가기. 진입 시각(직접 기록)과 알림 시각(알림 내역) 비교 |
| 걸린 시간 | 위와 같은 기록에서 계산. 걷기·자전거·버스 따로 |
| 배터리 | 같은 폰으로 앱 있는 날/없는 날 하루씩, 시스템 배터리 사용량 화면 캡처 |
| iOS/Android | 둘 다. 저전력 모드 켠 날 한 번 |

결과는 spec.md §7 표와 `docs/ping-mvp/trial-results.md`(새로 만듦)에 적고, 로드맵의 "실측 결과에 따라 출시 계획을 다시 세운다"로 넘어간다.

## 7. 테스트 원칙

- 순수 함수(정규화, 셀, 지역 고르기, 알림 거르기, 문구, 거리 표기 `1.3km`)는 Jest 단위 테스트를 먼저 쓴다.
- 서버 함수는 Deno 테스트 + 녹화한 카카오 응답.
- 지오펜스·알림·지도·움직임은 자동 테스트로 믿지 않는다. 실제 기기에서 spec.md §7 표로 확인하고 결과를 적는다.

## 8. 시작 전에 필요한 것 (사람이 준비)

| 항목 | 쓰는 단계 |
|---|---|
| 네이버 클라우드 지도 클라이언트 ID | 1 |
| Apple 개발자 계정, Google Play 콘솔(내부 테스트) | 1 |
| 테스트용 iOS·Android 실기기(가장 느린 안드로이드 포함) | 1, 5, 7 |
| 카카오 디벨로퍼스 앱 + REST 키 | 2 |
| Supabase 프로젝트 | 2 |
| AdMob 계정(시험판은 테스트 ID로 충분) | 6 |

키는 모두 `.env`(gitignore)와 EAS·Supabase 비밀값에 두고 레포에 커밋하지 않는다.

## 9. 사람 리뷰가 필요한 것

- 카카오 데이터 저장 구조(약관) — 단계 2
- 위치 정보 처리: 서버에 셀 ID만 가는지, 로그에 좌표가 남지 않는지 — 단계 2·3
- 광고 SDK에 위치를 넘기지 않는지 — 단계 6

## 10. 확인하지 않은 것

- 카카오 키워드 검색 페이지·건수 한도, 무료 호출 한도
- iOS 백그라운드 작업 안 서버 호출이 시간 안에 끝나는지
- `@gorhom/bottom-sheet` 5.2.14가 Reanimated 4·RN 0.88에서 문제없는지
- `nmap://` 형식, 안드로이드 카드 뒤집기 뒷면, RN 0.88 네이티브 광고

## 11. 구현하면서 바뀐 것 (2026-12-11)

계획과 다르게 간 곳과 이유. 서브에이전트 검증에서 나온 지적을 반영한 것도 여기 적는다.

| 계획 | 실제 | 이유 |
|---|---|---|
| 라우트 `app/app/` | `app/src/app/` | Expo SDK 58 기본 템플릿 구조 |
| 셀 + 이웃 8칸 조회 | 셀 중심에서 반경 2km 한 번 | 2km가 셀(1.2×0.6km)과 주변을 덮음. 호출 수를 줄임 |
| 카카오 3페이지(45건) | 45건에서 잘리면 1km로 한 번 더, 그래도 잘리면 하루 뒤 다시 | 도심 약국·편의점 누락 방지(검증 지적) |
| 이름 앞부분만 보고 거르기 | 분류 마지막 단계 우선, 같은 이름으로 시작하는 다른 브랜드(이마트24 등)는 제외 | 오탐(검증 지적) |
| 함수 한도 없음 | 한국 범위 밖 셀 거부, 요청당 새로 받는 브랜드 8개·동시 4개, 31일 넘은 지점 제외 | 남용·폐점 매장(검증 지적). 요청 횟수 제한은 아직 없음 |
| 지점 0개면 감시 중지 | 살 브랜드가 있으면 재조회 영역은 항상 등록 | 새 동네에서 다시 받지 못하는 문제(검증 지적) |
| 진입 이벤트는 항상 처리 | 등록 직후 3분 동안 이미 반경 안이던 지점의 진입은 무시 | iOS·Android 모두 등록 시 "이미 안"을 진입으로 보냄(검증 지적) |
| 알림 기록 후 표시 | 알림을 실제로 띄운 뒤 기록 | 권한이 없을 때 하루가 막히는 문제(검증 지적) |
| `_layout.tsx`에서 작업 정의 | `app/index.ts` 진입점에서 먼저 정의 | 백그라운드로 깨어날 때 라우트가 안 불릴 수 있음(검증 지적) |
| 백그라운드 권한이 없으면 아무것도 안 함 | 지도용 지점만 받고 감시는 안 함 | 홈 지도는 "항상 허용" 없이도 보여야 함 |
| 알림 내역에 품목만 | 알림 제목·요약도 저장 | 알림 탭 시안 문구 그대로 보여 주려고 |
| 광고 | 맞춤 광고 요청 안 함(ATT 창 없음), 위치 미전달 | ATT 문구가 확정되지 않음 |
