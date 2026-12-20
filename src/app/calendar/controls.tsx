"use client";
import {useEffect,useRef,useState,useId} from "react";
import {createPortal} from "react-dom";
import {CalendarDays,ChevronDown,ChevronLeft,ChevronRight,Check,Clock,CheckCircle2,HelpCircle,CircleX} from "lucide-react";
import type {CalendarSummary} from "@/connectors/google/calendar";

function usePanel(width:number,height=280,align:"start"|"end"="start"){
 const trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null);
 const [position,setPosition]=useState<{left:number;top?:number;bottom?:number;width:number;maxHeight:number}|null>(null);
 const id=useId();
 const [host,setHost]=useState<HTMLElement|null>(null);
 function close(restore=false){setPosition(null);if(restore)trigger.current?.focus();}
 function open(){
  if(position){close();return;}
  setHost(trigger.current?.closest("dialog")??document.body);
  const box=trigger.current!.getBoundingClientRect(),w=Math.min(width,innerWidth-24);
  const above=innerHeight-box.bottom<height+16&&box.top>height+16;
  const left=align==="end"?box.right-w:box.left;
  setPosition({
   left:Math.max(12,Math.min(left,innerWidth-w-12)),
   ...(above?{bottom:innerHeight-box.top+6}:{top:box.bottom+6}),
   width:w,maxHeight:Math.min(height,above?box.top-18:innerHeight-box.bottom-18),
  });
 }
 useEffect(()=>{
  if(!position)return;
  function outside(e:PointerEvent){if(!panel.current?.contains(e.target as Node)&&!trigger.current?.contains(e.target as Node))close();}
  function escape(e:KeyboardEvent){if(e.key==="Escape"){e.preventDefault();close(true);}}
  function resize(){close();}
  function scroll(e:Event){if(!panel.current?.contains(e.target as Node))close();}
  document.addEventListener("pointerdown",outside);
  document.addEventListener("keydown",escape);
  window.addEventListener("resize",resize);
  document.addEventListener("scroll",scroll,true);
  panel.current?.querySelector<HTMLElement>('[aria-selected="true"],[aria-pressed="true"],button')?.focus();
  return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);window.removeEventListener("resize",resize);document.removeEventListener("scroll",scroll,true);};
 },[position]);
 return {trigger,panel,position,id,open,close,host};
}

export function CalendarSelect({items,value,onChange}:{items:CalendarSummary[];value:string;onChange:(value:string)=>void}){
 const {trigger,panel,position,id,open,close,host}=usePanel(430),selected=items.find(c=>c.id===value);
 return <div className="cal-select-field"><span id={id+"-label"}>Calendar</span>
  <button ref={trigger} type="button" className="cal-picker-trigger" aria-labelledby={id+"-label"} aria-haspopup="listbox" aria-expanded={!!position} aria-controls={id} onClick={open} onKeyDown={e=>{if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();open();}}}>
   <CalendarDays size={16}/><span>{selected?.name??"Primary calendar"}{selected?.primary?" (Primary)":""}</span><ChevronDown size={16}/>
  </button>
  {position&&createPortal(<div ref={panel} id={id} role="listbox" aria-label="Calendars" className="cal-picker-panel cal-calendar-options" style={position} onKeyDown={e=>{
   const options=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]'));
   const index=options.indexOf(document.activeElement as HTMLButtonElement);
   if(["ArrowDown","ArrowUp","Home","End"].includes(e.key)){e.preventDefault();options[e.key==="Home"?0:e.key==="End"?options.length-1:(index+(e.key==="ArrowDown"?1:-1)+options.length)%options.length]?.focus();}
   if(e.key==="Tab")close();
  }}>{items.map(item=><button key={item.id} type="button" role="option" aria-selected={item.id===value} onClick={()=>{onChange(item.id);close(true);}}>
   <span className="cal-option-color" style={{background:item.color??"#426b46"}}/><span>{item.name}{item.primary&&<small>Primary calendar</small>}</span>{item.id===value&&<Check size={16}/>}
  </button>)}</div>,host!)}
 </div>;
}

