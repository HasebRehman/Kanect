"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { X, Send } from "lucide-react";
import { prepareAction } from "./action-api";
import "./mail-actions.css";

export function ActionComposer({ reply, draft, onClose }: { reply?: { id: string; subject: string; from: string }; draft?: {id:string;revision:string;to:string[];subject:string;body:string}; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const requestId = useRef<string | null>(null);
  const router = useRouter();
  const [to, setTo] = useState(draft?.to.join(", ") ?? "");
  const [subject, setSubject] = useState(draft?.subject ?? "");
  const [body, setBody] = useState(draft?.body ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { const element = dialog.current; element?.showModal(); return () => element?.close(); }, []);
  return <dialog ref={dialog} className="mail-compose-dialog" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }} aria-labelledby="compose-title">
    <div className="mail-compose-top"><div><span className="mail-action-eyebrow">YOUR WORDS, YOUR SAY</span><h2 id="compose-title">{draft ? "Edit your draft" : reply ? "Write a reply" : "A new email"}</h2></div><button onClick={onClose} disabled={busy} aria-label="Close composer"><X size={19}/></button></div>
    <form onSubmit={async event => {
      event.preventDefault(); if (busy) return; setBusy(true); setError("");
      requestId.current ??= crypto.randomUUID();
      try {
        const saveDraft = draft || (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "draft";
        const fields = { to: to.split(/[,;]/).map(s => s.trim()).filter(Boolean), subject, body };
        const result = await prepareAction(requestId.current, draft ? {kind:"update_draft",draft_id:draft.id,draft_revision:draft.revision,...fields} : saveDraft ? {kind:"save_draft",...fields} : reply ? { kind: "reply", message_id: reply.id, body } : { kind: "send", to: to.split(/[,;]/).map(s => s.trim()).filter(Boolean), subject, body });
        dialog.current?.close();
        onClose();
        router.push(`/gmail/actions/${result.id}`);
      } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not prepare this email."); setBusy(false); }
    }}>
      {reply ? <div className="mail-compose-reply"><strong>Replying to: {reply.from}</strong><p>{reply.subject}</p><small>The exact reply address will appear on the review page.</small></div> : <><label>To<input required value={to} disabled={busy} onChange={e => { setTo(e.target.value); requestId.current = null; }} maxLength={2600} placeholder="alex@example.com"/><small>Up to 10 email addresses, separated by commas.</small></label><label>Subject<input value={subject} disabled={busy} onChange={e => { setSubject(e.target.value); requestId.current = null; }} maxLength={200}/></label></>}
      <label>Message<textarea required rows={9} value={body} disabled={busy} maxLength={20000} onChange={e => { setBody(e.target.value); requestId.current = null; }} placeholder="What would you like to say?"/></label>
      <p className="mail-action-muted">Plain text only. Review and confirm before saving or sending.</p>
      {error && <p className="mail-action-error" role="alert">{error}</p>}
      <div className="mail-compose-bottom"><button type="button" onClick={onClose} disabled={busy}>Cancel</button>{!reply&&!draft&&<button disabled={busy} type="submit" value="draft">Review draft</button>}<button className="mail-action-primary" disabled={busy} type="submit"><Send size={15}/>{busy ? "Preparing..." : draft ? "Review changes" : "Review email"}</button></div>
    </form>
  </dialog>;
}
