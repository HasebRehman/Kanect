import "server-only";
import {z} from "zod";
import {calendar} from "googleapis/build/src/apis/calendar/index.js";
import {adminClient} from "@/lib/supabase/admin";
import {encryptToken,decryptToken} from "@/lib/token-crypto";
import {getCalendarClient} from "./tokens";
import {calendarWriteInput,applyCalendarWrite} from "./calendar-write";
import {calendarEvent} from "./calendar";
export const executeCalendarInput=z.object({action_id:z.uuid(),confirmed:z.literal(true)}).strict();
export function calendarActions(userId:string,clientId="website"){
 const db=adminClient();
 const own=()=>db.from("calendar_actions").select("*").eq("user_id",userId).eq("client_id",clientId);
 async function api(){
  if(clientId!=="website"){
   const {data,error}=await db.from("ai_app_sharing").select("calendar_actions").eq("user_id",userId).maybeSingle();
   if(error||!data?.calendar_actions)throw Error("Allow AI Calendar changes in your Kanect dashboard first.");
  }
  return calendar({version:"v3",auth:await getCalendarClient(userId)});
 }
 async function get(id:string){
  const {data,error}=await own().eq("id",id).single();
  if(error||!data)throw Error("Calendar action not found.");
  return data;
 }
 return {
 async prepare(value:unknown){
  const input=calendarWriteInput.parse(value),google=await api();
  const {data:old}=await own().eq("request_id",input.request_id).maybeSingle();
  if(old){
   const payload=JSON.parse(decryptToken(old.payload,userId));
   if(JSON.stringify(payload.input)!==JSON.stringify(input))throw Error("Use a new request ID for changed details.");
   return {action_id:old.id,status:old.status,...payload.preview};
  }
  const current=input.event_id?(await google.events.get({calendarId:input.calendar_id,eventId:input.event_id})).data:null;
  const preview={action:input.action,calendar_id:input.calendar_id,current:current?calendarEvent(current):null,changes:input.fields,create_meet:input.create_meet,response:input.response,guest_notifications:input.send_updates,recurring_scope:current?.recurrence?.length?"Entire series":"Selected event or occurrence"};
  const payload=encryptToken(JSON.stringify({input,etag:current?.etag,preview}),userId);
  const {data,error}=await db.from("calendar_actions").insert({user_id:userId,client_id:clientId,request_id:input.request_id,payload}).select("id").single();
  if(error)throw Error("Calendar action could not be saved. Apply the Calendar actions migration.");
  return {action_id:data.id,status:"pending",...preview,instructions:"Show this preview in chat, then wait for the user to confirm before executing."};
 },
 async status(id:string){const row=await get(id);return {action_id:row.id,status:row.status};},
 async execute(value:unknown){
  const input=executeCalendarInput.parse(value),google=await api(),row=await get(input.action_id);
  if(row.status!=="pending")return {action_id:row.id,status:row.status};
  if(Date.parse(row.expires_at)<Date.now())throw Error("Preview expired. Prepare again with a new request ID.");
  const {data:claimed,error}=await db.from("calendar_actions").update({status:"executing"}).eq("id",row.id).eq("status","pending").select("id").maybeSingle();
  if(error||!claimed)throw Error("Action already in progress. Check its status.");
  const payload=JSON.parse(decryptToken(row.payload,userId));
  try{
   if(payload.input.event_id){
    const {data:latest}=await google.events.get({calendarId:payload.input.calendar_id,eventId:payload.input.event_id});
    if(latest.etag!==payload.etag)throw Error("Event changed.");
   }
   const result=await applyCalendarWrite(google,calendarWriteInput.parse(payload.input),payload.etag);
   const {error:save}=await db.from("calendar_actions").update({status:"completed"}).eq("id",row.id);
   if(save)throw Error("Outcome could not be recorded.");
   return result;
  }catch{
   await db.from("calendar_actions").update({status:"unknown"}).eq("id",row.id);
   throw Error("Calendar outcome is uncertain or the event changed. Refresh Calendar before trying again. Do not repeat creation automatically.");
  }
 }
 };
}
