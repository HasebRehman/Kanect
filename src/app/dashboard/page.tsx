import { GmailCard } from "@/connectors/google/card";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";

async function Account() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile, error } = await supabase.from("profiles").select("id").eq("id", user.id).maybeSingle();
  return <>
    <p className="mt-4 text-muted-foreground">Signed in as {user.email}</p>
    {(error || !profile) && <p role="alert" className="mt-4 text-sm text-red-700">Your profile is not ready. Apply the profiles database migration, then reload this page.</p>}
    <div className="my-8"><GmailCard /></div><a href="/connect-ai" className="mb-7 inline-block rounded-lg bg-emerald-700 px-5 py-3 text-sm font-medium text-white">Connect your AI →</a>
    <form action={signOut}><Button type="submit" variant="outline">Sign out</Button></form>
  </>;
}
async function ConnectionMessage({ searchParams }: { searchParams: Promise<{ connection?: string }> }) {
  const { connection } = await searchParams;
  const messages: Record<string, string> = {
    connected: "Gmail connected successfully.", disconnected: "Gmail disconnected.",
    setup: "Configure the Google client, service role key, and encryption key in .env.local, then restart the app.",
    expired: "Connection request expired. Please try Connect Gmail again.",
    cancelled: "Google connection cancelled.", permission: "Allow read-only Gmail access to connect. Please try again.",
    storage: "Could not save the connection. Check the connections migration and service role configuration.",
    failed: "Could not connect Gmail. Check the Google client and redirect URL, then try again.",
    disconnect_failed: "Could not disconnect Gmail. Please try again; your connection has been kept for retry.",
  };
  return connection && messages[connection] ? <p role="status" className="my-4 rounded-lg border p-4 text-sm">{messages[connection]}</p> : null;
}
export default function Dashboard({ searchParams }: { searchParams: Promise<{ connection?: string }> }) {
  return <main className="mx-auto max-w-3xl px-6 py-20"><p className="mb-6 font-semibold text-emerald-700">KANECT</p><h1 className="text-3xl font-semibold">Your account</h1><Suspense fallback={null}><ConnectionMessage searchParams={searchParams} /></Suspense><Suspense fallback={<p className="mt-4">Loading your account...</p>}><Account /></Suspense></main>;
}
