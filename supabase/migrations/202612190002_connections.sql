begin;
create table public.connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider = 'google'),
  service text not null check (service in ('gmail', 'drive', 'calendar')),
  scopes text[] not null,
  access_token_enc text not null,
  refresh_token_enc text not null,
  expires_at timestamptz not null,
  status text not null check (status in ('connected', 'reconnect_needed')),
  created_at timestamptz not null default now(),
  unique(user_id, provider, service)
);
alter table public.connections enable row level security;
revoke all on public.connections from anon, authenticated;
grant select (id, user_id, provider, service, scopes, expires_at, status, created_at)
  on public.connections to authenticated;
grant all on public.connections to service_role;
create policy "Read own connection metadata" on public.connections
  for select to authenticated using ((select auth.uid()) = user_id);
commit;
