import {connection} from "next/server";
import {randomUUID} from "node:crypto";
import {cookies} from "next/headers";
import {createClient} from "@/lib/supabase/server";
import {adminClient} from "@/lib/supabase/admin";
import {getAppOrigin} from "@/lib/supabase/env";
import {encryptToken,decryptToken} from "@/lib/token-crypto";
import {zoomToken} from "@/connectors/zoom/client";
export async function GET(request:Request){
 await connection();const origin=getAppOrigin();const jar=await cookies(),raw=jar.get("kanect-zoom")?.value;jar.delete({name:"kanect-zoom",path:"/api/connect/zoom"});
 try{const{data:{user}}=await(await createClient()).auth.getUser();if(!user||!raw)throw Error();const saved=JSON.parse(decryptToken(raw,user.id)),params=new URL(request.url).searchParams,code=params.get("code");if(saved.expires<Date.now()||saved.state!==params.get("state")||!code)throw Error();
 const token=await zoomToken(new URLSearchParams({grant_type:"authorization_code",code,redirect_uri:`${origin}/api/connect/zoom/callback`,code_verifier:saved.verifier}));
 const response=await fetch("https://api.zoom.us/v2/users/me",{headers:{Authorization:`Bearer ${token.access_token}`},signal:AbortSignal.timeout(15000),cache:"no-store"});if(!response.ok)throw Error();const userInfo=await response.json();if(typeof userInfo.id!=="string"||typeof userInfo.email!=="string")throw Error();
 const{error}=await adminClient().from("zoom_connections").upsert({user_id:user.id,zoom_user_id:userInfo.id,email:userInfo.email,access_enc:encryptToken(token.access_token,user.id),refresh_enc:encryptToken(token.refresh_token,user.id),scopes:token.scope.split(" "),expires_at:new Date(Date.now()+token.expires_in*1000).toISOString(),generation:randomUUID(),status:"connected",refresh_until:null});if(error)throw Error();return Response.redirect(`${origin}/dashboard?zoom=connected`);
 }catch{return Response.redirect(`${origin}/dashboard?zoom=failed`);}
}
