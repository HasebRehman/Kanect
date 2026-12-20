import {AppFeatures} from "../../components/app-features";
import Image from "next/image";
import type {ReactNode} from "react";
import {ArrowUpRight,CalendarDays,Settings2,X,CircleAlert,Users,Repeat2,Bell} from "lucide-react";
import type {GmailConnectionStatus} from "./card";
export function CalendarCard({status,disconnectControl}:{status:GmailConnectionStatus;disconnectControl?:ReactNode}){
 const connected=status==="connected";
 const settings=connected||status==="reconnect";
 return <article className="dash-gmail-card" aria-labelledby="calendar-heading">
  <div className="dash-card-top"><div className="dash-app-identity"><span className="dash-gmail-logo"><Image src="/brand/calendar-official.png" alt="" width={28} height={28} unoptimized/></span><div><h3 id="calendar-heading">Google Calendar</h3><p>Your schedule, a little closer.</p></div></div><span className={`dash-status ${connected?"is-connected":status==="reconnect"?"needs-attention":""}`}>{connected?"Connected":status==="reconnect"?"Reconnect needed":status==="unavailable"?"Unavailable":"Not connected"}</span></div>
  <div className="dash-gmail-description"><h4>Your day, together.</h4><p>{connected?"View, create, edit, and delete events or manage meetings here and through your AI.":"Connect Google Calendar once to manage events and meetings here or through your AI."}</p></div>
  <AppFeatures items={[
   {icon:CalendarDays,title:"Your events, managed",description:"View, create, edit and delete events in your calendars."},
   {icon:Users,title:"Meetings made easy",description:"Invite guests, respond to invitations and add Google Meet."},
   {icon:Repeat2,title:"Make it recurring",description:"Set repeat schedules for regular events and meetings."},
   {icon:Bell,title:"Stay on schedule",description:"Set reminders and manage events across timezones."},
  ]}/>

  {status==="unavailable"?<div className="dash-inline-warning" role="alert"><CircleAlert size={16}/><p>We could not check Calendar. Refresh to try again.</p></div>:<div className="dash-gmail-actions"><a href={connected?"/calendar":"/api/connect/google?service=calendar"} className="dash-button dash-button-primary">{connected?"Open Calendar":status==="reconnect"?"Reconnect Calendar":"Connect Calendar"}<ArrowUpRight size={15}/></a>{settings&&<button type="button" className="dash-button dash-button-primary" aria-label="Connection settings" aria-haspopup="dialog" {...{commandfor:"calendar-connection-dialog",command:"show-modal"}}>Settings<Settings2 size={15}/></button>}</div>}
  {settings&&<dialog id="calendar-connection-dialog" className="dash-settings-modal dash-service-settings" aria-labelledby="calendar-settings-title" aria-describedby="calendar-settings-description" {...{closedby:"any"}}>
   <header className="dash-settings-heading"><span className="dash-settings-icon"><Image src="/brand/calendar-official.png" alt="" width={27} height={27} unoptimized/></span><div><span className="dash-eyebrow">GOOGLE CALENDAR</span><h2 id="calendar-settings-title">Connection settings</h2></div><button type="button" className="dash-settings-close" aria-label="Close Calendar settings" {...{commandfor:"calendar-connection-dialog",command:"close"}}><X size={22} strokeWidth={1.8}/></button></header>
   <p id="calendar-settings-description">Manage your Calendar access and connection.</p>
   <div className={"dash-settings-permissions"+(connected?"":" needs-attention")}><div><span>Connection status</span><strong>{connected?"Connected":"Reconnect needed"}</strong></div><div><span>Calendars & events</span><strong>{connected?"Approved":"Needs approval"}</strong></div></div>
   <div className="dash-settings-actions"><a href="/api/connect/google?service=calendar" className="dash-button dash-button-primary">Reconnect Calendar<ArrowUpRight size={15}/></a>{disconnectControl}</div>
   <p className="dash-settings-help">Disconnecting removes the saved Calendar connection from Kanect.</p>
  </dialog>}
 </article>;
}
