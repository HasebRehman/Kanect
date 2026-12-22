import "server-only";
import {adminClient} from "@/lib/supabase/admin";
import {encryptToken,decryptToken} from "@/lib/token-crypto";
import {zoomScopes,ZoomError} from "./core";
import {z} from "zod";
export function zoomBasic(){if(!process.env.ZOOM_CLIENT_ID||!process.env.ZOOM_CLIENT_SECRET)throw new ZoomError("Configure Zoom Client ID/Secret.");return `Basic ${Buffer.from(`${process.env.ZOOM_CLIENT_ID}:${process.env.ZOOM_CLIENT_SECRET}`).toString("base64")}`;}
const tokenSchema=z.object({access_token:z.string().min(1),refresh_token:z.string().min(1),expires_in:z.number().positive().max(86400),scope:z.string()});
export async function zoomToken(body:URLSearchParams){const response=await fetch("https://zoom.us/oauth/token",{method:"POST",headers:{Authorization:zoomBasic(),"Content-Type":"application/x-www-form-urlencoded"},body,signal:AbortSignal.timeout(15000),cache:"no-store"});if(!response.ok)throw new ZoomError("Zoom authorization failed. Reconnect Zoom.");const token=tokenSchema.parse(await response.json());if(!zoomScopes.every(scope=>token.scope.split(" ").includes(scope)))throw new ZoomError("Approve all six required Zoom scopes.");return token;}
export async function zoomConnection(userId:string){
 const db=adminClient();const{data:row,error}=await db.from("zoom_connections").select("*").eq("user_id",userId).single();if(error||!row||row.status!=="connected")throw new ZoomError("Connect or reconnect Zoom in Kanect.");
 if(Date.parse(row.expires_at)>Date.now()+60000)return row;
 const now=new Date().toISOString();const{data:locked,error:lockError}=await db.from("zoom_connections").update({refresh_until:new Date(Date.now()+60000).toISOString()}).eq("user_id",userId).eq("access_enc",row.access_enc).or(`refresh_until.is.null,refresh_until.lt.${now}`).select("user_id").maybeSingle();if(lockError||!locked)throw new ZoomError("Zoom access is refreshing. Try again shortly.");
 try{const token=await zoomToken(new URLSearchParams({grant_type:"refresh_token",refresh_token:decryptToken(row.refresh_enc,userId)}));
 const updated={access_enc:encryptToken(token.access_token,userId),refresh_enc:encryptToken(token.refresh_token,userId),expires_at:new Date(Date.now()+token.expires_in*1000).toISOString(),refresh_until:null};
 const{data,error}=await db.from("zoom_connections").update(updated).eq("user_id",userId).eq("generation",row.generation).select("*").single();if(error||!data)throw Error();return data;
 }catch{await db.from("zoom_connections").update({status:"reconnect_needed",refresh_until:null}).eq("user_id",userId).eq("generation",row.generation);throw new ZoomError("Zoom token renewal failed or is uncertain. Reconnect Zoom.");}
}
export async function zoomApi(userId:string,path:string,method="GET",body?:unknown,expectedGeneration?:string){
 const row=await zoomConnection(userId);
 if(expectedGeneration&&row.generation!==expectedGeneration)throw new ZoomError("Zoom connection changed. Prepare again.");
 const response=await fetch(`https://api.zoom.us/v2${path}`,{method,headers:{Authorization:`Bearer ${decryptToken(row.access_enc,userId)}`,"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000),cache:"no-store"});
 if(!response.ok)throw new ZoomError(response.status===429?"Zoom rate limit reached. Wait before another request.":response.status===401||response.status===403?"Zoom access denied. Check scopes and reconnect.":"Zoom could not complete this request.");
 return {data:response.status===204?{}:await response.json() as Record<string,unknown>,account:row};
}
