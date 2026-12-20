import {z} from "zod";
import type {calendar_v3} from "googleapis/build/src/apis/calendar/v3.js";
import {validTimezone} from "./mail-time.ts";
import {calendarEvent} from "./calendar.ts";
const time=z.object({date:z.iso.date().optional(),dateTime:z.iso.datetime({offset:true}).optional(),timeZone:z.string().refine(validTimezone).optional()}).strict().refine(v=>!!v.date!==!!v.dateTime,"Choose a date or a timestamp.");
export const eventFields=z.object({
 summary:z.string().trim().min(1).max(1024).optional(),
 description:z.string().max(20000).optional(),location:z.string().max(2048).optional(),
 start:time.optional(),end:time.optional(),
 attendees:z.array(z.object({email:z.email(),optional:z.boolean().optional()}).strict()).max(100).optional(),
 recurrence:z.array(z.string().max(1024).regex(/^(RRULE|EXDATE|RDATE):/)).max(20).optional(),
 reminders:z.object({useDefault:z.boolean(),overrides:z.array(z.object({method:z.enum(["email","popup"]),minutes:z.number().int().min(0).max(40320)}).strict()).max(5).optional()}).strict().optional(),
 visibility:z.enum(["default","public","private"]).optional(),
 transparency:z.enum(["opaque","transparent"]).optional(),
 colorId:z.string().regex(/^([1-9]|10|11)$/).optional(),
 guestsCanInviteOthers:z.boolean().optional(),guestsCanModify:z.boolean().optional(),guestsCanSeeOtherGuests:z.boolean().optional(),
}).strict();
export const calendarWriteInput=z.object({
 action:z.enum(["create","update","delete","rsvp"]),
 calendar_id:z.string().min(1).max(1024).default("primary"),
 event_id:z.string().regex(/^[\w-]{1,1024}$/).optional(),
 fields:eventFields.default({}),create_meet:z.boolean().default(false),
 response:z.enum(["accepted","declined","tentative"]).optional(),
 send_updates:z.enum(["all","externalOnly","none"]).default("all"),
 request_id:z.uuid(),
}).strict().superRefine((v,c)=>{
 const issue=(message:string)=>c.addIssue({code:"custom",message});
 if(v.action!=="create"&&!v.event_id)issue("Select a real event first.");
 if(v.action==="create"&&(!v.fields.summary||!v.fields.start||!v.fields.end))issue("Title, start and end are required.");
 if(v.action==="rsvp"&&!v.response)issue("Choose your response.");
 if(v.action==="update"&&!Object.keys(v.fields).length&&!v.create_meet)issue("Choose a change.");
 if(!!v.fields.start!==!!v.fields.end)issue("Provide start and end together.");
 if(v.fields.start&&v.fields.end){
  const a=v.fields.start,b=v.fields.end;
  if(!!a.date!==!!b.date)issue("Use the same date type.");
  if(Date.parse(a.date??a.dateTime!)>=Date.parse(b.date??b.dateTime!))issue("End must follow start. All-day end dates are exclusive.");
 }
 if(v.fields.start?.dateTime&&v.fields.recurrence?.length&&!v.fields.start.timeZone)issue("Recurring events require an IANA timezone.");
 if((v.action==="delete"||v.action==="rsvp")&&(Object.keys(v.fields).length||v.create_meet))issue("Fields are only supported for creating or updating events.");
});
export type CalendarWrite=z.infer<typeof calendarWriteInput>;
export async function applyCalendarWrite(api:calendar_v3.Calendar,input:CalendarWrite,etag?:string){
 const calendarId=input.calendar_id,eventId=input.event_id!;
 const options=etag?{headers:{"If-Match":etag}}:{};
 const common={calendarId,eventId,sendUpdates:input.send_updates};
 if(input.action==="delete"){await api.events.delete(common,options);return {status:"completed",deleted:true,event_id:eventId};}
 if(input.action==="rsvp"){
  const {data}=await api.events.get({calendarId,eventId});
  if(!data.attendees?.some(a=>a.self))throw Error("This account is not an invited guest.");
  const {data:updated}=await api.events.patch({...common,requestBody:{attendees:data.attendees.map(a=>a.self?{...a,responseStatus:input.response}:a)}},options);
  return {status:"completed",event:calendarEvent(updated)};
 }
 const requestBody:calendar_v3.Schema$Event={...input.fields};
 if(input.create_meet)requestBody.conferenceData={createRequest:{requestId:input.request_id,conferenceSolutionKey:{type:"hangoutsMeet"}}};
 const {data}=input.action==="create"
  ?await api.events.insert({calendarId,sendUpdates:input.send_updates,conferenceDataVersion:1,requestBody:{...requestBody,id:input.request_id.replaceAll("-","")}})
  :await api.events.patch({...common,conferenceDataVersion:1,requestBody},options);
 return {status:"completed",event:calendarEvent(data)};
}
