import { connection } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { encryptToken } from "@/lib/token-crypto";
import { getAppOrigin } from "@/lib/supabase/env";
export async function GET(request:Request){
 await connection();
 const origin=getAppOrigin(),url=new URL(request.url);const jar=await cookies();const raw=jar.get("linkedin_state")?.value;jar.delete({name:"linkedin_state",path:"/api/connect/linkedin"});
 try{
 const{data:{user}}=await(await createClient()).auth.getUser();const saved=JSON.parse(raw??"null");const code=url.searchParams.get("code");
 if(!user||!saved||saved.user!==user.id||saved.state!==url.searchParams.get("state")||!code)throw new Error();
 const response=await fetch("https://www.linkedin.com/oauth/v2/accessToken",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"authorization_code",code,redirect_uri:`${origin}/api/connect/linkedin/callback`,client_id:process.env.LINKEDIN_CLIENT_ID!,client_secret:process.env.LINKEDIN_CLIENT_SECRET!}),signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw new Error();const token=await response.json();if(typeof token.access_token!=="string"||!Number.isFinite(token.expires_in)||token.expires_in<=0)throw new Error();
 if(token.scope&&!String(token.scope).split(/[ ,]+/).includes("w_member_social"))throw new Error();
 const info=await fetch("https://api.linkedin.com/v2/userinfo",{headers:{Authorization:`Bearer ${token.access_token}`},cache:"no-store",signal:AbortSignal.timeout(15000)});if(!info.ok)throw new Error();const profile=await info.json();if(typeof profile.sub!=="string"||!profile.sub)throw new Error();
 const db=adminClient();const{data:previous,error:previousError}=await db.from("linkedin_connections").select("subject").eq("user_id",user.id).maybeSingle();if(previousError)throw new Error();
 if(previous&&previous.subject!==profile.sub){const{error}=await db.from("linkedin_jobs").update({status:"cancelled"}).eq("user_id",user.id).in("status",["pending","scheduled"]);if(error)throw new Error();}
 const{error}=await db.from("linkedin_connections").upsert({user_id:user.id,subject:profile.sub,name:typeof profile.name==="string"?profile.name:"LinkedIn member",token_enc:encryptToken(token.access_token,user.id),expires_at:new Date(Date.now()+token.expires_in*1000).toISOString()});if(error)throw new Error();
 return Response.redirect(`${origin}/dashboard?linkedin=connected`);
 }catch{return Response.redirect(`${origin}/dashboard?linkedin=failed`);}
}
