import {connection} from "next/server";
import {randomBytes,createHash} from "node:crypto";
import {cookies} from "next/headers";
import {createClient} from "@/lib/supabase/server";
import {getAppOrigin} from "@/lib/supabase/env";
import {encryptToken} from "@/lib/token-crypto";
export async function GET(){
 await connection();const origin=getAppOrigin();const{data:{user}}=await(await createClient()).auth.getUser();if(!user)return Response.redirect(`${origin}/login`);if(!process.env.ZOOM_CLIENT_ID||!process.env.ZOOM_CLIENT_SECRET)return Response.redirect(`${origin}/dashboard?zoom=setup`);
 const state=randomBytes(32).toString("hex"),verifier=randomBytes(32).toString("base64url");const jar=await cookies();jar.set("kanect-zoom",encryptToken(JSON.stringify({state,verifier,expires:Date.now()+600000}),user.id),{httpOnly:true,secure:origin.startsWith("https:"),sameSite:"lax",maxAge:600,path:"/api/connect/zoom"});
 const url=new URL("https://zoom.us/oauth/authorize");url.search=new URLSearchParams({response_type:"code",client_id:process.env.ZOOM_CLIENT_ID,redirect_uri:`${origin}/api/connect/zoom/callback`,state,code_challenge:createHash("sha256").update(verifier).digest("base64url"),code_challenge_method:"S256"}).toString();return Response.redirect(url);
}
