import {AppFeatures} from "../../components/app-features";
import { GmailMark } from "../../components/gmail-mark";
﻿import type { ReactNode } from "react";
import { ArrowUpRight, Settings2, X, CircleAlert, Search, Send, FileText, Trash2 } from "lucide-react";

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
    <AppFeatures items={[
      {icon:Search,title:"Read & explore",description:"Search mail, browse labels, unread messages, spam and attachments."},
      {icon:Send,title:"Send & reply",description:"Write a new email or reply to a conversation."},
      {icon:FileText,title:"Manage drafts",description:"View, save, edit and send your drafts."},
      {icon:Trash2,title:"Keep things organized",description:"Move to Trash, restore or permanently delete emails."},
    ]}/>

    {status==="unavailable"?<div className="dash-inline-warning" role="alert"><CircleAlert size={16}/><p>We couldn’t check Gmail right now. Refresh this page to try again.</p></div>:<div className="dash-gmail-actions"><a href={connected?"/gmail":"/api/connect/google"} className="dash-button dash-button-primary">{connected?"Open inbox":status==="reconnect"?"Reconnect Gmail":"Connect Gmail"}<ArrowUpRight size={15}/></a>{showSettings&&<button type="button" className="dash-button dash-button-primary" aria-label="Connection settings" aria-haspopup="dialog" {...openSettings}>Settings<Settings2 size={15}/></button>}</div>}
    {showSettings&&<dialog {...{closedby:"any"}} id="gmail-connection-dialog" className="dash-settings-modal dash-service-settings" aria-labelledby="gmail-settings-title" aria-describedby="gmail-settings-description">
      <header className="dash-settings-heading"><span className="dash-settings-icon"><GmailMark size={27}/></span><div><span className="dash-eyebrow">GMAIL</span><h2 id="gmail-settings-title">Connection settings</h2></div><button type="button" className="dash-settings-close" aria-label="Close connection settings" {...closeSettings}><X size={22} strokeWidth={1.8}/></button></header>
      <p id="gmail-settings-description">Manage your Gmail permissions and connection.</p>
      <div className="dash-settings-permissions"><div><span>Connection status</span><strong className={connected?"":"needs-attention"}>{connected?"Connected":"Reconnect needed"}</strong></div><div><span>Read, send & drafts</span><strong className={canManage?"":"needs-attention"}>{canManage?"Enabled":"Needs approval"}</strong></div><div><span>Permanent Trash deletion</span><strong className={canPermanentDelete?"":"needs-attention"}>{canPermanentDelete?"Enabled":"Needs approval"}</strong></div></div>
      <div className="dash-settings-actions"><a href="/api/connect/google" className="dash-button dash-button-primary">Reconnect Gmail<ArrowUpRight size={15}/></a>{disconnectControl}</div>
      <p className="dash-settings-help">Google may occasionally ask you to reconnect. Disconnecting removes the saved Gmail connection from Kanect.</p>
    </dialog>}

  </article>;
}
