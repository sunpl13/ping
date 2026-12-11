-- Ping 장소 서버 (계획 4.1)
create extension if not exists postgis with schema extensions;

create table public.places (
  id uuid primary key default gen_random_uuid(),
  brand_norm text not null,
  name text not null,
  category text,
  phone text,
  road_address text,
  geom extensions.geography(Point, 4326) not null,
  -- 카카오가 저장을 문제 삼으면 source = 'kakao' 행만 지우고 다른 원천으로 바꾼다(설계 문서 6절)
  source text not null check (source in ('kakao', 'public', 'user')),
  source_place_id text not null,
  fetched_at timestamptz not null default now(),
  unique (source, source_place_id, brand_norm)
);
create index places_geom_idx on public.places using gist (geom);
create index places_brand_idx on public.places (brand_norm);

create table public.cells (
  cell text not null,
  brand_norm text not null,
  fetched_at timestamptz not null default now(),
  primary key (cell, brand_norm)
);

create table public.brand_requests (
  brand_norm text primary key,
  raw_name text not null,
  count integer not null default 1,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now()
);

-- 앱(anon)은 테이블을 직접 읽거나 쓰지 않는다. Edge Function이 service role로만 접근한다.
alter table public.places enable row level security;
alter table public.cells enable row level security;
alter table public.brand_requests enable row level security;

-- 중심점 반경 안의 지점(브랜드 목록으로 거름)
create or replace function public.places_near(
  center_lat double precision,
  center_lng double precision,
  radius_m double precision,
  brands text[]
)
returns table (
  id uuid,
  brand_norm text,
  name text,
  category text,
  phone text,
  road_address text,
  lat double precision,
  lng double precision
)
language sql
stable
set search_path = public, extensions
as $$
  select p.id, p.brand_norm, p.name, p.category, p.phone, p.road_address,
         st_y(p.geom::geometry) as lat, st_x(p.geom::geometry) as lng
  from public.places p
  where p.brand_norm = any(brands)
    -- 30일(+하루 여유) 넘게 다시 확인되지 않은 지점은 폐점으로 보고 내보내지 않는다
    and p.fetched_at > now() - interval '31 days'
    and st_dwithin(p.geom, st_setsrid(st_makepoint(center_lng, center_lat), 4326)::geography, radius_m)
$$;

-- 브랜드 요청 누적(같은 이름은 한 줄에 count만 올림)
create or replace function public.record_brand_request(p_brand_norm text, p_raw_name text)
returns void
language sql
set search_path = public
as $$
  insert into public.brand_requests (brand_norm, raw_name)
  values (p_brand_norm, p_raw_name)
  on conflict (brand_norm) do update
    set count = public.brand_requests.count + 1,
        last_at = now();
$$;

revoke all on function public.places_near(double precision, double precision, double precision, text[]) from public, anon, authenticated;
revoke all on function public.record_brand_request(text, text) from public, anon, authenticated;
grant execute on function public.places_near(double precision, double precision, double precision, text[]) to service_role;
grant execute on function public.record_brand_request(text, text) to service_role;
