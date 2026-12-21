begin;
create table public.linkedin_connections (
 user_id uuid primary key references auth.users(id) on delete cascade,
 subject text not null, name text not null, token_enc text not null,
 expires_at timestamptz not null, created_at timestamptz not null default now()
);
create table public.linkedin_jobs (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 client_id text not null references public.mcp_clients(client_id) on delete cascade,
 request_id uuid not null, operation text not null check(operation in ('publish','update','delete','cancel')),
 subject text not null, started_at timestamptz, text text not null default '', link text, target_id uuid references public.linkedin_jobs(id),
 run_at timestamptz not null, timezone text not null, expires_at timestamptz not null default now()+interval '30 minutes',
 status text not null default 'pending' check(status in ('pending','scheduled','executing','completed','failed','unknown','cancelled')),
 post_urn text, error_code text, created_at timestamptz not null default now(), unique(user_id,client_id,request_id)
);
create index linkedin_due on public.linkedin_jobs(run_at) where status='scheduled';
alter table public.linkedin_connections enable row level security;
alter table public.linkedin_jobs enable row level security;
revoke all on public.linkedin_connections, public.linkedin_jobs from anon, authenticated;
grant select(user_id,name,expires_at) on public.linkedin_connections to authenticated;
create policy linkedin_metadata on public.linkedin_connections for select to authenticated using ((select auth.uid())=user_id);
grant all on public.linkedin_connections, public.linkedin_jobs to service_role;
commit;
