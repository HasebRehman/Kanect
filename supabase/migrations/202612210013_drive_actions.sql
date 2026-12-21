begin;
create table public.drive_actions (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,
 client_id text not null references public.mcp_clients(client_id) on delete cascade,request_id uuid not null,payload text not null,
 status text not null default 'pending' check(status in ('pending','executing','completed','unknown')),
 expires_at timestamptz not null default now()+interval '15 minutes',created_at timestamptz not null default now(),unique(user_id,client_id,request_id)
);
alter table public.drive_actions enable row level security;
revoke all on public.drive_actions from anon,authenticated;
grant all on public.drive_actions to service_role;
commit;
