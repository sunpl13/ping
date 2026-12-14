// POST { name: "노브랜드" } → 204. 같은 이름은 count만 올린다.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { parseBrandRequest } from '../_shared/brandRequest.ts';
import { corsHeaders, json } from '../_shared/http.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const parsed = parseBrandRequest(await req.json().catch(() => null));
  if (!parsed) return json({ error: 'bad_request' }, 400);
  const { error } = await db.rpc('record_brand_request', { p_brand_norm: parsed.norm, p_raw_name: parsed.raw });
  if (error) {
    console.error('brand-request failed', error.message);
    return json({ error: 'internal' }, 500);
  }
  return new Response(null, { status: 204, headers: corsHeaders });
});
