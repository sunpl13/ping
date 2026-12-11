# Ping 장소 서버 (Supabase)

계획 4절. Edge Function 2개와 마이그레이션.

| 함수 | 입력 | 출력 |
|---|---|---|
| `nearby-places` | `{ cell: "<geohash 6자리>", brands: ["다이소"] }` | `{ cell, places: [...], failed: [...] }` |
| `brand-request` | `{ name: "노브랜드" }` | 204 |

- 앱은 정확한 좌표를 보내지 않고 셀 ID만 보낸다. 함수는 요청 본문을 로그에 남기지 않는다.
- 셀 중심에서 반경 2km를 카카오에 묻고, 같은 셀·브랜드는 30일 동안 다시 묻지 않는다.
- 테이블은 RLS로 막혀 있고 함수만 service role로 읽고 쓴다.

## 배포

```bash
supabase link --project-ref <프로젝트>
supabase db push
supabase secrets set KAKAO_REST_KEY=<카카오 REST 키>   # 레포에 적지 않는다
supabase functions deploy nearby-places
supabase functions deploy brand-request
```

`verify_jwt = true`라서 앱은 `Authorization: Bearer <anon 키>`를 붙여 부른다. 새 publishable 키(JWT 아님)를 쓰면 `verify_jwt`를 끄고 함수 안에서 `apikey`를 검사해야 한다 [미확인].

## 테스트

```bash
npm run test:server   # 레포 루트에서. Node 24 필요
```

카카오는 `tests/fixtures/`의 가상 응답으로 대신한다. Deno 타입 검사(`deno check`)와 실제 배포는 아직 하지 않았다.
