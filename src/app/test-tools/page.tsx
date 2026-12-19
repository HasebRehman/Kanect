import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ToolTester } from "./tester";

async function AuthenticatedTester() {
  const auth = await createClient();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) redirect("/login");
  return <ToolTester />;
}
export default function TestTools() {
  return <main className="mx-auto max-w-4xl px-6 py-12"><Link href="/dashboard" className="underline">Back to account</Link><h1 className="my-6 text-3xl font-semibold">Test your Gmail tools</h1><Suspense fallback={<p>Loading...</p>}><AuthenticatedTester /></Suspense></main>;
}
