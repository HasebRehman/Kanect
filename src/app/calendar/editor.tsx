"use client";
import {useEffect,useRef,useState} from "react";
import type {CalendarEvent} from "@/connectors/google/calendar";
import {CalendarDatePicker,CalendarTimePicker,CalendarResponsePicker} from "./controls";
import {Temporal} from "@js-temporal/polyfill";
import {CalendarActionPreview,type CalendarPreview} from "./action-preview";
import {X} from "lucide-react";
export function CalendarEditor({event,calendarId,zone,onClose,onSaved}:{event?:CalendarEvent;calendarId:string;zone:string;onClose:()=>void;onSaved:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[preview,setPreview]=useState<CalendarPreview|null>(null);
 const initial=(v:string|null|undefined)=>v?v.length===10?v+"T09:00":Temporal.Instant.from(v).toZonedDateTimeISO(zone).toPlainDateTime().toString().slice(0,16):"";
 const [startDate,setStartDate]=useState(()=>initial(event?.start).slice(0,10));
 const [endDate,setEndDate]=useState(()=>initial(event?.end).slice(0,10));
 const [startTime,setStartTime]=useState(()=>initial(event?.start).slice(11)||"09:00");
 const [endTime,setEndTime]=useState(()=>initial(event?.end).slice(11)||"10:00");
 const [allDay,setAllDay]=useState(event?.all_day??false);
 useEffect(()=>{const element=ref.current;element?.showModal();return()=>element?.close();},[]);
 async function post(operation:string,input:unknown){
  const response=await fetch("/api/calendar",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({operation,input})});
  const data=await response.json();if(!response.ok)throw Error(data.error);return data;
 }
 async function prepare(form:HTMLFormElement,action:string){
  setBusy(true);setError("");
  try{
   if((action==="create"||action==="update")&&(!startDate||!endDate))throw Error("Choose a start and end date.");
   const f=new FormData(form),time=(key:string)=>allDay?{date:String(f.get(key))}:{dateTime:Temporal.PlainDateTime.from(String(f.get(key))).toZonedDateTime(zone,{disambiguation:"reject"}).toInstant().toString(),timeZone:zone};
   const input={action,calendar_id:calendarId,event_id:event?.id,request_id:crypto.randomUUID(),send_updates:"all",
    ...(action==="delete"||action==="rsvp"?{response:action==="rsvp"?f.get("response"):undefined}:{fields:{
     summary:f.get("summary"),...(!event||f.get("description")!==event.description?{description:f.get("description")}:{}) ,location:f.get("location"),start:time("start"),end:time("end"),
     ...(!event||String(f.get("guests"))!==event.attendees.map(a=>a.email).join(", ")?{attendees:String(f.get("guests")).split(",").map(s=>s.trim()).filter(Boolean).map(email=>({email}))}:{}),
     ...(event?.recurring&&!event.recurrence_rules?.length?{}:{recurrence:String(f.get("recurrence")).trim()?String(f.get("recurrence")).trim().split("\n").map(s=>s.trim()):[]}),
     ...(String(f.get("reminder"))?{reminders:{useDefault:false,overrides:[{method:"popup",minutes:Number(f.get("reminder"))}]}}:{})
    },create_meet:f.get("meet")==="on"})};
   const result=await post("prepare",input);setPreview(result);
  }catch(e){setError(e instanceof Error?e.message:"Could not prepare event.");}finally{setBusy(false);}
 }
 return <dialog ref={ref} className="cal-modal cal-editor" aria-labelledby="calendar-editor-title" onCancel={onClose} onClick={e=>{if(e.target===e.currentTarget){const b=e.currentTarget.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)onClose();}}}>
 <div className="cal-modal-top"><h2 id="calendar-editor-title">{event?"Manage event":"New event or meeting"}</h2><button type="button" onClick={onClose} aria-label="Close editor"><X size={24} strokeWidth={1.8}/></button></div>
 {preview&&<CalendarActionPreview preview={preview} calendarId={calendarId} zone={zone} busy={busy} onBack={()=>setPreview(null)} onConfirm={async()=>{
  setBusy(true);try{await post("execute",{action_id:preview.action_id,confirmed:true});onSaved();}catch(e){setError(e instanceof Error?e.message:"Could not complete event.");}finally{setBusy(false);}
 }}/>}

 <form hidden={!!preview} onSubmit={e=>{e.preventDefault();void prepare(e.currentTarget,event?"update":"create");}}>
 <label>Title<input name="summary" placeholder="Give your event a name" required defaultValue={event?.title}/></label>
 <div className="cal-editor-schedule">
 <div className="cal-editor-schedule-top"><label className="cal-editor-checkbox"><input type="checkbox" checked={allDay} onChange={e=>setAllDay(e.target.checked)}/> All day</label><span className="cal-editor-timezone">{zone}</span></div>
 <div className="cal-editor-dates">
 <div className="cal-editor-date-group"><span>Start</span><CalendarDatePicker value={startDate} zone={zone} label="Start date" onChange={setStartDate}/>{!allDay&&<CalendarTimePicker value={startTime} label="Start time" onChange={setStartTime}/>}<input type="hidden" name="start" value={allDay?startDate:startDate+"T"+startTime}/></div>
 <div className="cal-editor-date-group"><span>End</span><CalendarDatePicker value={endDate} zone={zone} label="End date" onChange={setEndDate}/>{!allDay&&<CalendarTimePicker value={endTime} label="End time" onChange={setEndTime}/>}<input type="hidden" name="end" value={allDay?endDate:endDate+"T"+endTime}/></div>
 </div>
 {allDay&&<p className="cal-editor-help">The event ends at the start of the end date.</p>}
 </div>
 <label>Description<textarea name="description" placeholder="Add an agenda or a few details" defaultValue={event?.description}/></label>
 <label>Location<input name="location" placeholder="Add a place or meeting address" defaultValue={event?.location}/></label>
 <label>Guests<input name="guests" placeholder="alex@example.com, sam@example.com" aria-describedby="calendar-guests-help" defaultValue={event?.attendees.map(a=>a.email).join(", ")}/></label>
 <p id="calendar-guests-help" className="cal-editor-help">Separate email addresses with commas.</p>
 <label>Repeat rules, optional<textarea name="recurrence" placeholder="RRULE:FREQ=WEEKLY;COUNT=10" defaultValue={event?.recurrence_rules?.join("\n")}/></label>
 <label>Reminder in minutes{event?" (leave empty to keep existing reminders)":""}<input type="number" name="reminder" min="0" max="40320" defaultValue={event?"":30}/></label>
 <label className="cal-editor-checkbox cal-editor-meet"><input type="checkbox" name="meet"/> Add a Google Meet link</label>
 <div className="cal-modal-actions"><button className="cal-button" disabled={busy}>Review {event?"changes":"event"}</button>{event&&<button type="button" className="cal-button cal-secondary" disabled={busy} onClick={e=>void prepare(e.currentTarget.form!,"delete")}>Delete event</button>}</div>
 {event&&<section className="cal-editor-response"><CalendarResponsePicker/><button type="button" className="cal-button cal-secondary" disabled={busy} onClick={e=>void prepare(e.currentTarget.form!,"rsvp")}>Review response</button></section>}
 </form>{busy&&<p className="cal-editor-progress" role="status">Working…</p>}{error&&<p role="alert" className="cal-error">{error}</p>}
 </dialog>;
}
