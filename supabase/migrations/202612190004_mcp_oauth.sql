begin;
create table public.mcp_clients (
  client_id text primary key, client_name text not null, redirect_uris text[] not null,
  token_endpoint_auth_method text not null check (token_endpoint_auth_method in ('none','client_secret_post','client_secret_basic')),
  secret_hash text, created_at timestamptz not null default now()
);
create table public.mcp_authorization_requests (
  id uuid primary key, client_id text not null references public.mcp_clients(client_id) on delete cascade,
  redirect_uri text not null, response_type text not null default 'code', code_challenge text not null,
  code_challenge_method text not null default 'S256', state text, scope text not null,
  resource text not null, expires_at timestamptz not null, consumed_at timestamptz
);
create table public.mcp_auth_codes (
  code_hash text primary key, client_id text not null references public.mcp_clients(client_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  redirect_uri text not null, code_challenge text not null, resource text not null, scope text not null,
  expires_at timestamptz not null, consumed_at timestamptz
);
create table public.mcp_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id text not null references public.mcp_clients(client_id) on delete cascade,
  resource text not null, scope text not null, created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days', revoked_at timestamptz
);
create table public.mcp_tokens (
  token_hash text primary key, grant_id uuid not null references public.mcp_grants(id) on delete cascade,
  kind text not null check (kind in ('access','refresh')), expires_at timestamptz not null,
  used_at timestamptz, revoked_at timestamptz
);
create table public.mcp_rate_limits (bucket text primary key, hits integer not null, expires_at timestamptz not null);
create index mcp_tokens_grant_idx on public.mcp_tokens(grant_id);
create index mcp_grants_user_idx on public.mcp_grants(user_id);
create index mcp_auth_requests_expiry_idx on public.mcp_authorization_requests(expires_at);
alter table public.mcp_clients enable row level security;
alter table public.mcp_authorization_requests enable row level security;
alter table public.mcp_auth_codes enable row level security;
alter table public.mcp_grants enable row level security;
alter table public.mcp_tokens enable row level security;
alter table public.mcp_rate_limits enable row level security;
revoke all on public.mcp_clients, public.mcp_authorization_requests, public.mcp_auth_codes, public.mcp_grants, public.mcp_tokens, public.mcp_rate_limits from public, anon, authenticated;
grant all on public.mcp_clients, public.mcp_authorization_requests, public.mcp_auth_codes, public.mcp_grants, public.mcp_tokens, public.mcp_rate_limits to service_role;
grant select (id,user_id,client_id,resource,scope,created_at,expires_at,revoked_at) on public.mcp_grants to authenticated;
create policy "Read own AI grants" on public.mcp_grants for select to authenticated using ((select auth.uid()) = user_id);

create function public.mcp_approve_request(p_request_id uuid, p_user_id uuid, p_code_hash text)
returns setof public.mcp_authorization_requests language plpgsql security definer set search_path = '' as $$
declare r public.mcp_authorization_requests;
begin
  update public.mcp_authorization_requests set consumed_at = now()
    where id = p_request_id and consumed_at is null and expires_at > now() returning * into r;
  if not found then return; end if;
  insert into public.mcp_auth_codes(code_hash, client_id, user_id, redirect_uri, code_challenge, resource, scope, expires_at)
    values(p_code_hash, r.client_id, p_user_id, r.redirect_uri, r.code_challenge, r.resource, r.scope, now() + interval '5 minutes');
  return next r;
