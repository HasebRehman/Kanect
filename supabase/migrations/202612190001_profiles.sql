-- Run once in the Supabase SQL Editor, or apply using Supabase migrations.
begin;
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant all on public.profiles to service_role;
create policy "Users can read their own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

create function public.sync_auth_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email)
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;
revoke all on function public.sync_auth_profile() from public, anon, authenticated;
create trigger sync_auth_profile after insert or update of email on auth.users
  for each row execute function public.sync_auth_profile();
insert into public.profiles (id, email, created_at)
  select id, email, created_at from auth.users
  on conflict (id) do update set email = excluded.email;
commit;
