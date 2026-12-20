"use client";
import {useEffect,useRef,useState} from "react";
import type {CalendarEvent} from "@/connectors/google/calendar";
import {Temporal} from "@js-temporal/polyfill";
export function CalendarEditor({event,calendarId,zone,onClose,onSaved}:{event?:CalendarEvent;calendarId:string;zone:string;onClose:()=>void;onSaved:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[preview,setPreview]=useState<{action_id:string;action:string;changes?:Record<string,unknown>;current?:CalendarEvent;guest_notifications?:string}|null>(null);
 const initial=(v:string|null|undefined)=>v?v.length===10?v+"T09:00":Temporal.Instant.from(v).toZonedDateTimeISO(zone).toPlainDateTime().toString().slice(0,16):"";
 const [allDay,setAllDay]=useState(event?.all_day??false);
 useEffect(()=>{const element=ref.current;element?.showModal();return()=>element?.close();},[]);
 async function post(operation:string,input:unknown){
  const response=await fetch("/api/calendar",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({operation,input})});
  const data=await response.json();if(!response.ok)throw Error(data.error);return data;
 }
 async function prepare(form:HTMLFormElement,action:string){
  setBusy(true);setError("");
  try{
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
 return <dialog ref={ref} className="cal-modal cal-editor" onCancel={onClose} onClick={e=>{if(e.target===e.currentTarget){const b=e.currentTarget.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)onClose();}}}>
 <div className="cal-modal-top"><h2>{event?"Manage event":"New event or meeting"}</h2><button onClick={onClose} aria-label="Close editor">×</button></div>
 {preview?<div><h3>Confirm {preview.action}</h3><p>Calendar {calendarId}. Guest notifications will be sent. {event?.recurring?"Check whether you selected an occurrence or the series.":""}</p>{preview.current&&<p>{preview.current.title} · {preview.current.start} — {preview.current.end}</p>}<dl>{Object.entries(preview.changes??{}).map(([key,value])=><div key={key}><dt>{key.replaceAll("_"," ")}</dt><dd style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{typeof value==="string"?value:JSON.stringify(value,null,2)}</dd></div>)}</dl><button className="cal-button" disabled={busy} onClick={async()=>{
  setBusy(true);try{await post("execute",{action_id:preview.action_id,confirmed:true});onSaved();}catch(e){setError(e instanceof Error?e.message:"Could not complete event.");}finally{setBusy(false);}
 }}>Confirm {preview.action}</button><button className="cal-button cal-secondary" disabled={busy} onClick={()=>setPreview(null)}>Back</button></div>:null}
 <form hidden={!!preview} onSubmit={e=>{e.preventDefault();void prepare(e.currentTarget,event?"update":"create");}}>
 <label>Title<input name="summary" required defaultValue={event?.title}/></label>
 <label><input type="checkbox" checked={allDay} onChange={e=>setAllDay(e.target.checked)}/> All day</label>
 <p>{allDay?"End date is exclusive.":"Times are in "+zone+"."}</p>
 <label>Start<input key={"start"+allDay} name="start" type={allDay?"date":"datetime-local"} required defaultValue={allDay?event?.start?.slice(0,10):initial(event?.start)}/></label>
 <label>End<input key={"end"+allDay} name="end" type={allDay?"date":"datetime-local"} required defaultValue={allDay?event?.end?.slice(0,10):initial(event?.end)}/></label>
 <label>Description<textarea name="description" defaultValue={event?.description}/></label>
 <label>Location<input name="location" defaultValue={event?.location}/></label>
 <label>Guest emails, separated by commas<input name="guests" defaultValue={event?.attendees.map(a=>a.email).join(", ")}/></label>
 <label>Repeat rules, optional<textarea name="recurrence" placeholder="RRULE:FREQ=WEEKLY;COUNT=10" defaultValue={event?.recurrence_rules?.join("\n")}/></label>
 <label>Reminder in minutes{event?" (leave empty to keep existing reminders)":""}<input type="number" name="reminder" min="0" max="40320" defaultValue={event?"":30}/></label>
 <label><input type="checkbox" name="meet"/> Add a Google Meet link</label>
 <div className="cal-modal-actions"><button className="cal-button" disabled={busy}>Review {event?"changes":"event"}</button>{event&&<button type="button" className="cal-button cal-secondary" disabled={busy} onClick={e=>void prepare(e.currentTarget.form!,"delete")}>Delete event</button>}</div>
 {event&&<label>Your invitation response<select name="response" defaultValue="accepted"><option value="accepted">Accept</option><option value="tentative">Maybe</option><option value="declined">Decline</option></select><button type="button" className="cal-button cal-secondary" disabled={busy} onClick={e=>void prepare(e.currentTarget.form!,"rsvp")}>Review response</button></label>}
 </form>{busy&&<p role="status">Working…</p>}{error&&<p role="alert" className="cal-error">{error}</p>}
 </dialog>;
}
