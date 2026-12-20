begin;
alter table public.ai_app_sharing add column if not exists calendar_actions boolean not null default false;
create table if not exists public.calendar_actions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 client_id text not null,
 request_id uuid not null,
 payload text not null,
 status text not null default 'pending' check(status in ('pending','executing','completed','unknown')),
 expires_at timestamptz not null default now()+interval '15 minutes',
 unique(user_id,client_id,request_id)
);
alter table public.calendar_actions enable row level security;
revoke all on public.calendar_actions from public,anon,authenticated;
grant all on public.calendar_actions to service_role;
commit;
