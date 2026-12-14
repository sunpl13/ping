// POST { cell: "wydm9q", brands: ["다이소"] } → { cell, places, failed }
// 정확한 좌표는 받지 않는다. 요청 본문(셀)도 로그에 남기지 않는다.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { corsHeaders, json } from '../_shared/http.ts';
import { BadRequest, handleNearby } from '../_shared/nearby.ts';
import { supabaseStore } from '../_shared/supabaseStore.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const kakaoKey = Deno.env.get('KAKAO_REST_KEY') ?? '';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  if (!kakaoKey) {
    console.error('nearby-places: KAKAO_REST_KEY not set');
    return json({ error: 'not_configured' }, 500);
  }
  try {
    const body = await req.json().catch(() => null);
    const result = await handleNearby(body, {
      store: supabaseStore(db),
      fetch: (url, init) => fetch(url, init),
      kakaoKey,
      now: () => new Date(),
    });
    return json(result);
  } catch (e) {
    if (e instanceof BadRequest) return json({ error: 'bad_request', field: e.message }, 400);
    console.error('nearby-places failed', e instanceof Error ? e.message : 'unknown');
    return json({ error: 'internal' }, 500);
  }
});
