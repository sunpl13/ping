// POST { platform, appVersion, counts: [{ day, event, count }] } → 204. 날짜·단계별 횟수만 더한다.
// 요청 본문과 IP를 로그에 남기지 않는다.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { corsHeaders, json } from '../_shared/http.ts';
import { parseMetrics } from '../_shared/metrics.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const rows = parseMetrics(await req.json().catch(() => null), today);
  if (!rows) return json({ error: 'bad_request' }, 400);
  const { error } = await db.rpc('record_metrics', {
    p_rows: rows.map((r) => ({
      day: r.day,
      event: r.event,
      platform: r.platform,
      app_version: r.appVersion,
      count: r.count,
    })),
  });
  if (error) {
    console.error('metrics failed', error.message);
    return json({ error: 'internal' }, 500);
  }
  return new Response(null, { status: 204, headers: corsHeaders });
});
