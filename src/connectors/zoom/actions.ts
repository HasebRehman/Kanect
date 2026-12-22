"use server";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {adminClient} from "@/lib/supabase/admin";
import {decryptToken} from "@/lib/token-crypto";
import {zoomBasic} from "./client";
export async function disconnectZoom(){
 const{data:{user}}=await(await createClient()).auth.getUser();if(!user)redirect("/login");const db=adminClient();let failed=false;
 try{const{data,error}=await db.from("zoom_connections").select("access_enc").eq("user_id",user.id).maybeSingle();if(error)throw Error();if(data){const result=await fetch("https://zoom.us/oauth/revoke",{method:"POST",headers:{Authorization:zoomBasic(),"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({token:decryptToken(data.access_enc,user.id)}),signal:AbortSignal.timeout(15000)});if(!result.ok&&result.status!==400)throw Error();}
 const{error:remove}=await db.from("zoom_connections").delete().eq("user_id",user.id);if(remove)throw Error();}catch{failed=true;}
 redirect(`/dashboard?zoom=${failed?"failed":"disconnected"}`);
}
