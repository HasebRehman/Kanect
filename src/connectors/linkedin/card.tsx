import Image from "next/image";
import { ArrowUpRight, Send, Clock, FilePenLine, Settings2, X, Unplug } from "lucide-react";
import { disconnectLinkedIn } from "./actions";
import { AppFeatures } from "@/components/app-features";
export function LinkedInCard({status}:{status:"connected"|"missing"|"reconnect"|"unavailable"}){
 const connected=status==="connected";
 return <article className="dash-gmail-card"><div className="dash-card-top"><div className="dash-app-identity"><span className="dash-gmail-logo" aria-hidden="true"><Image src="/brand/linkedin-official.png" alt="" width={28} height={28} unoptimized style={{display:"block",objectFit:"contain"}}/></span><div><h3>LinkedIn</h3><p>Your professional voice, through your AI.</p></div></div><span className={`dash-status ${connected?"is-connected":status==="reconnect"?"needs-attention":""}`}>{connected?"Connected":status==="missing"?"Not connected":status==="unavailable"?"Unavailable":"Reconnect needed"}</span></div>
 <div className="dash-gmail-description"><h4>From a conversation to a post.</h4><p>Create and manage LinkedIn posts in your AI chat. Scheduled content stays in the backend.</p></div>
 <AppFeatures items={[{icon:Send,title:"Publish posts",description:"Share text and links after confirmation in chat."},{icon:Clock,title:"Schedule publishing",description:"Choose a date and timezone, or cancel a scheduled post."},{icon:FilePenLine,title:"Manage your posts",description:"Edit text or delete posts published through Kanect."}]}/>
 <div className="dash-gmail-actions"><a className="dash-button dash-button-primary" href={connected?"/connect-ai":"/api/connect/linkedin"}>{connected?"Use through your AI":"Connect LinkedIn"}<ArrowUpRight size={15}/></a><button type="button" className="dash-button dash-button-primary" aria-haspopup="dialog" aria-label="LinkedIn connection settings" {...{commandfor:"linkedin-settings",command:"show-modal"}}>Settings<Settings2 size={15}/></button></div>
 <dialog id="linkedin-settings" className="dash-settings-modal dash-service-settings" aria-labelledby="linkedin-settings-title" aria-describedby="linkedin-settings-description" {...{closedby:"any"}}>
  <header className="dash-settings-heading">
   <span className="dash-settings-icon" aria-hidden="true"><Image src="/brand/linkedin-official.png" alt="" width={27} height={27} unoptimized style={{objectFit:"contain"}}/></span>
   <div><span className="dash-eyebrow">LINKEDIN</span><h2 id="linkedin-settings-title">Connection settings</h2></div>
   <button type="button" className="dash-settings-close" aria-label="Close LinkedIn settings" {...{commandfor:"linkedin-settings",command:"close"}}><X size={22} strokeWidth={1.8}/></button>
  </header>
  <p id="linkedin-settings-description">Manage your LinkedIn access and connection.</p>
  <div className={"dash-settings-permissions"+(connected?"":" needs-attention")}>
   <div><span>Connection status</span><strong>{connected?"Connected":status==="missing"?"Not connected":status==="unavailable"?"Unavailable":"Reconnect needed"}</strong></div>
   <div><span>Post publishing & management</span><strong>{connected?"Approved":"Needs connection"}</strong></div>
   <div><span>Posts & schedules</span><strong>Managed in AI chat</strong></div>
  </div>
  <div className="dash-settings-actions">
   <a href="/api/connect/linkedin" className="dash-button dash-button-primary">{connected||status==="reconnect"?"Reconnect LinkedIn":"Connect LinkedIn"}<ArrowUpRight size={15}/></a>
   <form action={disconnectLinkedIn}><button type="submit" className="dash-disconnect"><Unplug size={13}/>Disconnect LinkedIn</button></form>
  </div>
  <p className="dash-settings-help">Reconnect when LinkedIn access expires. Disconnecting cancels pending schedules; a post already publishing may still complete.</p>
 </dialog></article>;
}
