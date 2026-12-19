import { GmailMark } from "../../components/gmail-mark";
﻿import type { ReactNode } from "react";
import { ArrowUpRight, Settings2, X, CircleAlert, Inbox, Search, ShieldCheck, Send, PenLine, Trash2 } from "lucide-react";

export type GmailConnectionStatus="connected"|"reconnect"|"missing"|"unavailable";
export function GmailCard({status,disconnectControl,canManage=false,canPermanentDelete=false}:{canPermanentDelete?:boolean;canManage?:boolean;status:GmailConnectionStatus;disconnectControl:ReactNode}){
  const connected=status==="connected";
  const showSettings=connected||status==="reconnect";
  // Native dialog commands work before React hydration, including keyboard dismissal.
  const openSettings={commandfor:"gmail-connection-dialog",command:"show-modal"};
  const closeSettings={commandfor:"gmail-connection-dialog",command:"close"};
  return <article className="dash-gmail-card" aria-labelledby="gmail-heading">
    <div className="dash-card-top"><div className="dash-app-identity"><span className="dash-gmail-logo" aria-hidden="true"><GmailMark size={28}/></span><div><h3 id="gmail-heading">Gmail</h3><p>Your inbox, with a little more breathing room.</p></div></div><span className={`dash-status ${connected?"is-connected":status==="reconnect"?"needs-attention":""}`}>{connected?"Connected":status==="reconnect"?"Reconnect needed":status==="unavailable"?"Unavailable":"Not connected"}</span></div>
    <div className="dash-gmail-description"><h4>{connected?"A quieter place to catch up.":"Bring your mail into Kanect."}</h4><p>{connected?"Read, search, send, edit drafts, and manage your mail with one Gmail connection.":"Connect Gmail once to read, search, send, edit drafts, and move messages to Trash here or through your AI."}</p></div>
    <div className="dash-capabilities"><span><Search size={13}/>Search emails</span><span><Inbox size={13}/>Read messages</span><span><Send size={13}/>Send & reply</span><span><PenLine size={13}/>Edit drafts</span><span><Trash2 size={13}/>Trash & restore</span></div>
    {status==="unavailable"?<div className="dash-inline-warning" role="alert"><CircleAlert size={16}/><p>We couldn’t check Gmail right now. Refresh this page to try again.</p></div>:<div className="dash-gmail-actions"><a href={connected?"/gmail":"/api/connect/google"} className="dash-button dash-button-primary">{connected?"Open inbox":status==="reconnect"?"Reconnect Gmail":"Connect Gmail"}<ArrowUpRight size={15}/></a>{showSettings&&<button type="button" className="dash-button dash-button-primary" aria-haspopup="dialog" {...openSettings}>Connection settings<Settings2 size={15}/></button>}<span><ShieldCheck size={13}/>{canManage?"Review before changes":"Reconnect for all features"}</span></div>}
    {showSettings&&<dialog {...{closedby:"any"}} id="gmail-connection-dialog" className="dash-settings-modal" aria-labelledby="gmail-settings-title" aria-describedby="gmail-settings-description">
      <header className="dash-settings-heading"><span className="dash-settings-icon"><Settings2 size={23}/></span><button type="button" className="dash-settings-close" aria-label="Close connection settings" {...closeSettings}><X size={20}/></button></header>
      <span className="dash-eyebrow">YOUR GMAIL CONNECTION</span><h2 id="gmail-settings-title">Connection settings</h2><p id="gmail-settings-description">Manage Gmail permissions and access from one place.</p>
      <div className="dash-settings-permissions"><div><span>Connection</span><strong>{connected?"Connected":"Reconnect needed"}</strong></div><div><span>Read, send & drafts</span><strong>{canManage?"Enabled":"Needs approval"}</strong></div><div><span>Permanent Trash deletion</span><strong>{canPermanentDelete?"Enabled":"Needs approval"}</strong></div></div>
      <p className="dash-settings-help">Google may occasionally ask you to connect again during early access.</p>
      <div className="dash-settings-actions"><a href="/api/connect/google" className="dash-button dash-button-primary">Reconnect Gmail<ArrowUpRight size={15}/></a>{disconnectControl}</div>
      <div className="dash-settings-disconnect"><p>Disconnecting removes Kanect&apos;s access to Gmail.</p></div>
      <footer className="dash-settings-footer"><button type="button" className="dash-button dash-button-primary" {...closeSettings}>Done</button></footer>
    </dialog>}

  </article>;
}
