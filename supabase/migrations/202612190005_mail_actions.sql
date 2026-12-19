begin;
create table public.mail_actions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id text not null check (length(request_id) between 8 and 100),
  input_hash text not null,
  kind text not null check (kind in ('send','reply','trash','restore')),
  payload_enc text not null,
  status text not null default 'pending' check (status in ('pending','executing','completed','unknown','rejected')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '15 minutes',
  unique(user_id,request_id)
);
create index mail_actions_user_idx on public.mail_actions(user_id,created_at);
alter table public.mail_actions enable row level security;
revoke all on public.mail_actions from public,anon,authenticated;
grant all on public.mail_actions to service_role;
-- Browser and AI clients never write/claim rows directly. The authenticated,
-- same-origin confirmation endpoint owns the atomic pending -> executing claim.
alter table public.audit_log drop constraint audit_log_tool_name_check;
alter table public.audit_log add constraint audit_log_tool_name_check check (tool_name in (
  'search_emails','read_email','list_labels','prepare_email_action','get_email_action_status',
  'send_email','reply_email','trash_email','restore_email'
));
commit;
