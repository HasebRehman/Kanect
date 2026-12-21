import { connection } from "next/server";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getAppOrigin } from "@/lib/supabase/env";
export async function GET(){
 await connection();
 const db=await createClient();const{data:{user}}=await db.auth.getUser();const origin=getAppOrigin();if(!user)return Response.redirect(`${origin}/login`);
 if(!process.env.LINKEDIN_CLIENT_ID||!process.env.LINKEDIN_CLIENT_SECRET)return Response.redirect(`${origin}/dashboard?linkedin=setup`);
 const state=randomBytes(32).toString("hex");const jar=await cookies();jar.set("linkedin_state",JSON.stringify({state,user:user.id}),{httpOnly:true,secure:origin.startsWith("https:"),sameSite:"lax",maxAge:600,path:"/api/connect/linkedin"});
 const url=new URL("https://www.linkedin.com/oauth/v2/authorization");url.search=new URLSearchParams({response_type:"code",client_id:process.env.LINKEDIN_CLIENT_ID,redirect_uri:`${origin}/api/connect/linkedin/callback`,state,scope:"openid profile email w_member_social"}).toString();return Response.redirect(url);
}
