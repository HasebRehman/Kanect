import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import type { OAuthRepository, AuthRequest, OAuthClient, AuthCode, Identity, TokenPair } from '../../src/lib/oauth/core.ts';
export const USER_A='11111111-1111-4111-8111-111111111111';
export const USER_B='22222222-2222-4222-8222-222222222222';
export async function testDatabase() {
  const db=new PGlite();
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated;
    insert into auth.users values('${USER_A}'),('${USER_B}');`);
  await db.exec(await readFile(new URL('../../supabase/migrations/202612190004_mcp_oauth.sql',import.meta.url),'utf8'));
  const pairParams=(p:TokenPair)=>[p.access_hash,p.refresh_hash,p.access_expires,p.refresh_expires];
  const repo:OAuthRepository={
    async putClient(c) {await db.query('insert into mcp_clients(client_id,client_name,redirect_uris,token_endpoint_auth_method,secret_hash) values($1,$2,$3,$4,$5)',[c.client_id,c.client_name,c.redirect_uris,c.token_endpoint_auth_method,c.secret_hash]);},
    async getClient(id) {return (await db.query<OAuthClient>('select * from mcp_clients where client_id=$1',[id])).rows[0]??null;},
    async putRequest(r) {await db.query('insert into mcp_authorization_requests(id,client_id,redirect_uri,response_type,code_challenge,code_challenge_method,state,scope,resource,expires_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[r.id,r.client_id,r.redirect_uri,r.response_type,r.code_challenge,r.code_challenge_method,r.state??null,r.scope,r.resource,r.expires_at]);},
    async getRequest(id) {return (await db.query<AuthRequest>('select * from mcp_authorization_requests where id=$1',[id])).rows[0]??null;},
    async approveRequest(id,user,hash) {return (await db.query<AuthRequest>('select * from mcp_approve_request($1,$2,$3)',[id,user,hash])).rows[0]??null;},
    async getCode(hash) {return (await db.query<AuthCode>('select * from mcp_auth_codes where code_hash=$1',[hash])).rows[0]??null;},
    async exchangeCode(hash,client,pair) {return (await db.query<{ok:boolean}>('select mcp_exchange_code($1,$2,$3,$4,$5,$6) as ok',[hash,client,...pairParams(pair)])).rows[0].ok;},
    async rotateRefresh(hash,client,resource,pair) {return (await db.query<{ok:boolean}>('select mcp_rotate_refresh($1,$2,$3,$4,$5,$6,$7) as ok',[hash,client,resource,...pairParams(pair)])).rows[0].ok;},
    async refreshScope(hash,client,resource) {return (await db.query<{scope:string}>("select g.scope from mcp_tokens t join mcp_grants g on g.id=t.grant_id where t.token_hash=$1 and t.kind='refresh' and t.revoked_at is null and t.expires_at>now() and g.client_id=$2 and g.resource=$3 and g.revoked_at is null and g.expires_at>now()",[hash,client,resource])).rows[0]?.scope??null;},
    async authenticate(hash,resource) {return (await db.query<Identity>('select * from mcp_authenticate($1,$2)',[hash,resource])).rows[0]??null;},
    async revoke(hash,client) {await db.query('select mcp_revoke($1,$2)',[hash,client]);},
  };
  return {db,repo};
}
