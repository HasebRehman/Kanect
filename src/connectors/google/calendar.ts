import {Temporal} from "@js-temporal/polyfill";
import {convert} from "html-to-text";
import {z} from "zod";
import type {calendar_v3} from "googleapis/build/src/apis/calendar/v3.js";
import {validTimezone} from "./mail-time.ts";
export const calendarQuery=z.object({
 action:z.enum(["calendars","events","event"]).default("events"),
 calendar_id:z.string().min(1).max(1024).default("primary"),
 event_id:z.string().regex(/^[\w-]{1,1024}$/).optional(),
 timezone:z.string().max(100).refine(validTimezone).default("UTC"),
 period:z.enum(["today","upcoming","date"]).default("upcoming"),
 date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
 page_token:z.string().min(1).max(4096).optional(),
}).strict().refine(v=>v.action!=="event"||!!v.event_id,{message:"Select an event."}).refine(v=>v.period!=="date"||!!v.date,{message:"Select a date."});
export const calendarEventsInput=z.object({
 calendar_id:z.string().min(1).max(1024).default("primary"),
 timezone:z.string().max(100).refine(validTimezone).describe("User's IANA timezone. Ask if unknown; do not guess."),
 period:z.enum(["today","upcoming","date"]).default("upcoming"),
 date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
 page_token:z.string().min(1).max(4096).optional(),
}).strict().refine(v=>v.period!=="date"||!!v.date,{message:"Select a date."});
export function calendarRange(period:"today"|"upcoming"|"date",timezone:string,date?:string,now=new Date()){
 const instant=Temporal.Instant.fromEpochMilliseconds(now.getTime());
 const day=period==="date"?Temporal.PlainDate.from(date!).toZonedDateTime(timezone):instant.toZonedDateTimeISO(timezone).startOfDay();
 return {timeMin:period==="upcoming"?instant.toString():day.toInstant().toString(),timeMax:day.add({days:period==="upcoming"?30:1}).toInstant().toString()};
}
function safeLink(value?:string|null){try{const url=new URL(value??"");return url.protocol==="https:"?url.href:null;}catch{return null;}}
export function calendarEvent(event:calendar_v3.Schema$Event){
 return {recurrence_rules:event.recurrence??[],id:event.id??"",title:event.summary||"Untitled event",status:event.status??"confirmed",start:event.start?.dateTime??event.start?.date??null,end:event.end?.dateTime??event.end?.date??null,all_day:!!event.start?.date,timezone:event.start?.timeZone??null,location:event.location??"",description:convert((event.description??"").slice(0,100_000),{wordwrap:false,selectors:[{selector:"img",format:"skip"},{selector:"script",format:"skip"},{selector:"style",format:"skip"}]}),organizer:event.organizer?{name:event.organizer.displayName??"",email:event.organizer.email??"",self:event.organizer.self??false}:null,attendees:(event.attendees??[]).map(a=>({name:a.displayName??"",email:a.email??"",status:a.responseStatus??"needsAction"})),recurring:!!event.recurringEventId||!!event.recurrence?.length,meet_url:safeLink(event.hangoutLink??event.conferenceData?.entryPoints?.find(e=>e.entryPointType==="video")?.uri),google_url:safeLink(event.htmlLink)};
}
export type CalendarEvent=ReturnType<typeof calendarEvent>;
export type CalendarSummary={id:string;name:string;timezone:string;primary:boolean;color:string};
export function calendarReader(api:calendar_v3.Calendar){return {
 async calendars(){
  const items:CalendarSummary[]=[];let pageToken:string|undefined;
  do{const {data}=await api.calendarList.list({maxResults:250,pageToken});
   items.push(...(data.items??[]).filter(c=>!c.deleted).map(c=>({id:c.id!,name:c.summaryOverride||c.summary||"Calendar",timezone:c.timeZone||"UTC",primary:!!c.primary,color:/^#[\da-f]{6}$/i.test(c.backgroundColor??"")?c.backgroundColor!:"#426b46"})));
   pageToken=data.nextPageToken??undefined;
  }while(pageToken);
  return {calendars:items.sort((a,b)=>Number(b.primary)-Number(a.primary)),fetched_at:new Date().toISOString()};
 },
 async events(input:z.infer<typeof calendarQuery>){
  const range=calendarRange(input.period,input.timezone,input.date);
  const {data}=await api.events.list({calendarId:input.calendar_id,...range,timeZone:input.timezone,singleEvents:true,orderBy:"startTime",showDeleted:false,maxResults:50,pageToken:input.page_token});
  return {events:(data.items??[]).filter(e=>e.status!=="cancelled").map(calendarEvent),next_page_token:data.nextPageToken??null,timezone:input.timezone,...range,fetched_at:new Date().toISOString()};
 },
 async event(calendarId:string,eventId:string){const {data}=await api.events.get({calendarId,eventId});return {event:calendarEvent(data)};},
};}
