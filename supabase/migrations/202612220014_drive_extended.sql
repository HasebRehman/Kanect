begin;
alter table public.drive_actions add column if not exists target_file_id text;
create unique index if not exists drive_one_file_write on public.drive_actions(target_file_id) where status='executing' and target_file_id is not null;
commit;
