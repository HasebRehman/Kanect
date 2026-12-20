"use server";
import { APPS_READ_SCOPE } from "@/lib/oauth/core";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { oauth } from "@/lib/oauth/store";

export async function decideConsent(form: FormData) {
  const auth=await createClient();
  const {data:{user}}=await auth.auth.getUser();
  const id=z.uuid().safeParse(form.get("request"));
  if(!id.success) redirect("/connect-ai?error=expired");
  if(!user) redirect(`/login?return_to=${encodeURIComponent(`/oauth/consent?request=${id.data}`)}`);
  let target="/connect-ai?error=expired";
  try {
    const service=oauth(); const {request}=await service.request(id.data);
    if(form.get("decision")==="deny") {
      const {error}=await adminClient().from("mcp_authorization_requests").update({consumed_at:new Date().toISOString()}).eq("id",request.id).is("consumed_at",null);
      if(error) throw new Error("Request update failed");
      target=service.deny(request);
    } else if(form.get("decision")==="allow") {
      if(request.scope.split(" ").includes(APPS_READ_SCOPE)){const {error}=await adminClient().from("ai_app_sharing").upsert({user_id:user.id,enabled:true,updated_at:new Date().toISOString()});if(error)throw new Error("App sharing setup unavailable");}
      target=await service.approve(id.data,user.id);
    }
  } catch { target="/connect-ai?error=expired"; }
  redirect(target);
}
export async function revokeAI(form: FormData) {
  const auth=await createClient(); const {data:{user}}=await auth.auth.getUser();
  if(!user) redirect("/login");
  const id=z.uuid().safeParse(form.get("grant_id"));
  if(!id.success) redirect("/connect-ai?error=revoke");
  const {error}=await adminClient().from("mcp_grants").update({revoked_at:new Date().toISOString()}).eq("id",id.data).eq("user_id",user.id);
  redirect(error?"/connect-ai?error=revoke":"/connect-ai?revoked=1");
}
