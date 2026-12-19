import { Suspense } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { issuer, oauth } from "@/lib/oauth/store";
import { OAuthError } from "@/lib/oauth/core";
import { rateLimit } from "@/lib/oauth/http";
import { decideConsent } from "./actions";

type Params=Record<string,string|string[]|undefined>;
async function Consent({searchParams}:{searchParams:Promise<Params>}) {
  const params=await searchParams;
  let id=typeof params.request==="string"?params.request:undefined;
  let failure="";
  if(!id) {
    try {
      const input: Record<string,string>={};
      for(const [key,value] of Object.entries(params)) { if(Array.isArray(value)) throw new OAuthError("invalid_request","Duplicate parameters are not allowed."); if(value!==undefined) input[key]=value; }
      const requestHeaders=await headers();
      await rateLimit(new Request(`${issuer()}/authorize`,{headers:new Headers(requestHeaders)}),"authorize",120);
      id=(await oauth().start(input)).id;
    } catch(error) { failure=error instanceof OAuthError?error.message:"Unable to start authorization. Check the connection URL and OAuth database migration."; }
    if(id) redirect(`/authorize?request=${id}`);
  }
  if(!id) return <ErrorMessage message={failure || "Invalid authorization request."} />;
  let details;
  try { details=await oauth().request(id); } catch { return <ErrorMessage message="This connection request expired or is unavailable. Start again from your AI app." />; }
  const auth=await createClient(); const {data:{user}}=await auth.auth.getUser();
  if(!user) redirect(`/login?return_to=${encodeURIComponent(`/authorize?request=${id}`)}`);
  const {client,request}=details;
  return <div className="rounded-2xl border bg-white p-8 shadow-sm">
    <p className="text-sm font-semibold text-emerald-700">KANECT · PERMISSION REQUEST</p>
    <h1 className="mt-5 text-3xl font-semibold tracking-tight">Connect {client.client_name}?</h1>
    <p className="mt-4 text-sm leading-7 text-slate-600">You are signed in as <strong>{user.email}</strong>. Allow this app to search and read the Gmail account you connected to Kanect.</p>
    <ul className="my-6 space-y-3 rounded-xl bg-emerald-50 p-5 text-sm text-emerald-900"><li>✓ Search emails and read message content</li><li>✓ View Gmail labels, unread mail, and spam</li><li>Sending, changing, and deleting emails are disabled.</li></ul>
    <p className="text-xs leading-6 text-slate-500">App names are supplied by the client and are not verified. Continue only if you started this connection from an app you trust.</p>
    <p className="mt-3 break-all rounded-lg border p-3 text-xs text-slate-600">Returning to: <strong>{new URL(request.redirect_uri).host}</strong></p>
    <p className="mt-4 text-xs leading-6 text-slate-500">The AI provider can process email content returned by these tools under its own policies. Access lasts up to 30 days unless revoked. You can remove it from Connect your AI.</p>
    <form action={decideConsent} className="mt-7 flex flex-wrap gap-3"><input type="hidden" name="request" value={id} /><button name="decision" value="allow" className="rounded-lg bg-emerald-700 px-5 py-3 text-sm font-medium text-white">Allow read access</button><button name="decision" value="deny" className="rounded-lg border px-5 py-3 text-sm">Cancel</button></form>
  </div>;
}
function ErrorMessage({message}:{message:string}) { return <div role="alert" className="rounded-xl border p-8"><h1 className="text-xl font-semibold">Connection could not start</h1><p className="my-4 text-sm text-slate-600">{message}</p><Link href="/connect-ai" className="text-sm underline">Back to your AI connections</Link></div>; }
export default function Authorize({searchParams}:{searchParams:Promise<Params>}) {return <main className="mx-auto max-w-xl px-6 py-16"><Suspense fallback={<p>Loading connection request...</p>}><Consent searchParams={searchParams} /></Suspense></main>;}
