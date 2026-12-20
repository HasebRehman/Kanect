import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { oauth } from "@/lib/oauth/store";
import { decideConsent } from "@/app/authorize/actions";

import { canExecuteMail,DELETE_SCOPE,READ_SCOPE,CALENDAR_READ_SCOPE,APPS_READ_SCOPE } from "@/lib/oauth/core";

type Params=Record<string,string|string[]|undefined>;
async function Consent({searchParams}:{searchParams:Promise<Params>}) {
  const params=await searchParams;
  const id=typeof params.request==="string"?params.request:undefined;
  if(!id) return <ErrorMessage message="Invalid authorization request. Start again from your AI app." />;
  let details;
  try { details=await oauth().request(id); } catch { return <ErrorMessage message="This connection request expired or is unavailable. Start again from your AI app." />; }
  const auth=await createClient(); const {data:{user}}=await auth.auth.getUser();
  if(!user) redirect(`/login?return_to=${encodeURIComponent(`/oauth/consent?request=${id}`)}`);
  const {client,request}=details;
  const futureAppsAllowed=request.scope.split(" ").includes(APPS_READ_SCOPE);
  const mailAllowed=request.scope.split(" ").includes(READ_SCOPE);
  const calendarAllowed=request.scope.split(" ").includes(CALENDAR_READ_SCOPE);
  const actionsAllowed=canExecuteMail(request.scope);
  const permanentAllowed=request.scope.split(" ").includes(DELETE_SCOPE);
  return <div className="rounded-2xl border bg-white p-8 shadow-sm">
    <p className="text-sm font-semibold text-emerald-700">KANECT · PERMISSION REQUEST</p>
    <h1 className="mt-5 text-3xl font-semibold tracking-tight">Connect {client.client_name}?</h1>
    <p className="mt-4 text-sm leading-7 text-slate-600">You are signed in as <strong>{user.email}</strong>. Approve access to your connected apps below. Gmail and Calendar use this single Kanect connection.</p>
    <ul className="my-6 space-y-3 rounded-xl bg-emerald-50 p-5 text-sm text-emerald-900">{futureAppsAllowed&&<li>Enable automatic app sharing with all your connected AI apps, including this one. Read all apps you connect to Kanect now or later through the same Kanect connection. Newly connected apps become readable automatically. Calendar events can be created, updated or deleted after you review and confirm the change in chat. Gmail actions still require the requested permissions.</li>}{calendarAllowed&&<li>Read Google Calendar: calendars, events, times, locations, descriptions, guests and meeting links. Create, update or delete Calendar events and meetings after reviewing and confirming the change in chat.</li>}{mailAllowed&&<><li>✓ Search emails and read message content</li><li>✓ View Gmail labels, unread mail, and spam</li><li>{actionsAllowed ? "Allow this AI to send/reply after showing the exact email and getting your confirmation in chat, and to save/edit drafts or move selected emails to Trash when you ask. No website review link is required. Your AI provider may show its own action approval." : "Read access only. This AI can prepare proposals but cannot execute email changes. Reconnect with email action permission to confirm in chat."}</li>{permanentAllowed&&<li>This AI may permanently delete a selected message already in Trash after showing an irreversible warning and getting your confirmation in chat.</li>}</>}</ul>
    <p className="text-xs leading-6 text-slate-500">App names are supplied by the client and are not verified. Continue only if you started this connection from an app you trust.</p>
    <p className="mt-3 break-all rounded-lg border p-3 text-xs text-slate-600">Returning to: <strong>{new URL(request.redirect_uri).host}</strong></p>
    <p className="mt-4 text-xs leading-6 text-slate-500">The AI provider can process email and Calendar content returned by these tools under its own policies. Access lasts up to 30 days unless revoked. You can remove it from Connect your AI.</p>
    <form action={decideConsent} className="mt-7 flex flex-wrap gap-3"><input type="hidden" name="request" value={id} /><button name="decision" value="allow" className="rounded-lg bg-emerald-700 px-5 py-3 text-sm font-medium text-white">{calendarAllowed?"Allow connected apps":actionsAllowed?"Allow email actions":"Allow read access"}</button><button name="decision" value="deny" className="rounded-lg border px-5 py-3 text-sm">Cancel</button></form>
  </div>;
}
function ErrorMessage({message}:{message:string}) { return <div role="alert" className="rounded-xl border p-8"><h1 className="text-xl font-semibold">Connection could not start</h1><p className="my-4 text-sm text-slate-600">{message}</p><Link href="/connect-ai" className="text-sm underline">Back to your AI connections</Link></div>; }
export default function Authorize({searchParams}:{searchParams:Promise<Params>}) {return <main className="mx-auto max-w-xl px-6 py-16"><Suspense fallback={<p>Loading connection request...</p>}><Consent searchParams={searchParams} /></Suspense></main>;}
