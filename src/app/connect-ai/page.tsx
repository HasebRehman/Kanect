import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { issuer } from "@/lib/oauth/store";
import { revokeAI } from "@/app/authorize/actions";
import { CopyUrl } from "./copy-url";

async function Connections() {
  const auth=await createClient();const {data:{user}}=await auth.auth.getUser();
  if(!user) return <p className="text-sm text-slate-600"><Link href="/login" className="underline">Sign in</Link> to manage your AI connections.</p>;
  let data: {id:string;expires_at:string;mcp_clients:unknown}[] | null=null;
  let failed=false;
  try {
    const {data:rows,error}=await adminClient().from("mcp_grants").select("id,created_at,expires_at,mcp_clients(client_name)").eq("user_id",user.id).is("revoked_at",null).gt("expires_at",new Date().toISOString()).order("created_at",{ascending:false});
    if(error) throw new Error("Grants unavailable");
    data=rows;
  } catch { failed=true; }
  if(failed) return <p role="status" className="text-sm text-amber-800">AI connections are not ready. Run the MCP OAuth SQL migration to finish setup.</p>;
    if(!data?.length) return <p className="text-sm text-slate-500">No AI apps connected yet. After authorizing an app, it appears here.</p>;
    return <ul className="space-y-3">{data.map(grant=>{const client=grant.mcp_clients as unknown as {client_name:string}|null;return <li key={grant.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"><div><strong className="text-sm">{client?.client_name??"AI app"}</strong><p className="mt-1 text-xs text-slate-500">Read-only Gmail · Expires {new Date(grant.expires_at).toLocaleDateString("en-US")}</p></div><form action={revokeAI}><input type="hidden" name="grant_id" value={grant.id}/><button className="rounded-lg border px-3 py-2 text-xs">Revoke access</button></form></li>;})}</ul>;
}
async function Feedback({searchParams}:{searchParams:Promise<{error?:string;revoked?:string}>}) {const params=await searchParams;return params.error?<p role="alert" className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">The request expired or could not complete. Start the connection again from your AI app.</p>:params.revoked?<p role="status" className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-900">AI access revoked. Your Gmail connection in Kanect is unchanged.</p>:null;}
async function ConnectionGuide({searchParams}:{searchParams:Promise<{error?:string;revoked?:string}>}) {
  await connection();
  const base=issuer();const local=new URL(base).protocol!=="https:"||["localhost","127.0.0.1"].includes(new URL(base).hostname);
  return <main className="mx-auto max-w-4xl px-6 py-12 text-slate-800"><Link href="/dashboard" className="text-sm text-emerald-700">← Back to account</Link><p className="mt-10 text-xs font-semibold tracking-widest text-emerald-700">KANECT + YOUR AI</p><h1 className="mt-4 text-4xl font-semibold tracking-tight">Your mail. Your favorite AI.</h1><p className="mt-4 max-w-2xl text-sm leading-7 text-slate-500">Ask about unread emails, find an important message, or get a summary. Your AI reads your connected Gmail through Kanect, with your permission.</p>
    <div className="mt-8"><Suspense fallback={null}><Feedback searchParams={searchParams}/></Suspense></div>
    <section className="my-8 rounded-2xl border p-6"><h2 className="mb-4 font-semibold">One connection URL</h2><CopyUrl url={`${base}/api/mcp`}/>{local&&<p className="mt-4 rounded-lg bg-amber-50 p-4 text-sm leading-6 text-amber-900">Local testing only. Deploy Kanect on a public HTTPS URL before connecting cloud AI apps. Then update NEXT_PUBLIC_APP_URL and your Google/Supabase redirect settings.</p>}<p className="mt-4 text-xs leading-6 text-slate-500">Choose OAuth and automatic client registration (DCR). Do not use your Google client secret, Supabase key, or encryption key in an AI app. OAuth provides a separate connection for each user.</p></section>
    <div className="grid gap-5 md:grid-cols-3">
      <Guide title="ChatGPT" href="https://developers.openai.com/api/docs/guides/custom-mcp-server" steps={["Open ChatGPT Plugins and add a custom MCP server. Your account or workspace may show Apps instead.","Paste the URL, choose OAuth, and use dynamic client registration (DCR).","Create/install Kanect, sign in, allow read access, then select Kanect in your conversation."]}/>
      <Guide title="Claude" href="https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp" steps={["Open Connectors and add a custom web connector.","Paste the URL. Choose OAuth and Automatic registration (DCR).","Connect, sign in to Kanect, approve access, and enable Kanect in your chat."]}/>
      <Guide title="Gemini" href="https://developers.google.com/connected-apps/mcp/dev-mode/usage" steps={["Open Gemini Apps Developer Mode in the web app and create a custom MCP app.","Paste the public HTTPS URL and choose Dynamic Client Registration.","Sign in, approve access, save as Kanect, and select or @mention it in a chat."]}/>
    </div><p className="mt-4 text-xs leading-6 text-slate-500">Options and availability depend on your AI account, region, and workspace. Each link above opens the provider’s current setup guide.</p>
    <section className="my-10 rounded-2xl bg-emerald-50 p-6"><h2 className="font-semibold">Try asking</h2><ul className="mt-4 space-y-3 text-sm text-emerald-900"><li>“Use Kanect to summarize my last 5 unread emails.”</li><li>“Show today’s emails in my timezone, Asia/Karachi.”</li><li>“Find the latest email from GitHub.”</li><li>“Check my spam folder for important messages.”</li></ul><p className="mt-5 text-xs leading-6 text-emerald-800">Only Gmail read tools are available. Kanect does not send, delete, or mark emails as read. The AI provider can process the email content returned to it.</p></section>
    <section><h2 className="mb-5 text-xl font-semibold">Connected AI apps</h2><Suspense fallback={<p className="text-sm">Loading connections...</p>}><Connections/></Suspense></section>
  </main>;
}
function Guide({title,steps,href}:{title:string;steps:string[];href:string}) {return <section className="rounded-2xl border p-6"><h2 className="text-lg font-semibold">{title}</h2><ol className="mt-5 list-decimal space-y-4 pl-4 text-xs leading-6 text-slate-600">{steps.map(step=><li key={step}>{step}</li>)}</ol><a href={href} target="_blank" rel="noreferrer" className="mt-6 inline-block text-xs font-medium text-emerald-700 underline">Official setup guide ↗</a></section>;}

export default function ConnectAI({searchParams}:{searchParams:Promise<{error?:string;revoked?:string}>}) {
  return <Suspense fallback={<main className="mx-auto max-w-4xl px-6 py-12"><p>Loading AI connections...</p></main>}><ConnectionGuide searchParams={searchParams}/></Suspense>;
}
