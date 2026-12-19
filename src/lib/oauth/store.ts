import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { getAppOrigin } from "@/lib/supabase/env";
import { oauthService, type OAuthRepository, type AuthRequest, type OAuthClient, type AuthCode, type Identity, type TokenPair } from "./core";

export function repository(): OAuthRepository {
  const db = adminClient();
  function check(error: unknown) { if (error) throw new Error("OAuth storage is unavailable."); }
  const pairArgs = (pair: TokenPair) => ({ p_access_hash: pair.access_hash, p_refresh_hash: pair.refresh_hash, p_access_expires: pair.access_expires, p_refresh_expires: pair.refresh_expires });
  return {
    async putClient(client) { const { error } = await db.from("mcp_clients").insert(client); check(error); },
    async getClient(id) { const { data,error } = await db.from("mcp_clients").select("*").eq("client_id",id).maybeSingle(); check(error); return data as OAuthClient | null; },
    async putRequest(request) { const { error } = await db.from("mcp_authorization_requests").insert(request); check(error); },
    async getRequest(id) { const { data,error } = await db.from("mcp_authorization_requests").select("*").eq("id",id).maybeSingle(); check(error); return data as AuthRequest | null; },
    async approveRequest(id,userId,hash) { const {data,error} = await db.rpc("mcp_approve_request", {p_request_id:id,p_user_id:userId,p_code_hash:hash}); check(error); return (data?.[0] ?? null) as AuthRequest | null; },
    async getCode(hash) { const {data,error} = await db.from("mcp_auth_codes").select("*").eq("code_hash",hash).maybeSingle(); check(error); return data as AuthCode | null; },
    async exchangeCode(hash,clientId,pair) { const {data,error} = await db.rpc("mcp_exchange_code",{p_code_hash:hash,p_client_id:clientId,...pairArgs(pair)}); check(error); return data === true; },
    async rotateRefresh(hash,clientId,resource,pair) { const {data,error} = await db.rpc("mcp_rotate_refresh",{p_hash:hash,p_client_id:clientId,p_resource:resource,...pairArgs(pair)}); check(error); return data === true; },
    async refreshScope(hash,clientId,resource) {
      const {data,error}=await db.from("mcp_tokens").select("mcp_grants!inner(scope,client_id,resource,revoked_at,expires_at)").eq("token_hash",hash).eq("kind","refresh").is("revoked_at",null).gt("expires_at",new Date().toISOString()).maybeSingle();check(error);
      const grant=data?.mcp_grants as unknown as {scope:string;client_id:string;resource:string;revoked_at:string|null;expires_at:string}|null;
      return grant&&grant.client_id===clientId&&grant.resource===resource&&!grant.revoked_at&&Date.parse(grant.expires_at)>Date.now()?grant.scope:null;
    },
    async authenticate(hash,resource) { const {data,error} = await db.rpc("mcp_authenticate",{p_hash:hash,p_resource:resource}); check(error); return (data?.[0] ?? null) as Identity | null; },
    async revoke(hash,clientId) { const {error} = await db.rpc("mcp_revoke",{p_hash:hash,p_client_id:clientId}); check(error); },
  };
}
export function issuer() { return getAppOrigin(); }
export function oauth() { return oauthService(repository(), issuer()); }
