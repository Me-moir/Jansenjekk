create table public.contact_submissions (
  id uuid primary key,
  created_at timestamptz not null default now(),
  first_name text not null check (char_length(first_name) between 1 and 100),
  last_name text not null check (char_length(last_name) between 1 and 100),
  email text not null check (char_length(email) between 1 and 254),
  reason text not null check (char_length(reason) between 2 and 200),
  message text check (char_length(message) <= 5000)
);

alter table public.contact_submissions enable row level security;
revoke all on table public.contact_submissions from public, anon, authenticated, service_role;
grant insert on table public.contact_submissions to service_role;
