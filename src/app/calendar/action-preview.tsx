import {CalendarDays,Check,ArrowLeft,MapPin,Users,Video} from "lucide-react";
import type {CalendarEvent} from "@/connectors/google/calendar";
import type {CalendarWrite} from "@/connectors/google/calendar-write";
export type CalendarPreview={
 action_id:string;action:CalendarWrite["action"];changes?:CalendarWrite["fields"];
 current?:CalendarEvent|null;guest_notifications?:string;create_meet?:boolean;
 response?:string;recurring_scope?:string;
};
function dateLabel(value:string|undefined|null,zone:string){
 if(!value)return "Not specified";
 const allDay=value.length===10;
 return new Intl.DateTimeFormat("en-US",{
  timeZone:allDay?"UTC":zone,weekday:"short",month:"short",day:"numeric",year:"numeric",
  ...(!allDay?{hour:"numeric",minute:"2-digit"} as const:{})
 }).format(new Date(allDay?value+"T12:00:00Z":value));
}
function repeatLabel(rule:string){
 if(!rule.startsWith("RRULE:"))return rule.startsWith("EXDATE:")?"Additional excluded dates":"Additional repeat dates";
 const fields:Record<string,string>=Object.fromEntries(rule.slice(6).split(";").map(part=>part.split("=")));
 const frequency:Record<string,string>={DAILY:"day",WEEKLY:"week",MONTHLY:"month",YEARLY:"year",HOURLY:"hour",MINUTELY:"minute",SECONDLY:"second"};
 const unit=frequency[fields.FREQ]??"interval",count=Number(fields.INTERVAL||1);
 const weekdays:Record<string,string>={MO:"Mon",TU:"Tue",WE:"Wed",TH:"Thu",FR:"Fri",SA:"Sat",SU:"Sun"};
 return "Every "+(count===1?unit:count+" "+unit+"s")+(fields.BYDAY?" on "+fields.BYDAY.split(",").map(day=>weekdays[day]??day).join(", "):"")+(fields.COUNT?" · "+fields.COUNT+" occurrences":"")+(fields.UNTIL?" · Until "+fields.UNTIL.slice(0,8).replace(/^(\d{4})(\d{2})(\d{2})$/,"$1-$2-$3"):"");
}
export function CalendarActionPreview({preview,calendarId,zone,busy,onConfirm,onBack}:{preview:CalendarPreview;calendarId:string;zone:string;busy:boolean;onConfirm:()=>void;onBack:()=>void}){
 const fields=preview.changes??{},current=preview.current;
 const start=fields.start?.date??fields.start?.dateTime??current?.start;
 const end=fields.end?.date??fields.end?.dateTime??current?.end;
 const timezone=fields.start?.timeZone??zone;
 const guests=fields.attendees??current?.attendees;
 const rules=fields.recurrence??current?.recurrence_rules;
 const labels={create:"Review your event",update:"Review your changes",delete:"Review event deletion",rsvp:"Review your response"};
 const notification=preview.guest_notifications==="none"?"Guest notifications are off.":preview.guest_notifications==="externalOnly"?"Guests outside Google Calendar will be notified.":"Guests will be notified.";
 return <section className="cal-action-preview">
  <h3>{labels[preview.action]}</h3>
  <p className="cal-preview-intro">Check the details below before you confirm.</p>
  <div className="cal-preview-event"><span className="cal-preview-event-icon"><CalendarDays size={21}/></span><div><strong>{fields.summary??current?.title??"Calendar event"}</strong><span>{calendarId==="primary"?"Primary calendar":calendarId}</span></div></div>
  <dl className="cal-preview-facts">
   <div><dt>Starts</dt><dd>{dateLabel(start,timezone)}</dd></div>
   <div><dt>Ends</dt><dd>{dateLabel(end,timezone)}{start?.length===10&&<small>All day · End date is exclusive</small>}</dd></div>
   {start?.length!==10&&<div><dt>Timezone</dt><dd>{timezone}</dd></div>}
   {(fields.location!==undefined||current?.location)&&<div><dt><MapPin size={14}/>Location</dt><dd>{(fields.location??current?.location)||"No location"}</dd></div>}
   {(fields.description!==undefined||current?.description)&&<div><dt>Description</dt><dd>{(fields.description??current?.description)||"No description"}</dd></div>}
   {guests&&<div><dt><Users size={14}/>Guests</dt><dd>{guests.length?guests.map(g=>g.email).join(", "):"No guests"}</dd></div>}
   {rules&&<div><dt>Repeats</dt><dd>{rules.length?rules.map(repeatLabel).join("\n"):"Does not repeat"}</dd></div>}
   {preview.recurring_scope&&current?.recurring&&<div><dt>Applies to</dt><dd>{preview.recurring_scope}</dd></div>}
   {fields.reminders&&<div><dt>Reminders</dt><dd>{fields.reminders.useDefault?"Calendar default":fields.reminders.overrides?.map(r=>(r.method==="email"?"Email":"Notification")+" "+r.minutes+" minutes before").join(", ")||"No reminders"}</dd></div>}
   {preview.create_meet&&<div><dt><Video size={14}/>Google Meet</dt><dd>A meeting link will be added</dd></div>}
   {preview.response&&<div><dt>Your response</dt><dd>{{accepted:"Accept",declined:"Decline",tentative:"Maybe"}[preview.response]??preview.response}</dd></div>}
  </dl>
  <p className="cal-preview-notice">{preview.action==="delete"?"This event will be removed from your calendar. ":""}{notification}</p>
  <div className="cal-modal-actions"><button type="button" className="cal-button" disabled={busy} onClick={onConfirm}><Check size={16}/>Confirm {preview.action}</button><button type="button" className="cal-button cal-secondary" disabled={busy} onClick={onBack}><ArrowLeft size={15}/>Back</button></div>
 </section>;
}
