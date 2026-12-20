"use client";
import {CalendarSelect,CalendarDatePicker} from "./controls";
import {CalendarEditor} from "./editor";
import {useEffect,useRef,useState,type ReactNode} from "react";
import Link from "next/link";
import {ArrowUpRight,CalendarDays,Clock,MapPin,RefreshCw,X,Users,Video,Repeat2,PenLine} from "lucide-react";
import type {CalendarEvent,CalendarSummary} from "@/connectors/google/calendar";
type EventPage={events:CalendarEvent[];next_page_token:string|null};
async function request<T>(params:Record<string,string>,signal?:AbortSignal):Promise<T>{
 const response=await fetch(`/api/calendar?${new URLSearchParams(params)}`,{credentials:"same-origin",cache:"no-store",signal});
 const data=await response.json();if(!response.ok)throw Error(data.error||"Calendar could not load.");return data;
}
function dayLabel(value:string,zone:string,allDay=false){return new Intl.DateTimeFormat("en-US",{weekday:"long",month:"long",day:"numeric",year:"numeric",timeZone:allDay?"UTC":zone}).format(new Date(allDay?`${value}T12:00:00Z`:value));}
function timeLabel(event:CalendarEvent,zone:string){if(event.all_day)return "All day";const f=new Intl.DateTimeFormat("en-US",{hour:"numeric",minute:"2-digit",timeZone:zone});return event.start?`${f.format(new Date(event.start))}${event.end?` – ${f.format(new Date(event.end))}`:""}`:"Time unavailable";}
function EventDetails({item,calendarId,zone,onClose,onEdit}:{item:CalendarEvent;calendarId:string;zone:string;onClose:()=>void;onEdit:(event:CalendarEvent)=>void}){
 const dialog=useRef<HTMLDialogElement>(null);const [event,setEvent]=useState(item);const [busy,setBusy]=useState(true);const [error,setError]=useState("");
 useEffect(()=>{const element=dialog.current;const overflow=document.body.style.overflow;document.body.style.overflow="hidden";element?.showModal();return()=>{element?.close();document.body.style.overflow=overflow;};},[]);
 useEffect(()=>{const controller=new AbortController();void request<{event:CalendarEvent}>({action:"event",calendar_id:calendarId,event_id:item.id},controller.signal).then(data=>{if(!controller.signal.aborted)setEvent(data.event);}).catch(e=>{if(!controller.signal.aborted)setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setBusy(false);});return()=>controller.abort();},[calendarId,item.id]);
 return <dialog ref={dialog} className="cal-modal cal-event-details" aria-labelledby="event-title" onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget){const b=e.currentTarget.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)onClose();}}}>
  <div className="cal-modal-top"><span className="cal-detail-eyebrow"><CalendarDays size={16}/>EVENT DETAILS</span><button type="button" aria-label="Close event" onClick={onClose}><X size={23} strokeWidth={1.8}/></button></div>
  <h2 id="event-title">{event.title}</h2>
  <div className="cal-detail-schedule">
  {event.start&&<div className="cal-detail-schedule-row"><span className="cal-detail-symbol"><CalendarDays size={18}/></span><div><small>Date</small><p>{dayLabel(event.start,zone,event.all_day)}</p></div></div>}
  <div className="cal-detail-schedule-row"><span className="cal-detail-symbol"><Clock size={18}/></span><div><small>Time</small><p>{timeLabel(event,zone)}</p>{!event.all_day&&<small>{zone}</small>}</div></div>
  {event.end&&event.start&&event.end.slice(0,10)!==event.start.slice(0,10)&&<p className="cal-detail-note">{event.all_day?`Ends before ${dayLabel(event.end,zone,true)} (all-day end date is exclusive)`:`Ends ${dayLabel(event.end,zone)} at ${new Intl.DateTimeFormat("en-US",{timeZone:zone,hour:"numeric",minute:"2-digit"}).format(new Date(event.end))}`}</p>}
  </div>
  {busy?<p role="status">Loading event details…</p>:error?<p role="alert" className="cal-error">{error}</p>:<>
   {event.status==="cancelled"&&<p className="cal-error">This event was cancelled.</p>}
   {event.location&&<p className="cal-detail-line"><MapPin size={18}/>{event.location}</p>}
   {event.recurring&&<p className="cal-detail-line"><Repeat2 size={18}/>Part of a recurring event</p>}
   {event.description&&<div className="cal-description">{event.description}</div>}
   {event.organizer&&<div className="cal-detail-section cal-detail-organizer"><span className="cal-organizer-avatar" aria-hidden="true">{(event.organizer.name||event.organizer.email).slice(0,1).toUpperCase()}</span><div><h3>Organizer</h3><p>{event.organizer.name||event.organizer.email}</p>{event.organizer.name&&<small>{event.organizer.email}</small>}</div></div>}
   {!!event.attendees.length&&<div className="cal-detail-section"><h3><Users size={16}/>Guests</h3><ul>{event.attendees.map((guest,index)=><li key={`${guest.email}-${index}`}><span>{guest.name||guest.email}{guest.name&&<small>{guest.email}</small>}</span><small>{guest.status.replaceAll(/([A-Z])/g," $1")}</small></li>)}</ul></div>}
   <div className="cal-modal-actions"><button type="button" className="cal-button" onClick={()=>onEdit(event)}><PenLine size={15}/>Edit or delete</button>{event.meet_url&&<a className="cal-button" href={event.meet_url} target="_blank" rel="noopener noreferrer"><Video size={16}/>Join meeting</a>}{event.google_url&&<a className="cal-button cal-secondary" href={event.google_url} target="_blank" rel="noopener noreferrer">Open in Google Calendar<ArrowUpRight size={16}/></a>}</div>
  </>}
 </dialog>;
}
export function CalendarView({header}:{header:ReactNode}){
 const [calendars,setCalendars]=useState<CalendarSummary[]>([]);const [calendarId,setCalendarId]=useState("primary");const [zone,setZone]=useState("UTC");
 const [ready,setReady]=useState(false);const [period,setPeriod]=useState("upcoming");const [date,setDate]=useState("");const [events,setEvents]=useState<CalendarEvent[]>([]);
 const [next,setNext]=useState<string|null>(null);const [loading,setLoading]=useState(true);const [more,setMore]=useState(false);const [error,setError]=useState("");const [reload,setReload]=useState(0);const [selected,setSelected]=useState<CalendarEvent|null>(null);
 const [editing,setEditing]=useState<CalendarEvent|true|null>(null);
 const opener=useRef<HTMLElement|null>(null);const requestVersion=useRef(0);
 useEffect(()=>{if(ready)return;const controller=new AbortController();void request<{calendars:CalendarSummary[]}>({action:"calendars"},controller.signal).then(data=>{if(controller.signal.aborted)return;setCalendars(data.calendars);const first=data.calendars.find(c=>c.primary)??data.calendars[0];setCalendarId(first?.id??"primary");setZone(first?.timezone??Intl.DateTimeFormat().resolvedOptions().timeZone);setReady(true);}).catch(e=>{if(!controller.signal.aborted){setError(e.message);setLoading(false);}});return()=>controller.abort();},[reload,ready]);
 useEffect(()=>{
  if(!ready)return;const controller=new AbortController();const version=++requestVersion.current;
  void request<EventPage>({action:"events",calendar_id:calendarId,timezone:zone,period,...(date?{date}:{})},controller.signal).then(data=>{if(!controller.signal.aborted&&version===requestVersion.current){setEvents(data.events);setNext(data.next_page_token);setError("");}}).catch(e=>{if(!controller.signal.aborted)setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return()=>{controller.abort();};
 },[calendarId,zone,period,date,ready,reload]);
 function reset(){++requestVersion.current;setLoading(true);setMore(false);setEvents([]);setNext(null);setError("");setSelected(null);}
 function close(){setSelected(null);requestAnimationFrame(()=>opener.current?.focus());}
 async function loadMore(){if(!next||more)return;setMore(true);const version=requestVersion.current;try{const data=await request<EventPage>({action:"events",calendar_id:calendarId,timezone:zone,period,...(date?{date}:{}),page_token:next});if(version===requestVersion.current){setEvents(old=>[...old,...data.events.filter(e=>!old.some(item=>item.id===e.id))]);setNext(data.next_page_token);setError("");}}catch(e){if(version===requestVersion.current)setError(e instanceof Error?e.message:"Could not load more events.");}finally{setMore(false);}}
 return <div className="cal-app"><div className="cal-shell">{header}<main>
  <section className="cal-heading"><div><span className="cal-eyebrow">A LITTLE MORE IN SYNC</span><h1>Your day, together<span>.</span></h1><p>See what is coming up, and make room for what matters.</p></div><button className="cal-button" disabled={!ready} onClick={()=>setEditing(true)}>New event or meeting</button></section>
  <section className="cal-panel" aria-label="Your calendar"><div className="cal-controls"><CalendarSelect items={calendars} value={calendarId} onChange={value=>{reset();setCalendarId(value);setZone(calendars.find(c=>c.id===value)?.timezone??zone);}}/><span className="cal-timezone"><Clock size={14}/>{zone}</span><button className="cal-button cal-secondary" disabled={loading||more} onClick={()=>{reset();setReload(n=>n+1);}}><RefreshCw size={15}/>Refresh</button></div>
  <div className="cal-filter-row"><div className="cal-tabs">{[{id:"today",name:"Today"},{id:"upcoming",name:"Next 30 days"}].map(tab=><button key={tab.id} aria-pressed={period===tab.id} onClick={()=>{if(period===tab.id&&!date)return;reset();setDate("");setPeriod(tab.id);}}>{tab.name}</button>)}</div><CalendarDatePicker value={date} zone={zone} onChange={value=>{reset();setDate(value);setPeriod(value?"date":"today");}}/></div>
  {loading?<div className="cal-empty" role="status"><CalendarDays size={34}/><p>Loading your events…</p></div>:<>
   {error&&<div className="cal-error" role="alert"><p>{error}</p><div><button onClick={()=>{reset();setReload(n=>n+1);}}>Try again</button><Link href="/login?return_to=%2Fcalendar">Sign in</Link><a href="/api/connect/google?service=calendar&return_to=%2Fcalendar">Reconnect Calendar</a></div></div>}
   {!error&&!events.length&&<div className="cal-empty"><CalendarDays size={36}/><h2>A little room in your day.</h2><p>No events in this calendar for the selected dates.</p></div>}
   {!!events.length&&<ul className="cal-events" aria-label="Events">{events.map((event,index)=>{const day=event.start?dayLabel(event.start,zone,event.all_day):"Date unavailable";const previous=events[index-1];const showDay=!previous||!previous.start||day!==dayLabel(previous.start,zone,previous.all_day);return <li key={event.id}>{showDay&&<h2 className="cal-day-heading">{day}</h2>}<button className="cal-event" onClick={e=>{opener.current=e.currentTarget;setSelected(event);}}><span className="cal-event-mark"><CalendarDays size={21}/></span><span className="cal-event-main"><strong>{event.title}</strong><span>{timeLabel(event,zone)}{event.location?` · ${event.location}`:""}</span></span>{event.recurring&&<Repeat2 size={16} aria-label="Recurring event"/>}<ArrowUpRight size={17}/></button></li>;})}</ul>}
   <div className="cal-list-footer"><span>{events.length} events loaded{next?" · More available":""}</span>{next&&<button className="cal-button cal-secondary" disabled={more} onClick={()=>void loadMore()}>{more?"Loading…":"Load more"}</button>}</div>
  </>}
  </section>
 </main></div>{editing&&<CalendarEditor calendarId={calendarId} zone={zone} event={editing===true?undefined:editing} onClose={()=>setEditing(null)} onSaved={()=>{setEditing(null);reset();setReload(n=>n+1);}}/>}{selected&&<EventDetails key={`${calendarId}-${selected.id}`} item={selected} calendarId={calendarId} zone={zone} onClose={close} onEdit={event=>{setSelected(null);setEditing(event);}}/>}</div>;
}
