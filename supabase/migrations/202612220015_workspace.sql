begin;
alter table public.connections drop constraint if exists connections_service_check;
alter table public.connections add constraint connections_service_check check(service in ('gmail','drive','calendar','tasks','contacts'));
create table public.workspace_actions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 service text not null check(service in ('docs','sheets','tasks','contacts')),client_id text not null references public.mcp_clients(client_id) on delete cascade,request_id uuid not null,payload text not null,
 status text not null default 'pending' check(status in ('pending','executing','completed','unknown')),
 expires_at timestamptz not null default now()+interval '15 minutes',created_at timestamptz not null default now(),unique(user_id,client_id,request_id)
);
create unique index workspace_one_write_per_service on public.workspace_actions(user_id,service) where status='executing';
alter table public.workspace_actions enable row level security;
revoke all on public.workspace_actions from anon,authenticated;
grant all on public.workspace_actions to service_role;
commit;
