import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAppOrigin } from "@/lib/supabase/env";
import { adminClient } from "@/lib/supabase/admin";
import { identifyProvider, type SetupStatus } from "@/lib/ai-setup/providers";
import {canExecuteMail,appReadPermissions} from "@/lib/oauth/core";
const responseHeaders={"Cache-Control":"private, no-store",Vary:"Cookie"};
export async function GET() {
  await connection();
  const signedOut:SetupStatus={signedIn:false,email:null,gmail:"missing",calendar:"missing",connections:[],available:true};
  try {
    const auth=await createClient();const{data:{user},error}=await auth.auth.getUser();
    if(error||!user)return Response.json(signedOut,{headers:responseHeaders});
    const [gmail,grants,calendar,sharing]=await Promise.all([
      auth.from("connections").select("status").eq("user_id",user.id).eq("provider","google").eq("service","gmail").maybeSingle(),
      adminClient().from("mcp_grants").select("id,scope,expires_at,mcp_clients(client_name)").eq("user_id",user.id).eq("resource",`${getAppOrigin()}/api/mcp`).is("revoked_at",null).gt("expires_at",new Date().toISOString()).order("created_at",{ascending:false}).limit(50),
      auth.from("connections").select("status").eq("user_id",user.id).eq("provider","google").eq("service","calendar").maybeSingle(),
      auth.from("ai_app_sharing").select("enabled").eq("user_id",user.id).maybeSingle(),
    ]);
    const status:SetupStatus={signedIn:true,email:user.email??null,gmail:gmail.error?"unavailable":!gmail.data?"missing":gmail.data.status==="connected"?"connected":"reconnect",calendar:calendar.error?"unavailable":!calendar.data?"missing":calendar.data.status==="connected"?"connected":"reconnect",connections:(grants.data??[]).map(grant=>{
      const client=grant.mcp_clients as unknown as {client_name:string}|null;const name=client?.client_name??"AI app";
      return{id:grant.id,name,provider:identifyProvider(name),expiresAt:grant.expires_at,canAct:canExecuteMail(grant.scope),canCalendar:appReadPermissions(grant.scope,sharing.error?false:sharing.data?.enabled).canReadCalendar};
    }),available:!grants.error};
    return Response.json(status,{headers:responseHeaders});
  }catch{return Response.json({error:"We could not check your connections. Please try again."},{status:503,headers:responseHeaders});}
}
