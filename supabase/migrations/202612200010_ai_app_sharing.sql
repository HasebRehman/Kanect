begin;
create table if not exists public.ai_app_sharing (
 user_id uuid primary key references auth.users(id) on delete cascade,
 enabled boolean not null default false,
 updated_at timestamptz not null default now()
);
alter table public.ai_app_sharing enable row level security;
revoke all on public.ai_app_sharing from public,anon,authenticated;
grant select on public.ai_app_sharing to authenticated;
grant all on public.ai_app_sharing to service_role;
drop policy if exists "Read own AI sharing preference" on public.ai_app_sharing;
create policy "Read own AI sharing preference" on public.ai_app_sharing for select to authenticated using((select auth.uid())=user_id);
-- Stable gateway calls are audited as their validated underlying operation,
-- so no additional audit tool names or metadata upgrades are required.
commit;
