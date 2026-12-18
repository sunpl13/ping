// POST { query: "철물점", cell?: "wydm9q" } → { places }
// 정확한 좌표는 받지 않는다. 요청 본문(검색어·셀)도 로그에 남기지 않고, 결과는 저장하지 않는다.
import { corsHeaders, json } from '../_shared/http.ts';
import { BadRequest } from '../_shared/nearby.ts';
import { handlePlaceSearch } from '../_shared/placeSearch.ts';

const kakaoKey = Deno.env.get('KAKAO_REST_KEY') ?? '';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  if (!kakaoKey) {
    console.error('place-search: KAKAO_REST_KEY not set');
    return json({ error: 'not_configured' }, 500);
  }
  try {
    const body = await req.json().catch(() => null);
    return json(await handlePlaceSearch(body, { fetch: (url, init) => fetch(url, init), kakaoKey }));
  } catch (e) {
    if (e instanceof BadRequest) return json({ error: 'bad_request', field: e.message }, 400);
    console.error('place-search failed', e instanceof Error ? e.message : 'unknown');
    return json({ error: 'internal' }, 500);
  }
});
