import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { disconnectGmail } from "./actions";

export async function GmailCard() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return null;
  const { data, error } = await db.from("connections").select("status").eq("user_id", user.id).eq("provider", "google").eq("service", "gmail").maybeSingle();
  if (error) return <p role="alert">Gmail connections are not ready. Apply the connections database migration, then reload.</p>;
  return <div className="rounded-xl border p-6">
    <h2 className="font-semibold">Gmail</h2>
    <p className="mt-2 text-muted-foreground">Read and search your emails right here in Kanect.</p>
    <p className="my-4 text-sm">{data?.status === "connected" ? "Connected" : data ? "Reconnect needed" : "Not connected"}</p>
    {data?.status === "connected" && <p className="mb-4"><a href="/gmail" className="inline-block rounded-lg bg-emerald-700 px-5 py-3 text-sm font-medium text-white">Open inbox</a></p>}
    <div className="flex flex-wrap items-center gap-4">
      <a className="rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground" href="/api/connect/google">{data ? "Reconnect Gmail" : "Connect Gmail"}</a>
      {data && <form action={disconnectGmail}><Button variant="outline" type="submit">Disconnect Gmail</Button></form>}
    </div>
    <p className="mt-4 text-xs text-muted-foreground">During testing, Google access may expire after 7 days. Use Reconnect Gmail if needed.</p>
  </div>;
}
