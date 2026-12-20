import Image from "next/image";
import type {ReactNode} from "react";
import {ArrowUpRight,CalendarDays,Clock,Settings2,X,CircleAlert} from "lucide-react";
import type {GmailConnectionStatus} from "./card";
export function CalendarCard({status,disconnectControl}:{status:GmailConnectionStatus;disconnectControl?:ReactNode}){
 const connected=status==="connected";
 const settings=connected||status==="reconnect";
 return <article className="dash-gmail-card" aria-labelledby="calendar-heading">
  <div className="dash-card-top"><div className="dash-app-identity"><span className="dash-gmail-logo"><Image src="/brand/calendar-official.png" alt="" width={28} height={28} unoptimized/></span><div><h3 id="calendar-heading">Google Calendar</h3><p>Your schedule, a little closer.</p></div></div><span className={`dash-status ${connected?"is-connected":status==="reconnect"?"needs-attention":""}`}>{connected?"Connected":status==="reconnect"?"Reconnect needed":status==="unavailable"?"Unavailable":"Not connected"}</span></div>
  <div className="dash-gmail-description"><h4>Your day, together.</h4><p>{connected?"See today?s plans and upcoming events, with details in one place.":"Connect your Google Calendar to get ready to manage your schedule in Kanect and through your AI."}</p></div>
  <div className="dash-capabilities"><span><CalendarDays size={13}/>Calendar connection</span><span><Clock size={13}/>Today & upcoming events</span></div>
  {status==="unavailable"?<div className="dash-inline-warning" role="alert"><CircleAlert size={16}/><p>We could not check Calendar. Refresh to try again.</p></div>:<div className="dash-gmail-actions"><a href={connected?"/calendar":"/api/connect/google?service=calendar"} className="dash-button dash-button-primary">{connected?"Open Calendar":status==="reconnect"?"Reconnect Calendar":"Connect Calendar"}<ArrowUpRight size={15}/></a>{settings&&<button type="button" className="dash-button dash-button-primary" aria-haspopup="dialog" {...{commandfor:"calendar-connection-dialog",command:"show-modal"}}>Connection settings<Settings2 size={15}/></button>}</div>}
  {settings&&<dialog id="calendar-connection-dialog" className="dash-settings-modal" aria-labelledby="calendar-settings-title" {...{closedby:"any"}}>
   <header className="dash-settings-heading"><span className="dash-settings-icon"><CalendarDays size={23}/></span><button className="dash-settings-close" aria-label="Close Calendar settings" {...{commandfor:"calendar-connection-dialog",command:"close"}}><X size={20}/></button></header>
   <span className="dash-eyebrow">YOUR CALENDAR CONNECTION</span><h2 id="calendar-settings-title">Connection settings</h2><p>Manage your Google Calendar connection.</p>
   <div className="dash-settings-permissions"><div><span>Connection</span><strong>{connected?"Connected":"Reconnect needed"}</strong></div><div><span>Calendars & event permissions</span><strong>{connected?"Approved":"Needs approval"}</strong></div></div>
   <div className="dash-settings-actions"><a href="/api/connect/google?service=calendar" className="dash-button dash-button-primary">Reconnect Calendar<ArrowUpRight size={15}/></a>{disconnectControl}</div>
   <p className="dash-settings-help">Disconnecting removes the saved Calendar connection from Kanect.</p>
  </dialog>}
 </article>;
}
