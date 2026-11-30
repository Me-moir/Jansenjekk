grant select on table public.contact_submissions to service_role;
create index contact_submissions_created_idx on public.contact_submissions (created_at desc, id desc);

create table public.portfolio_content (
  id smallint primary key check (id = 1),
  revision integer not null default 1 check (revision > 0),
  document jsonb not null check (jsonb_typeof(document) = 'object' and octet_length(document::text) <= 450000),
  updated_at timestamptz not null default now()
);

create table public.portfolio_assets (
  slot text primary key check (slot in ('resume', 'cv', 'linkedin', 'github', 'instagram', 'discord', 'gmail')),
  object_path text not null check (object_path ~ '^[a-z]+/[a-f0-9-]+\.(pdf|webp)$'),
  updated_at timestamptz not null default now()
);

create table public.portfolio_rate_limits (
  scope text not null,
  subject text not null,
  bucket bigint not null,
  count integer not null check (count > 0),
  primary key (scope, subject, bucket)
);
create index portfolio_rate_limits_bucket_idx on public.portfolio_rate_limits (bucket);

alter table public.portfolio_content enable row level security;
alter table public.portfolio_assets enable row level security;
alter table public.portfolio_rate_limits enable row level security;

revoke all on public.portfolio_content, public.portfolio_assets, public.portfolio_rate_limits
  from public, anon, authenticated, service_role;
grant select, insert, update on public.portfolio_content, public.portfolio_assets to service_role;
grant select, insert, update, delete on public.portfolio_rate_limits to service_role;

create function public.consume_portfolio_limit(p_scope text, p_subject text, p_subject_limit integer, p_global_limit integer)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_bucket bigint := floor(extract(epoch from clock_timestamp()) / 600);
  used integer;
begin
  delete from public.portfolio_rate_limits where bucket < current_bucket - 1;

  insert into public.portfolio_rate_limits as limits (scope, subject, bucket, count)
    values (p_scope, p_subject, current_bucket, 1)
    on conflict (scope, subject, bucket) do update set count = limits.count + 1
      where limits.count < p_subject_limit
    returning count into used;
  if used is null then return false; end if;

  insert into public.portfolio_rate_limits as limits (scope, subject, bucket, count)
    values (p_scope, '*', current_bucket, 1)
    on conflict (scope, subject, bucket) do update set count = limits.count + 1
      where limits.count < p_global_limit
    returning count into used;
  return used is not null;
end;
$$;

revoke all on function public.consume_portfolio_limit(text, text, integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.consume_portfolio_limit(text, text, integer, integer) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio-files', 'portfolio-files', false, 3145728, array['application/pdf', 'image/webp']);

create function public.portfolio_allow_signup(event jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if lower(coalesce(event #>> '{user,email}', '')) = 'johncenjekktesnado@gmail.com'
     and event #>> '{user,app_metadata,provider}' = 'google' then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403, 'message', 'This portal only accepts the owner’s Google account.'
  ));
end;
$$;

revoke all on function public.portfolio_allow_signup(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.portfolio_allow_signup(jsonb) to supabase_auth_admin;
