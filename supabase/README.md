# Ping 장소 서버 (Supabase)

계획 4절. Edge Function 2개와 마이그레이션.

| 함수 | 입력 | 출력 |
|---|---|---|
| `nearby-places` | `{ cell: "<geohash 6자리>", brands: ["다이소"] }` | `{ cell, places: [...], failed: [...] }` |
| `place-search` | `{ query: "철물점", cell?: "<geohash 6자리>" }` | `{ places: [...] }` (저장 안 함) |
| `brand-request` | `{ name: "노브랜드" }` | 204 |
| `metrics` | `{ platform: "ios", appVersion: "1.0.1", counts: [{ day: "2026-12-20", event: "alert", count: 2 }] }` | 204. 날짜·단계별 합계만 저장([측정 계획](../docs/marketing/tracking-plan.md)) |

- 앱은 정확한 좌표를 보내지 않고 셀 ID만 보낸다. 함수는 요청 본문을 로그에 남기지 않는다.
- 셀 중심에서 반경 2km를 카카오에 묻고, 같은 셀·브랜드는 30일 동안 다시 묻지 않는다.
- 테이블은 RLS로 막혀 있고 함수만 service role로 읽고 쓴다.
- 한국 범위 밖 셀은 거부한다. 한 요청에서 카카오로 새로 받는 브랜드는 8개, 동시 4개까지.
- 45건에서 잘리면 1km로 한 번 더 묻고, 그래도 잘리면 하루 뒤 다시 받는다. 31일 넘게 다시 확인되지 않은 지점은 내보내지 않는다.
- **남은 위험:** anon 키는 앱에 들어 있으므로 누구나 함수를 부를 수 있다. 출시 전에 요청 횟수 제한(예: IP·기기 단위)을 붙여야 한다 [미구현].

## 배포 (Supabase CLI 3)

```bash
supabase link --project-ref <프로젝트>
supabase db push --remote
supabase secrets set KAKAO_REST_KEY=<카카오 REST 키>   # 레포에 적지 않는다
supabase functions deploy nearby-places
supabase functions deploy brand-request
supabase functions deploy place-search
supabase functions deploy metrics
```

`verify_jwt = true`라서 앱은 `Authorization: Bearer <anon 키>`를 붙여 부른다. 새 publishable 키(JWT 아님)를 쓰면 `verify_jwt`를 끄고 함수 안에서 `apikey`를 검사해야 한다 [미확인].

## 테스트

```bash
npm run test:server   # 레포 루트에서. Node 24 필요
```

카카오는 `tests/fixtures/`의 가상 응답으로 대신한다. Edge Function 타입은 레포 루트에서 아래 명령으로 확인한다.

```bash
deno check --no-lock --node-modules-dir=none supabase/functions/nearby-places/index.ts supabase/functions/brand-request/index.ts supabase/functions/place-search/index.ts
```
