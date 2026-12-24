-- 알림 성공률 익명 집계(docs/marketing/tracking-plan.md 3-1): 매장 근처에서 앱을 열었을 때 알림이 먼저 왔는지.
alter table public.metric_counts drop constraint metric_counts_event_check;
alter table public.metric_counts add constraint metric_counts_event_check check (event in (
  'first_open', 'location_always', 'first_brand', 'first_alert', 'first_visit', 'alert', 'visit',
  'near_alerted', 'near_missed'
));

create view public.metric_alert_rate
with (security_invoker = true) as
select
  platform,
  app_version,
  coalesce(sum(count) filter (where event = 'near_alerted'), 0) as alerted,
  coalesce(sum(count) filter (where event = 'near_missed'), 0) as missed,
  round(100.0 * coalesce(sum(count) filter (where event = 'near_alerted'), 0) / nullif(sum(count), 0), 1) as alerted_pct
from public.metric_counts
where event in ('near_alerted', 'near_missed')
group by platform, app_version;

revoke all on public.metric_alert_rate from public, anon, authenticated;
