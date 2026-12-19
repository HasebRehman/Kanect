"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight, Check, ChevronLeft, ChevronRight, Inbox, LoaderCircle, Mail, MailOpen, RefreshCw, Search, Settings2, ShieldCheck, Star, Send, X, Tags, CircleAlert, PanelLeftClose, Trash2, Undo2, Reply, PenLine, ShieldAlert } from "lucide-react";
import { folderQuery, mailDate, senderName, type EmailSummary, type EmailMessage, type MailLabel } from "@/connectors/google/mail-view";
import { callMailTool, MailRequestError } from "./mail-api";
import "./mailbox.css";
import { ActionComposer } from "./action-composer";
import { mailActionRequest, prepareAction } from "./action-api";

const folders = [
  { id: "inbox", name: "Inbox", icon: Inbox }, { id: "unread", name: "Unread", icon: Mail },
  { id: "starred", name: "Starred", icon: Star }, { id: "sent", name: "Sent", icon: Send }, { id: "all", name: "All mail", icon: MailOpen }, { id: "trash", name: "Trash", icon: Trash2 }, {id:"drafts",name:"Drafts",icon:PenLine}, {id:"everything",name:"Everything",icon:MailOpen}, {id:"spam",name:"Spam",icon:ShieldAlert}, {id:"primary",name:"Primary",icon:Inbox}, {id:"promotions",name:"Promotions",icon:Tags}, {id:"social",name:"Social",icon:Mail}, {id:"updates",name:"Updates",icon:Mail},
];
const friendlyLabels: Record<string, string> = { INBOX: "Inbox", SENT: "Sent", STARRED: "Starred", IMPORTANT: "Important", CATEGORY_PERSONAL: "Personal", CATEGORY_UPDATES: "Updates", CATEGORY_PROMOTIONS: "Promotions", CATEGORY_SOCIAL: "Social", CATEGORY_FORUMS: "Forums" };
function errorText(error: unknown) { return error instanceof MailRequestError ? error.message : "Something went wrong. Please try again."; }

