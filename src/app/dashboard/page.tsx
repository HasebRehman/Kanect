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
    <div className="my-8 rounded-xl border p-6"><h2 className="font-medium">Your connections</h2><p className="mt-2 text-muted-foreground">Gmail, Drive, and Calendar connections are coming in the next section.</p></div>
    <form action={signOut}><Button type="submit" variant="outline">Sign out</Button></form>
  </>;
}
export default function Dashboard() {
  return <main className="mx-auto max-w-3xl px-6 py-20"><p className="mb-6 font-semibold text-emerald-700">KANECT</p><h1 className="text-3xl font-semibold">Your account</h1><Suspense fallback={<p className="mt-4">Loading your account...</p>}><Account /></Suspense></main>;
}
