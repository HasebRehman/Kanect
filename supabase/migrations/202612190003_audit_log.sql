begin;
create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tool_name text not null check (tool_name in ('search_emails','read_email','list_labels')),
  created_at timestamptz not null default now()
);
alter table public.audit_log enable row level security;
revoke all on public.audit_log from public, anon, authenticated;
grant select on public.audit_log to authenticated;
grant all on public.audit_log to service_role;
create policy "Read own tool activity" on public.audit_log for select to authenticated
  using ((select auth.uid()) = user_id);
commit;