export function Mailbox() {
  const router = useRouter();
  const [mailboxEmail,setMailboxEmail] = useState<string|null>(null);
  const [canManage, setCanManage] = useState(false);
  const [permissionError, setPermissionError] = useState("");
  const [composer, setComposer] = useState<"new" | "reply" | "edit" | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [folder, setFolder] = useState("everything");
  const [lastChecked, setLastChecked] = useState("");
  const [syncError, setSyncError] = useState(false);
  const [newMail, setNewMail] = useState(false);
  const newestId = useRef<string | null>(null);
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [pages, setPages] = useState<(string | undefined)[]>([undefined]);
  const [page, setPage] = useState(0);
  const [next, setNext] = useState<string | null>(null);
  const [messages, setMessages] = useState<EmailSummary[]>([]);
  const [labels, setLabels] = useState<MailLabel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [unauthorized, setUnauthorized] = useState(false);
  const [selected, setSelected] = useState<EmailSummary | null>(null);
  const [message, setMessage] = useState<EmailMessage | null>(null);
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState("");
  const [reload, setReload] = useState(0);
  const [copied, setCopied] = useState(false);
  const [sidebar, setSidebar] = useState(false);
  const [labelError, setLabelError] = useState(false);
  const [readRetry, setReadRetry] = useState(0);
  const readerRef = useRef<HTMLHeadingElement>(null);
  const token = pages[page];
  const title = folders.find(f => f.id === folder)?.name ?? "Inbox";

  useEffect(() => {
    const controller = new AbortController();
    mailActionRequest<{can_manage:boolean;mailbox_email?:string|null}>("/api/gmail/actions",undefined,controller.signal).then(data=>{setCanManage(data.can_manage);setMailboxEmail(data.mailbox_email??null);}).catch(()=>{if(!controller.signal.aborted)setPermissionError("Sending permissions could not be checked. Refresh to retry.");});
    return ()=>controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    callMailTool("list_labels", {}, controller.signal).then(data => { setLabels(data.labels); setLabelError(false); }).catch(() => { if (!controller.signal.aborted) setLabelError(true); });
    return () => controller.abort();
  }, [reload]);
  useEffect(() => {
    const controller = new AbortController();

    (folder === "drafts" ? callMailTool("list_drafts", { query: search, max_results: 20, ...(token ? {page_token:token}:{}) }, controller.signal) : callMailTool("search_emails", { query: folderQuery(folder, search), max_results: 50, ...(token ? { page_token: token } : {}) }, controller.signal))
      .then(data => { if (!controller.signal.aborted) { setMessages(data.messages); setNext(data.next_page_token); setLastChecked(new Date().toISOString()); setSyncError(false); if(!token) { newestId.current=data.messages[0]?.id??null; setNewMail(false); } } })
      .catch(cause => { if (!controller.signal.aborted) { setError(errorText(cause)); setUnauthorized(cause instanceof MailRequestError && cause.status === 401); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [folder, search, token, reload]);
  useEffect(() => {
    if (loading || unauthorized || composer || actionBusy) return;
    const controller = new AbortController();
    let inFlight = false;
    let retryAfter = 0;
    async function checkMail() {
      if (document.visibilityState !== "visible" || inFlight || Date.now() < retryAfter) return;
      inFlight = true;
      try {
        const data = folder === "drafts"
          ? await callMailTool("list_drafts", {query:search,max_results:20}, controller.signal)
          : await callMailTool("search_emails", {query:folderQuery(folder,search),max_results:50}, controller.signal);
        if (controller.signal.aborted) return;
        if (page === 0) {
          setMessages(data.messages); setNext(data.next_page_token);
          newestId.current = data.messages[0]?.id ?? null;
          setError(""); setSyncError(false); setNewMail(false);
        } else if ((data.messages[0]?.id ?? null) !== newestId.current) setNewMail(true);
        setLastChecked(new Date().toISOString()); setSyncError(false);
      } catch { if (!controller.signal.aborted) { setSyncError(true); retryAfter = Date.now() + 60000; } }
      finally { inFlight = false; }
    }
    const timer = window.setInterval(()=>void checkMail(), 30000);
    window.addEventListener("focus",checkMail);
    window.addEventListener("online",checkMail);
    document.addEventListener("visibilitychange",checkMail);
    return ()=>{controller.abort();window.clearInterval(timer);window.removeEventListener("focus",checkMail);window.removeEventListener("online",checkMail);document.removeEventListener("visibilitychange",checkMail);};
  }, [folder,search,page,loading,unauthorized,composer,actionBusy]);
  useEffect(() => {
    if (!selected?.id) return;
    const controller = new AbortController();

    readerRef.current?.focus();
    (selected.draft_id ? callMailTool("read_draft", {draft_id:selected.draft_id}, controller.signal) : callMailTool("read_email", { message_id: selected.id }, controller.signal))
      .then(data => { if (!controller.signal.aborted) setMessage(data); })
      .catch(cause => { if (!controller.signal.aborted) setReadError(errorText(cause)); })
      .finally(() => { if (!controller.signal.aborted) setReading(false); });
    return () => controller.abort();
  }, [selected, readRetry]);

  function beginList() { setLoading(true); setError(""); setUnauthorized(false); setMessages([]); setNext(null); }
  function reset() { beginList(); setPages([undefined]); setPage(0); setSelected(null); setMessage(null); setReload(value => value + 1); }
  function openEmail(item: EmailSummary) { if (selected?.id === item.id) return; setMessage(null); setReading(true); setReadError(""); setCopied(false); setSelected(item); }
  function switchFolder(value: string) { setFolder(value); setSearch(""); setDraft(""); reset(); setSidebar(false); }
  function refresh() { reset(); }
  const unread = messages.filter(m => m.labels.includes("UNREAD")).length;
  const heading = message ?? selected;
  const labelName = (id: string) => friendlyLabels[id] ?? labels.find(l => l.id === id)?.name ?? id;
  async function changeMessage(kind: "trash" | "restore" | "send_draft") {
    if (!message?.id || actionBusy) return;
    setActionBusy(true); setActionError("");
    try {
      const pending = await prepareAction(crypto.randomUUID(), kind==="send_draft" ? {kind,draft_id:message.draft_id!,draft_revision:message.draft_revision!} : {kind,message_id:message.id});
      router.push(`/gmail/actions/${pending.id}`);
    } catch (cause) { setActionError(cause instanceof Error ? cause.message : "Could not prepare this action."); setActionBusy(false); }
  }
  return <div className="mail-app">
    <aside className={`mail-sidebar ${sidebar ? "is-open" : ""}`} aria-label="Mail navigation">
      <Link href="/dashboard" className="mail-brand"><span className="mail-brand-symbol">k<span>·</span></span><span>kanect<span className="mail-brand-dot">.</span></span></Link>
      <div className="mail-workspace"><span className="mail-workspace-icon"><Mail size={19} /></span><div><strong>Your workspace</strong><span>All your apps, together</span></div></div>
      <p className="mail-nav-caption">YOUR APPS</p>
      <div className="mail-active-app"><span className="gmail-mark">M</span><strong>Gmail</strong><span className="mail-status-dot" /><span className="mail-active-app-caption">{canManage ? "All features" : "Reconnect needed"}</span></div>
      <button className="mail-compose-trigger" disabled={!canManage} onClick={()=>{setComposer("new");setSidebar(false);}}><PenLine size={15}/>Compose email</button>{!canManage&&<a className="mail-enable-actions" href="/api/connect/google?access=manage&return_to=%2Fgmail">Reconnect for all features</a>}<nav className="mail-folders" aria-label="Gmail folders">{folders.map(({ id, name, icon: Icon }) => <button key={id} onClick={() => switchFolder(id)} aria-current={folder === id ? "page" : undefined}><Icon size={18} strokeWidth={1.7} /><span>{name}</span>{id === "inbox" && folder === "inbox" && !loading && unread > 0 && <span className="mail-folder-count" title="Unread messages on this page">{unread}</span>}</button>)}</nav>
      <div className="mail-label-section"><p className="mail-nav-caption">YOUR LABELS <Tags size={13} /></p>{labels.filter(l => l.type === "user").map((label, index) => <button key={label.id} className="mail-label-link" onClick={() => { const safe = (label.name ?? "").replace(/["\\]/g, ""); setFolder("all"); setSearch(`label:"${safe}"`); setDraft(`label:"${safe}"`); reset(); setSidebar(false); }}><span style={{ background: ["#719b89", "#e1a67d", "#a69ac6", "#7cabc4"][index % 4] }} />{label.name}</button>)}{!labels.some(l => l.type === "user") && <p className="mail-label-note">{labelError ? "Labels unavailable. Refresh to retry." : "Custom Gmail labels appear here."}</p>}</div>
      <div className="mail-sidebar-bottom"><div className="mail-readonly"><ShieldCheck size={17} /><div><strong>Your mail. Your say.</strong><p>Reading keeps mail unread. Changes require your confirmation.</p></div></div><Link href="/dashboard"><Settings2 size={17} />Manage connections<ArrowUpRight size={15} /></Link></div>
    </aside>
    {sidebar && <button className="mail-scrim" aria-label="Close navigation" onClick={() => setSidebar(false)} />}
    <main className={`mail-main ${selected ? "has-selection" : ""}`}>
      <header className="mail-topbar"><div className="mail-breadcrumb"><button className="mail-icon-button mail-menu" onClick={() => setSidebar(true)} aria-label="Open navigation"><PanelLeftClose size={20} /></button><span>Workspace</span><span>/</span><strong>Gmail</strong></div><div className="mail-topbar-right"><Link href="/connect-ai" className="mail-private"><ShieldCheck size={14} />Connect your AI ↗</Link><Link href="/dashboard" aria-label="Your account" className="mail-avatar">You</Link></div></header>
      <section className="mail-heading"><div><div className="mail-eyebrow">A LITTLE LESS APP SWITCHING</div><h1>Your mail, right here<span>.</span></h1><p>A quieter place to catch up. Read, reply, and catch up with your Gmail.</p></div><div className="mail-connection-pill"><span />{canManage ? "One Gmail connection" : "Reconnect for all features"}</div></section>
      {permissionError&&<p className="mail-write-notice" role="status">{permissionError}</p>}
      <section className="mail-content" aria-label="Your Gmail">
        <div className="mail-sync-status" role="status">{mailboxEmail&&<span>Gmail: {mailboxEmail}.</span>}{syncError?"Auto-refresh failed. Your displayed emails are kept; retrying shortly.":lastChecked?`Checks every 30 seconds while this tab is active. Last checked ${new Date(lastChecked).toLocaleTimeString()}.`:"Connecting to Gmail..."}{newMail&&<button onClick={refresh}>New mail available - show latest</button>}{page>0&&!newMail&&<button onClick={refresh}>Show latest mail</button>}</div>
        <div className="mail-content-top"><div className="mail-content-title"><span className="mail-title-icon"><Inbox size={19} /></span><h2>{search ? "Search results" : title}</h2><span className="mail-small-count">{loading ? "Loading" : `${messages.length} on this page`}</span></div><button className="mail-refresh" onClick={refresh} disabled={loading} aria-label="Refresh emails"><RefreshCw size={15} className={loading ? "mail-spin" : ""} />Refresh</button></div>
        <form className="mail-search" onSubmit={event => { event.preventDefault(); setSearch(draft.trim()); reset(); }}><Search size={18} /><input aria-label="Search emails" placeholder="Search by sender, subject, or a word…" value={draft} maxLength={850} onChange={e => setDraft(e.target.value)} />{draft && <button type="button" className="mail-icon-button" aria-label="Clear search" onClick={() => { setDraft(""); setSearch(""); reset(); }}><X size={15} /></button>}<button type="submit" className="mail-search-submit">Search</button></form>
        <div className="mail-filter-row"><div className="mail-filter-tabs" aria-label="Quick filters">{[folders[0], folders[1], folders[2]].map(f => <button key={f.id} aria-pressed={folder === f.id} onClick={() => switchFolder(f.id)}>{f.id === "inbox" ? "All inbox" : f.name}</button>)}</div><span className="mail-sort">Newest first</span></div>
        <div className="mail-panes">
          <div className="mail-list-pane">
            {loading ? <div className="mail-skeletons" role="status" aria-label="Loading emails">{Array.from({ length: 6 }, (_, i) => <div className="mail-skeleton" key={i}><span /><div><i /><i /><i /></div></div>)}</div> : error ? <div className="mail-empty" role="alert"><CircleAlert size={30} /><h3>{unauthorized ? "Let’s get you signed in" : "Your mail couldn’t load"}</h3><p>{error}</p><div>{unauthorized ? <Link href="/login">Sign in with Google</Link> : <><button onClick={refresh}>Try again</button><Link href="/dashboard">Check connection</Link></>}</div></div> : !messages.length ? <div className="mail-empty"><Inbox size={34} /><h3>{search ? "No matching emails" : "You’re all caught up"}</h3><p>{search ? "Try a different name or keyword, or clear your search." : `There are no messages in ${title.toLowerCase()} right now.`}</p>{search && <button onClick={() => { setSearch(""); setDraft(""); reset(); }}>Clear search</button>}</div> : <ul className="mail-message-list" aria-label="Emails">{messages.map((item, index) => <li key={item.id ?? index}><button className={`mail-message ${item.labels.includes("UNREAD") ? "is-unread" : ""} ${selected?.id === item.id ? "is-selected" : ""}`} onClick={() => openEmail(item)} aria-pressed={selected?.id === item.id}><span className={`mail-sender-avatar tone-${index % 5}`}>{senderName(item.from).slice(0, 1).toUpperCase()}</span><span className="mail-message-content"><span className="mail-message-line"><span className="mail-sender">{senderName(item.from)}</span><time dateTime={item.date}>{mailDate(item.received_at ?? item.date)}</time></span><span className="mail-subject-line"><span>{item.subject || "(No subject)"}</span>{item.labels.includes("STARRED") && <Star size={13} fill="currentColor" className="mail-star" />}</span><span className="mail-snippet">{item.snippet}</span></span>{item.labels.includes("UNREAD") && <span className="mail-unread-dot" aria-label="Unread" />}</button></li>)}</ul>}
            <div className="mail-pagination"><span>Page {page + 1}{next ? " - more emails on the next page" : " - end of results"}</span><div><button aria-label="Previous page" disabled={page === 0 || loading} onClick={() => { beginList(); setPage(value => value - 1); setSelected(null); }}><ChevronLeft size={16} /></button><button aria-label="Next page" disabled={!next || loading} onClick={() => { if (next) { beginList(); setPages([...pages.slice(0, page + 1), next]); setPage(value => value + 1); setSelected(null); } }}><ChevronRight size={16} /></button></div></div>
          </div>
          <section className={`mail-reader ${selected ? "is-visible" : ""}`} aria-label="Email reader" aria-busy={reading}>
            {!selected ? <div className="mail-reader-empty"><div className="mail-envelope-art"><MailOpen size={42} strokeWidth={1.25} /><span><Check size={14} /></span></div><h3>A little room to read.</h3><p>Select an email to open it here.<br />No new tabs. No distractions.</p><span className="mail-reader-empty-note"><ShieldCheck size={13} />Your emails stay unread in Gmail</span></div> : <>
              <div className="mail-reader-toolbar"><button className="mail-back" onClick={() => { setSelected(null); setMessage(null); }}><ArrowLeft size={16} />Back to mail</button><button className="mail-icon-button" onClick={() => setSelected(null)} aria-label="Close email"><X size={17} /></button></div>
              <div className="mail-reader-content"><div className="mail-message-labels">{heading?.labels.filter(id => id !== "UNREAD").slice(0, 4).map(id => <span key={id}>{labelName(id)}</span>)}</div><h2 ref={readerRef} tabIndex={-1}>{heading?.subject || "(No subject)"}</h2><div className="mail-reader-sender"><span className="mail-sender-avatar tone-0">{senderName(heading?.from ?? "").slice(0, 1).toUpperCase()}</span><div><strong>{senderName(heading?.from ?? "")}</strong><p className="mail-reader-address">{heading?.from}</p>{message?.to && <p className="mail-reader-address">To: {message.to}</p>}<time>{mailDate(heading?.received_at ?? heading?.date ?? "", true)}</time></div></div>
                {reading ? <div className="mail-reading" role="status"><LoaderCircle size={19} className="mail-spin" />Opening your email…</div> : readError ? <div className="mail-read-error" role="alert"><p>{readError}</p><button onClick={() => { setReading(true); setReadError(""); setReadRetry(value => value + 1); }}>Try again</button></div> : message && <><div className="mail-action-toolbar">{message.draft_id ? <><button disabled={!canManage||!message.editable||actionBusy} onClick={()=>setComposer("edit")}><PenLine size={15}/>Edit draft</button><button disabled={!canManage||!message.editable||actionBusy} onClick={()=>void changeMessage("send_draft")}><Send size={15}/>Send draft</button>{!message.editable&&<p className="mail-write-notice">This draft contains unsupported formatting or attachments. Edit it in Gmail.</p>}</> : <><button disabled={!canManage||actionBusy} onClick={()=>setComposer("reply")}><Reply size={15}/>Reply</button><button disabled={!canManage||actionBusy} onClick={()=>void changeMessage(message.labels.includes("TRASH")?"restore":"trash")}>{message.labels.includes("TRASH")?<Undo2 size={15}/>:<Trash2 size={15}/ >}{actionBusy?"Preparing...":message.labels.includes("TRASH")?"Restore from Trash":"Move to Trash"}</button></>}{!canManage&&<a className="mail-enable-actions" href="/api/connect/google?access=manage&return_to=%2Fgmail">Reconnect for all features</a>}</div>{actionError&&<p className="mail-action-error" role="alert">{actionError}</p>}<div className="mail-email-body" dir="auto">{message.body || message.note || "This email has no readable body."}</div>{message.truncated && <p className="mail-body-note">This is a long email. Showing the first 50,000 characters.</p>}<div className="mail-reader-footer"><span><ShieldCheck size={13} />Text view · remote images blocked</span><button onClick={async () => { try { await navigator.clipboard.writeText(message.body); setCopied(true); } catch { setCopied(false); } }}>{copied ? "Copied" : "Copy text"}</button></div></>}
              </div>
            </>}
          </section>
        </div>
      </section><footer className="mail-page-footer"><span>Less switching. More space to focus.</span><span>Made for your everyday.</span></footer>
    </main>
    {composer&&<ActionComposer draft={composer==="edit"&&message?.draft_id&&message.draft_revision?{id:message.draft_id,revision:message.draft_revision,to:message.to_addresses??[],subject:message.subject,body:message.body}:undefined} reply={composer==="reply"&&message?.id?{id:message.id,subject:message.subject,from:message.from}:undefined} onClose={()=>setComposer(null)}/>}
  </div>;
}