end;
$$;
create function public.mcp_exchange_code(p_code_hash text, p_client_id text, p_access_hash text, p_refresh_hash text, p_access_expires timestamptz, p_refresh_expires timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
declare c public.mcp_auth_codes; g uuid;
begin
  update public.mcp_auth_codes set consumed_at = now()
    where code_hash = p_code_hash and client_id = p_client_id and consumed_at is null and expires_at > now() returning * into c;
  if not found then return false; end if;
  insert into public.mcp_grants(user_id,client_id,resource,scope,expires_at) values(c.user_id,c.client_id,c.resource,c.scope,p_refresh_expires) returning id into g;
  insert into public.mcp_tokens(token_hash,grant_id,kind,expires_at) values(p_access_hash,g,'access',p_access_expires),(p_refresh_hash,g,'refresh',p_refresh_expires);
  return true;
end;
$$;
create function public.mcp_rotate_refresh(p_hash text, p_client_id text, p_resource text, p_access_hash text, p_refresh_hash text, p_access_expires timestamptz, p_refresh_expires timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
declare t public.mcp_tokens; g public.mcp_grants;
begin
  select * into t from public.mcp_tokens where token_hash = p_hash and kind = 'refresh';
  if not found then return false; end if;
  select * into g from public.mcp_grants where id = t.grant_id for update;
  if not found or g.client_id <> p_client_id or g.resource <> p_resource or g.revoked_at is not null or g.expires_at <= now() then return false; end if;
  select * into t from public.mcp_tokens where token_hash = p_hash for update;
  if t.used_at is not null then
    update public.mcp_grants set revoked_at = now() where id = g.id;
    return false;
  end if;
  if t.revoked_at is not null or t.expires_at <= now() then return false; end if;
  update public.mcp_tokens set used_at = now() where token_hash = p_hash;
  update public.mcp_tokens set revoked_at = now() where grant_id = g.id and kind = 'access' and revoked_at is null;
  insert into public.mcp_tokens(token_hash,grant_id,kind,expires_at) values
    (p_access_hash,g.id,'access',least(p_access_expires,g.expires_at)),(p_refresh_hash,g.id,'refresh',least(p_refresh_expires,g.expires_at));
  return true;
end;
$$;
create function public.mcp_authenticate(p_hash text, p_resource text)
returns table(user_id uuid,client_id text,resource text,scope text) language sql security definer set search_path = '' as $$
  select g.user_id,g.client_id,g.resource,g.scope from public.mcp_tokens t join public.mcp_grants g on g.id=t.grant_id
  where t.token_hash=p_hash and t.kind='access' and t.revoked_at is null and t.expires_at>now()
    and g.resource=p_resource and g.revoked_at is null and g.expires_at>now();
$$;
create function public.mcp_revoke(p_hash text,p_client_id text)
returns void language sql security definer set search_path = '' as $$
  update public.mcp_grants g set revoked_at=now() where g.client_id=p_client_id
    and g.id in (select t.grant_id from public.mcp_tokens t where t.token_hash=p_hash);
$$;
create function public.mcp_rate_limit(p_bucket text,p_limit integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.mcp_rate_limits where expires_at < now();
  delete from public.mcp_authorization_requests where expires_at < now() - interval '1 day';
  delete from public.mcp_auth_codes where expires_at < now() - interval '1 day';
  insert into public.mcp_rate_limits(bucket,hits,expires_at) values(p_bucket,1,now()+interval '2 hours')
    on conflict(bucket) do update set hits=public.mcp_rate_limits.hits+1 returning hits into n;
  return n <= p_limit;
end;
$$;
revoke all on function public.mcp_approve_request(uuid,uuid,text), public.mcp_exchange_code(text,text,text,text,timestamptz,timestamptz), public.mcp_rotate_refresh(text,text,text,text,text,timestamptz,timestamptz), public.mcp_authenticate(text,text), public.mcp_revoke(text,text), public.mcp_rate_limit(text,integer) from public,anon,authenticated;
grant execute on function public.mcp_approve_request(uuid,uuid,text), public.mcp_exchange_code(text,text,text,text,timestamptz,timestamptz), public.mcp_rotate_refresh(text,text,text,text,text,timestamptz,timestamptz), public.mcp_authenticate(text,text), public.mcp_revoke(text,text), public.mcp_rate_limit(text,integer) to service_role;
commit;
