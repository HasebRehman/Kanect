import type { ReactNode } from "react";
import { ArrowUpRight, ChevronDown, CircleAlert, Inbox, Search, ShieldCheck, Send, PenLine, Trash2 } from "lucide-react";

export type GmailConnectionStatus="connected"|"reconnect"|"missing"|"unavailable";
export function GmailCard({status,disconnectControl,canManage=false}:{canManage?:boolean;status:GmailConnectionStatus;disconnectControl:ReactNode}){
  const connected=status==="connected";
  return <article className="dash-gmail-card" aria-labelledby="gmail-heading">
    <div className="dash-card-top"><div className="dash-app-identity"><span className="dash-gmail-logo" aria-hidden="true">M</span><div><h3 id="gmail-heading">Gmail</h3><p>Your inbox, with a little more breathing room.</p></div></div><span className={`dash-status ${connected?"is-connected":status==="reconnect"?"needs-attention":""}`}><i/>{connected?"Connected":status==="reconnect"?"Reconnect needed":status==="unavailable"?"Unavailable":"Not connected"}</span></div>
    <div className="dash-gmail-description"><h4>{connected?"A quieter place to catch up.":"Bring your mail into Kanect."}</h4><p>{connected?"Read, search, send, edit drafts, and manage your mail with one Gmail connection.":"Connect Gmail once to read, search, send, edit drafts, and move messages to Trash here or through your AI."}</p></div>
    <div className="dash-capabilities"><span><Search size={13}/>Search emails</span><span><Inbox size={13}/>Read messages</span><span><Send size={13}/>Send & reply</span><span><PenLine size={13}/>Edit drafts</span><span><Trash2 size={13}/>Trash & restore</span></div>
    {status==="unavailable"?<div className="dash-inline-warning" role="alert"><CircleAlert size={16}/><p>We couldn’t check Gmail right now. Refresh this page to try again.</p></div>:<div className="dash-gmail-actions"><a href={connected?"/gmail":"/api/connect/google"} className="dash-button dash-button-primary">{connected?"Open inbox":status==="reconnect"?"Reconnect Gmail":"Connect Gmail"}<ArrowUpRight size={15}/></a><span><ShieldCheck size={13}/>{canManage?"Review before changes":"Reconnect for all features"}</span></div>}
    <div className="dash-gmail-bottom"><span><i/>Your emails stay unread in Gmail.</span>{(connected||status==="reconnect")&&<details className="dash-connection-settings"><summary>Connection settings<ChevronDown size={13}/></summary><div><p>Google may occasionally ask you to connect again during early access.</p>{!canManage&&<a href="/api/connect/google?access=manage&return_to=%2Fgmail">Reconnect for all features<ArrowUpRight size={12}/></a>}<a href="/api/connect/google">Reconnect Gmail<ArrowUpRight size={12}/></a>{disconnectControl}</div></details>}</div>
  </article>;
}
