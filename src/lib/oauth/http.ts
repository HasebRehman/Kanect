import { z } from "zod";
import { OAuthError, digest } from "./core";
import { adminClient } from "@/lib/supabase/admin";
export const oauthHeaders = { "Cache-Control": "no-store", Pragma: "no-cache", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, Authorization", "Access-Control-Expose-Headers": "WWW-Authenticate" };
export function preflight() { return new Response(null,{status:204,headers:oauthHeaders}); }
export function oauthFailure(error: unknown) {
  const known = error instanceof OAuthError;
  const invalid = error instanceof z.ZodError;
  return Response.json({error:known ? error.error : invalid ? "invalid_request" : "server_error",error_description:known ? error.message : invalid ? "Invalid OAuth parameters." : "OAuth setup is unavailable. Check the database migration and server configuration."},{status:known ? error.status : invalid ? 400 : 503,headers:{...oauthHeaders,...(known&&error.status===401?{"WWW-Authenticate":"Basic realm=\"kanect\""}:{})}});
}
export function uniqueParams(params: URLSearchParams) {
  const result: Record<string,string> = {};
  for (const [key,value] of params) { if (key in result) throw new OAuthError("invalid_request","Duplicate parameters are not allowed."); result[key] = value; }
  return result;
}
export async function readBody(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > 16384) throw new OAuthError("invalid_request","Request is too large.",413);
  const reader = request.body?.getReader(); let size=0; const chunks: Uint8Array[]=[];
  if (reader) {
    for (;;) { const {done,value}=await reader.read(); if (done) break; size+=value.length; if (size>16384) { await reader.cancel(); throw new OAuthError("invalid_request","Request is too large.",413); } chunks.push(value); }
  }
  return Buffer.concat(chunks).toString("utf8");
}
export async function tokenForm(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) throw new OAuthError("invalid_request","Use form-urlencoded parameters.");
  const form=uniqueParams(new URLSearchParams(await readBody(request)));
  let method=form.client_secret ? "client_secret_post" : "none";
  const auth=request.headers.get("authorization");
  if (auth) {
    if (!auth.startsWith("Basic ") || form.client_secret) throw new OAuthError("invalid_client","Invalid client authentication.",401);
    const credentials=Buffer.from(auth.slice(6),"base64").toString("utf8"); const separator=credentials.indexOf(":");
    if(separator<0) throw new OAuthError("invalid_client","Invalid client authentication.",401);
    const id=decodeURIComponent(credentials.slice(0,separator));
    if(form.client_id && form.client_id!==id) throw new OAuthError("invalid_client","Client ID mismatch.",401);
    form.client_id=id; form.client_secret=decodeURIComponent(credentials.slice(separator+1)); method="client_secret_basic";
  }
  return {form,method};
}
export async function rateLimit(request: Request, route: string, limit: number) {
  const ip=request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const hour=Math.floor(Date.now()/3600_000);
  const {data,error}=await adminClient().rpc("mcp_rate_limit",{p_bucket:digest(`${route}:${ip}:${hour}`),p_limit:limit});
  if(error) throw new Error("OAuth storage unavailable");
  if(data!==true) throw new OAuthError("slow_down","Too many requests. Please try again later.",429);
}
