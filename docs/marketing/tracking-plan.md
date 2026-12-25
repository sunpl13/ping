# Ping 측정 계획 (앱 사용 단계 익명 집계)

> 작성 2026-12-20 · 마케팅 계획 `docs/marketing/README.md` 4-1의 3번 · 코드: `app/src/metrics/`, `supabase/functions/metrics/`

## 1. 왜 세나

| 알고 싶은 것 | 그 숫자로 정할 것 |
|---|---|
| 설치한 사람 중 몇 %가 위치 "항상 허용"까지 가나 | 온보딩 권한 안내 문구·화면을 고칠지 |
| 첫 브랜드를 등록하나 | 등록 화면을 더 쉽게 할지, 예시를 바꿀지 |
| 알림을 실제로 받나 | 매장 데이터·지오펜스가 제대로 도는지 |
| 알림을 받고 매장에서 품목을 체크하나 | 핵심 가치가 전달되는지. **매장 제휴(4-1의 9번) 제안의 근거** |

## 2. 방식 (2026-12-20 결정)

- 이미 쓰는 Supabase(서울)에 **날짜·단계 이름·횟수·iOS/Android·앱 버전**만 보낸다.
- 기기 ID, 광고 ID, 위치(구역 번호 포함), 브랜드·품목 이름은 **보내지 않는다**. 서버는 날짜별 합계만 저장한다.
- 퍼널 단계는 **기기당 처음 한 번만** 보낸다. 그래서 사용자 ID 없이도 "단계에 도달한 기기 수"를 셀 수 있다.
- 휴대폰 안 표(`metric_queue`)에 먼저 쌓고, 앱이 켜질 때 모아서 보낸다. 오프라인이면 다음에 보낸다. 30일 넘은 기록은 버린다.
- **출시 빌드에서만** 보낸다. 개발 빌드·시험판(`EXPO_PUBLIC_TRIAL=1`)·웹은 보내지 않는다. TestFlight는 출시(production) 빌드라 보낸다.
- 할 수 없는 것: 재방문율, 사용자별 흐름, 단계 사이 걸린 시간. 필요해지면 다시 정한다.

## 3. 단계

| 이름 | 종류 | 언제 | 코드 |
|---|---|---|---|
| `first_open` | 기기당 1번 | 앱을 처음 열 때 | `app/src/app/_layout.tsx` |
| `location_always` | 기기당 1번 | 위치 "항상 허용"을 처음 확인했을 때(온보딩, 또는 나중에 설정에서 바꾸고 앱으로 돌아왔을 때) | `onboarding/[step].tsx`, `hooks/useLocationTracking.ts` |
| `first_brand` | 기기당 1번 | 브랜드나 특정 장소를 처음 등록할 때 | `app/src/app/register.tsx` |
| `first_alert` / `alert` | 1번 / 매번 | 매장 근처 알림이 갈 때 | `db/repo.ts` `recordAlert` |
| `first_visit` / `visit` | 1번 / 매번 | **매장 방문**: 도착 화면에서 처음 품목을 체크할 때(방문 한 번에 1번), 또는 알림의 "샀어요"로 실제로 품목이 체크될 때 | `arrival/[placeId].tsx`, `db/repo.ts` `checkBoughtItems` |

- 앱은 실제로 매장에 들어갔는지 알 수 없다. **"알림 뒤 품목 체크"를 매장 방문으로 본다.** 알림 내역에서 도착 화면을 다시 열어 체크해도 방문으로 센다.
- "내 데이터 모두 지우기"를 해도 기기당 1번 기록은 지우지 않는다(같은 기기를 다시 세지 않도록).
- 앱을 지우고 다시 깔면 새 기기로 센다. 그래서 `first_open`은 "설치 수"보다 조금 많을 수 있다.

## 4. 숫자 보는 법

Supabase 대시보드 SQL Editor에서:

```sql
-- 퍼널: 단계별 도달 기기 수
select * from metric_funnel;

-- 주별 알림·방문
select date_trunc('week', day) as week, event, sum(count)
from metric_counts where event in ('alert', 'visit')
group by 1, 2 order by 1, 2;
```

- 비율은 **같은 기간에 설치한 기기끼리** 나눠야 한다. 이번 주에 설치한 기기는 아직 알림을 받을 시간이 없었으니, 최근 1~2주 설치분은 "진행 중"으로 보고 비율에서 뺀다.
- "알림 → 방문" 비율은 `visit ÷ alert`로 본다. 한 알림에 여러 번 체크해도 방문은 1번이다.

## 5. 남은 일

- [ ] 서버 배포: `supabase db push --remote`, `supabase functions deploy metrics` (사람이 승인한 뒤)
- [ ] 개인정보 처리방침 공고·시행일 정하기, 웹 버전(`gh-pages`) 갱신 — `docs/ping-mvp/privacy-policy.md` 4절
- [ ] 스토어 개인정보 항목 갱신 — `store/listing.md` "데이터 보안"
- [ ] 누구나 함수를 부를 수 있어 숫자를 부풀릴 수 있다. 다른 함수와 같은 위험이고 요청 횟수 제한은 아직 없다(`supabase/README.md` 남은 위험)
