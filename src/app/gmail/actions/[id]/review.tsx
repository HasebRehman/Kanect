"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import { ArrowLeft, CheckCircle2, ShieldCheck, X } from "lucide-react";
import type { MailActionPreview } from "@/connectors/google/mail-actions-core";
import { mailActionRequest } from "../../action-api";
import "../../mail-actions.css";

type Review = { email: string; pending: MailActionPreview; can_manage: boolean };
export function ActionReview({actionId,onClose}:{actionId?:string;onClose?:()=>void}={}) {
  const params=useParams<{id?:string}>();
  const id=actionId??params?.id??"";
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    if(!actionId)return;
    const element=dialog.current,previous=document.body.style.overflow;
    document.body.style.overflow="hidden";element?.showModal();
    return()=>{element?.close();document.body.style.overflow=previous;};
  },[actionId]);
  const [data, setData] = useState<Review | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    mailActionRequest<Review>(`/api/gmail/actions?id=${encodeURIComponent(id)}`, undefined, controller.signal).then(setData).catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not load this action."); });
    return () => controller.abort();
  }, [id]);
  const pending = data?.pending;
  const action = pending?.action;
  const expired = pending?.status === "expired";
  const sending = action?.kind === "send" || action?.kind === "reply" || action?.kind === "send_draft";
  const permanent = action?.kind === "permanent_delete";
  const saving = action?.kind === "save_draft" || action?.kind === "update_draft";
  async function decide(operation: "confirm" | "reject") {
    if (busy || !data) return;
    setBusy(true); setError("");
    try {
      const updated = await mailActionRequest<MailActionPreview>("/api/gmail/actions", { operation, action_id: id, ...(operation === "confirm" ? { confirmed: true } : {}) });
      setData({ ...data, pending: updated });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The outcome could not be checked. Check Gmail before retrying.");
      try { setData(await mailActionRequest<Review>(`/api/gmail/actions?id=${encodeURIComponent(id)}`)); } catch { /* Keep the immutable preview visible; never auto-retry a mutation. */ }
    } finally { setBusy(false); }
  }
  const content=<section className="mail-action-review"><header className="mail-review-titlebar"><div><span className="mail-action-eyebrow">KANECT · YOUR FINAL SAY</span><h1 id="mail-review-title">{pending?.status === "completed" ? "All done." : "A moment to review."}</h1></div>{actionId&&<button type="button" className="mail-review-close" aria-label="Close review" disabled={busy} onClick={onClose}><X size={22}/></button>}</header>{!data&&<p className="mail-action-muted" role="status">Loading your action...</p>}
    {error && <p className="mail-action-error" role="alert">{error}</p>}
    {!data && error && <Link href={`/login?return_to=${encodeURIComponent(`/gmail/actions/${id}`)}`}>Sign in to the account that requested this action</Link>}
    {action && pending && <>
      <h2>{permanent ? "Permanently delete from Trash" : saving ? action.kind === "update_draft" ? "Update saved draft" : "Save a new draft" : sending ? action.kind === "reply" ? "Reply to email" : "Send email" : action.kind === "trash" ? "Move email to Trash" : "Restore email from Trash"}</h2>
      <dl className="mail-action-details"><dt>Gmail account</dt><dd>{action.mailbox}</dd>{action.to && <><dt>To</dt><dd>{action.to.join(", ")}</dd></>}{action.from && <><dt>Original sender</dt><dd>{action.from}</dd></>}<dt>Subject</dt><dd>{action.subject || "(No subject)"}</dd>{!actionId && action.message_id && <><dt>Selected message</dt><dd>{action.message_id}</dd></>}</dl>
      {action.body && <div className="mail-action-body" dir="auto">{action.body}</div>}
      {pending.status === "completed" ? <p className="mail-action-success" role="status"><CheckCircle2 size={18}/>{permanent ? "Email permanently deleted." : sending ? "Email sent successfully." : action.kind === "trash" ? "Email moved to Trash." : saving ? "Draft saved successfully. No email was sent." : "Email restored from Trash."}</p> : pending.status === "rejected" ? <p role="status">Cancelled. No email was changed by this request.</p> : pending.status === "executing" || pending.status === "unknown" ? <p className="mail-action-error" role="status">{pending.status === "executing" ? "This action has started. " : "The outcome is uncertain. "}Check Gmail Drafts, Sent or Trash before creating another request. This request cannot run again.</p> : expired ? <p role="status">This request expired. Prepare a new action from your inbox or AI.</p> : <>
        {!data.can_manage ? <div className="mail-action-permissions"><p>Reconnect Gmail once to approve all email features. This updates your existing connection.</p><a href={`/api/connect/google?access=manage&return_to=${encodeURIComponent(`/gmail/actions/${id}`)}`} className="mail-action-primary">Reconnect for all features</a></div> : <>
          <p className="mail-action-muted">{permanent ? "This permanently deletes the selected email. It cannot be restored." : saving ? "This saves the exact draft above in Gmail. No email will be sent. Updating replaces the draft text and recipients." : sending ? "This will send the exact message above from your connected Gmail account." : action.kind === "trash" ? "This moves only the selected message to Gmail Trash. You can restore it later." : "This removes the selected message from Gmail Trash. It may return to its previous labels."}</p>
          <label className="mail-action-check"><input type="checkbox" checked={reviewed} disabled={busy} onChange={e => setReviewed(e.target.checked)}/>I reviewed this {sending ? "email and its recipients" : "selected email"} and approve this action.</label>
          <div className="mail-compose-bottom"><button onClick={() => void decide("reject")} disabled={busy}>Cancel request</button><button className="mail-action-primary" disabled={!reviewed || busy} onClick={() => void decide("confirm")}>{busy ? "Working..." : permanent ? "Confirm permanent deletion" : saving ? "Confirm and save draft" : sending ? "Confirm and send" : action.kind === "trash" ? "Confirm move to Trash" : "Confirm restore"}</button></div>
        </>}
      </>}
    </>}
    {!actionId&&<p className="mail-action-reassurance"><ShieldCheck size={15}/>You can confirm here, or in an AI chat that you authorized for email actions.</p>}
  </section>;
  if(actionId)return <dialog ref={dialog} className="mail-action-modal" aria-labelledby="mail-review-title" onCancel={e=>{e.preventDefault();if(!busy)onClose?.();}} onClick={e=>{
    if(e.target!==e.currentTarget||busy)return;const box=e.currentTarget.getBoundingClientRect();
    if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)onClose?.();
  }}>{content}{["completed","rejected","expired"].includes(pending?.status??"")&&<div className="mail-review-done"><button type="button" className="mail-action-primary" onClick={onClose}>Done</button></div>}</dialog>;
  return <main className="mail-action-page"><Link href="/gmail" className="mail-action-back"><ArrowLeft size={16}/>Back to your inbox</Link>{content}</main>;
}
