-- 앱 사용 단계 익명 집계(docs/marketing/tracking-plan.md).
-- 기기·사용자를 알아볼 값은 저장하지 않는다. 날짜·단계·플랫폼·앱 버전별 횟수만 있다.
create table public.metric_counts (
  day date not null,
  event text not null check (event in (
    'first_open', 'location_always', 'first_brand', 'first_alert', 'first_visit', 'alert', 'visit'
  )),
  platform text not null check (platform in ('ios', 'android')),
  app_version text not null,
  count integer not null default 0 check (count >= 0),
  primary key (day, event, platform, app_version)
);

-- 앱(anon)은 직접 읽거나 쓰지 않는다. Edge Function이 service role로만 쓴다.
alter table public.metric_counts enable row level security;

create or replace function public.record_metrics(p_rows jsonb)
returns void
language sql
set search_path = public
as $$
  insert into public.metric_counts (day, event, platform, app_version, count)
  select (r->>'day')::date, r->>'event', r->>'platform', r->>'app_version', (r->>'count')::int
  from jsonb_array_elements(p_rows) as r
  on conflict (day, event, platform, app_version) do update
    set count = public.metric_counts.count + excluded.count;
$$;

revoke all on function public.record_metrics(jsonb) from public, anon, authenticated;
grant execute on function public.record_metrics(jsonb) to service_role;
grant select, insert, update on table public.metric_counts to service_role;

-- 퍼널: 각 단계에 도달한 기기 수(기기당 한 번만 오는 값의 합)
create or replace view public.metric_funnel
with (security_invoker = true) as
select
  platform,
  sum(count) filter (where event = 'first_open') as installs,
  sum(count) filter (where event = 'location_always') as location_always,
  sum(count) filter (where event = 'first_brand') as first_brand,
  sum(count) filter (where event = 'first_alert') as first_alert,
  sum(count) filter (where event = 'first_visit') as first_visit,
  sum(count) filter (where event = 'alert') as alerts,
  sum(count) filter (where event = 'visit') as visits
from public.metric_counts
group by platform;

revoke all on public.metric_funnel from public, anon, authenticated;