function iso(date:Date){return [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");}
export function CalendarResponsePicker(){
 const [value,setValue]=useState("accepted");
 const {trigger,panel,position,id,open,close,host}=usePanel(320,190);
 const choices=[{value:"accepted",label:"Accept",icon:CheckCircle2},{value:"tentative",label:"Maybe",icon:HelpCircle},{value:"declined",label:"Decline",icon:CircleX}];
 const selected=choices.find(choice=>choice.value===value)!;
 const Icon=selected.icon;
 return <div className="cal-response-field"><span id={id+"-label"}>Your invitation response</span>
  <input type="hidden" name="response" value={value}/>
  <button ref={trigger} type="button" className="cal-picker-trigger" aria-labelledby={id+"-label"} aria-haspopup="listbox" aria-expanded={!!position} aria-controls={id} onClick={open} onKeyDown={e=>{if(e.key==="ArrowDown"){e.preventDefault();open();}}}>
   <Icon size={17}/><span>{selected.label}</span><ChevronDown size={16}/>
  </button>
  {position&&createPortal(<div ref={panel} id={id} role="listbox" aria-label="Invitation responses" className="cal-picker-panel cal-calendar-options cal-response-options" style={position} onKeyDown={e=>{
   const buttons=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]'));
   const index=buttons.indexOf(document.activeElement as HTMLButtonElement);
   if(["ArrowDown","ArrowUp","Home","End"].includes(e.key)){e.preventDefault();buttons[e.key==="Home"?0:e.key==="End"?buttons.length-1:(index+(e.key==="ArrowDown"?1:-1)+buttons.length)%buttons.length]?.focus();}
  }}>{choices.map(({value:response,label,icon:ChoiceIcon})=><button key={response} type="button" role="option" aria-selected={response===value} onClick={()=>{setValue(response);close(true);}}><ChoiceIcon size={17}/><span>{label}</span>{response===value&&<Check size={16}/>}</button>)}</div>,host!)}
 </div>;
}
export function CalendarTimePicker({value,onChange,label}:{value:string;onChange:(value:string)=>void;label:string}){
 const {trigger,panel,position,id,open,close,host}=usePanel(190,240,"end");
 const slots=Array.from(new Set([...Array.from({length:96},(_,i)=>String(Math.floor(i/4)).padStart(2,"0")+":"+String(i%4*15).padStart(2,"0")),value].filter(Boolean))).sort();
 function display(time:string){const [h,m]=time.split(":").map(Number);return (h%12||12)+":"+String(m).padStart(2,"0")+(h>=12?" PM":" AM");}
 return <div className="cal-time-field"><button type="button" ref={trigger} className="cal-picker-trigger" aria-label={label} aria-haspopup="listbox" aria-expanded={!!position} aria-controls={id} onClick={open}><span>{value?display(value):"Select time"}</span><Clock size={16}/></button>
 {position&&createPortal(<div ref={panel} id={id} role="listbox" aria-label={label+" slots"} className="cal-picker-panel cal-calendar-options cal-time-options" style={position} onKeyDown={e=>{
  const options=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]')),index=options.indexOf(document.activeElement as HTMLButtonElement);
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();options[(index+(e.key==="ArrowDown"?1:-1)+options.length)%options.length]?.focus();}
 }}>{slots.map(time=><button type="button" key={time} role="option" aria-selected={time===value} onClick={()=>{onChange(time);close(true);}}><span>{display(time)}</span>{time===value&&<Check size={15}/>}</button>)}</div>,host!)}
 </div>;
}
export function CalendarDatePicker({value,zone,onChange,label="Choose date"}:{value:string;zone:string;onChange:(value:string)=>void;label?:string}){
 const {trigger,panel,position,id,open:openPanel,close,host}=usePanel(310,354,"end"),[month,setMonth]=useState(new Date(2000,0,1)),[today,setToday]=useState("");
 function open(){
  const now=new Date(),parts=new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
  const date=["year","month","day"].map(type=>parts.find(p=>p.type===type)!.value).join("-");
  setToday(date);
  const chosen=new Date((value||date)+"T12:00:00");
  setMonth(new Date(chosen.getFullYear(),chosen.getMonth(),1));openPanel();
 }
 const first=new Date(month.getFullYear(),month.getMonth(),1);
 const days=Array.from({length:42},(_,i)=>new Date(first.getFullYear(),first.getMonth(),i-first.getDay()+1));
 const heading=new Intl.DateTimeFormat("en-US",{month:"long",year:"numeric"}).format(month);
 function choose(v:string){onChange(v);close(true);}
 return <div className="cal-date-field"><span>{label}</span><button ref={trigger} className="cal-picker-trigger" type="button" aria-label={label} aria-haspopup="dialog" aria-expanded={!!position} aria-controls={id} onClick={open}>
  <span>{value?new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"short",year:"numeric"}).format(new Date(value+"T12:00:00")):"Select date"}</span><CalendarDays size={16}/>
 </button>
 {position&&createPortal(<div ref={panel} id={id} role="dialog" aria-label="Choose a date" className="cal-picker-panel cal-date-picker" style={position}>
  <div className="cal-picker-month"><strong aria-live="polite">{heading}</strong><button type="button" aria-label="Previous month" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))}><ChevronLeft size={17}/></button><button type="button" aria-label="Next month" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))}><ChevronRight size={17}/></button></div>
  <div className="cal-picker-week" aria-hidden="true">{["Su","Mo","Tu","We","Th","Fr","Sa"].map(d=><span key={d}>{d}</span>)}</div>
  <div className="cal-picker-days" onKeyDown={e=>{
   const offset=e.key==="ArrowLeft"?-1:e.key==="ArrowRight"?1:e.key==="ArrowUp"?-7:e.key==="ArrowDown"?7:0;
   if(!offset)return;const buttons=Array.from(e.currentTarget.querySelectorAll("button"));const next=buttons.indexOf(document.activeElement as HTMLButtonElement)+offset;
   if(buttons[next]){e.preventDefault();buttons[next].focus();}
  }}>{days.map(day=>{const key=iso(day);return <button key={key} type="button" aria-label={key} aria-pressed={key===value} aria-current={key===today?"date":undefined} className={day.getMonth()!==month.getMonth()?"outside-month":""} onClick={()=>choose(key)}>{day.getDate()}</button>;})}</div>
  <div className="cal-picker-footer"><button type="button" onClick={()=>choose("")}>Clear</button><button type="button" onClick={()=>choose(today)}>Today</button></div>
 </div>,host!)}
 </div>;
}
