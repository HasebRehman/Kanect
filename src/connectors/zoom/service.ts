import "server-only";
import {adminClient} from "@/lib/supabase/admin";
import {encryptToken,decryptToken} from "@/lib/token-crypto";
import {zoomApi,zoomConnection} from "./client";
import {zoomRead,zoomWrite,zoomConfirm,publicMeeting,meetingBody,ZoomError} from "./core";
export function zoomService(userId:string,clientId:string){
 const db=adminClient();const own=()=>db.from("zoom_actions").select("*").eq("user_id",userId).eq("client_id",clientId);
 async function get(id:string){const{data,error}=await own().eq("id",id).single();if(error||!data)throw new ZoomError("Zoom action unavailable. Apply Zoom migration.");return data;}
 async function meeting(id:string){const {data,account}=await zoomApi(userId,`/meetings/${id}`);if(data.host_id!==account.zoom_user_id)throw new ZoomError("Only meetings hosted by your connected Zoom user are supported.");return publicMeeting(data);}
 return {
 async read(value:unknown){const i=zoomRead.parse(value);if(i.operation==="read")return meeting(i.meeting_id!);if(i.operation==="profile"){const r=await zoomConnection(userId);return {id:r.zoom_user_id,email:r.email};}
 const query=new URLSearchParams({type:"upcoming",page_size:String(i.page_size),...(i.page_token?{next_page_token:i.page_token}:{})});const{data}=await zoomApi(userId,`/users/me/meetings?${query}`);return {meetings:((data.meetings??[]) as Record<string,unknown>[]).map(publicMeeting),next_page_token:data.next_page_token||null,fetched_at:new Date().toISOString()};},
 async prepare(value:unknown){const i=zoomWrite.parse(value);const{data:old,error}=await own().eq("request_id",i.request_id).maybeSingle();if(error)throw new ZoomError("Apply Zoom SQL migration.");if(old){const saved=JSON.parse(decryptToken(old.payload,userId));if(JSON.stringify(saved.input)!==JSON.stringify(i))throw new ZoomError("Use a new request ID for changed details.");return {action_id:old.id,status:old.status,...saved.preview};}
 const conn=await zoomConnection(userId);const current=i.meeting_id?await meeting(i.meeting_id):null;if(current&&current.type!==2)throw new ZoomError("This version supports individual scheduled meetings only. Recurring/instant meetings are read-only.");
 const preview={account:conn.email,operation:i.action,current,changes:i.fields,warning:i.action==="delete"?"This deletes the selected Zoom meeting.":"Zoom account plan limits apply. This does not send a separate email invitation."};
 const{data,error:save}=await db.from("zoom_actions").insert({user_id:userId,client_id:clientId,request_id:i.request_id,payload:encryptToken(JSON.stringify({input:i,current,generation:conn.generation,preview}),userId)}).select("id").single();if(save)throw new ZoomError("Zoom action storage unavailable.");return {action_id:data.id,status:"pending",...preview,instructions:"Show full preview including timezone. STOP and wait for NEW confirmation before execute_zoom_action."};},
 async status(id:string){let r=await get(id);if(r.status==="executing"&&Date.parse(r.expires_at)+900000<Date.now()){await db.from("zoom_actions").update({status:"unknown"}).eq("id",r.id).eq("status","executing");r=await get(id);}return {action_id:r.id,status:r.status,...(r.status==="completed"&&r.result_enc?{result:JSON.parse(decryptToken(r.result_enc,userId))}:{})};},
 async execute(value:unknown){const input=zoomConfirm.parse(value),row=await get(input.action_id);if(row.status!=="pending")return {action_id:row.id,status:row.status};if(Date.parse(row.expires_at)<Date.now())throw new ZoomError("Preview expired.");const saved=JSON.parse(decryptToken(row.payload,userId)),i=zoomWrite.parse(saved.input),conn=await zoomConnection(userId);if(conn.generation!==saved.generation)throw new ZoomError("Zoom connection changed. Prepare again.");if(i.meeting_id&&JSON.stringify(await meeting(i.meeting_id))!==JSON.stringify(saved.current))throw new ZoomError("Meeting changed. Prepare again.");
 const{data,error}=await db.from("zoom_actions").update({status:"executing"}).eq("id",row.id).eq("status","pending").select("id").maybeSingle();if(error||!data)throw new ZoomError("Already executing. Check status.");
 try{const body=meetingBody(i);
 const result=await zoomApi(userId,i.action==="create"?"/users/me/meetings":`/meetings/${i.meeting_id}`,i.action==="create"?"POST":i.action==="update"?"PATCH":"DELETE",i.action==="delete"?undefined:body,saved.generation);
 const output=i.action==="create"?publicMeeting(result.data):{meeting_id:i.meeting_id,operation:i.action};const{error}=await db.from("zoom_actions").update({status:"completed",result_enc:encryptToken(JSON.stringify(output),userId)}).eq("id",row.id);if(error)throw Error();return {action_id:row.id,status:"completed",result:output};
 }catch{await db.from("zoom_actions").update({status:"unknown"}).eq("id",row.id);throw new ZoomError("Outcome unknown. Read Zoom before retrying; do not repeat meeting creation automatically.");}
 }
 };
}
