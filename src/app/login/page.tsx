import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { safeLoginReturn } from "@/lib/oauth/login-return";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { signIn } from "@/app/auth/actions";

async function LoginForm({ searchParams }: { searchParams: Promise<{ error?: string; return_to?: string }> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect(safeLoginReturn(params.return_to));
  return <>
    {params.error && <p role="alert" className="mb-5 text-sm text-red-700">Sign-in could not complete. Please try again. If this continues, check the Google provider and redirect URL settings.</p>}
    <form action={signIn}><input type="hidden" name="return_to" value={safeLoginReturn(params.return_to)} /><Button type="submit">Continue with Google</Button></form>
  </>;
}
export default function Login({ searchParams }: { searchParams: Promise<{ error?: string; return_to?: string }> }) {
  return <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6">
    <Link href="/" aria-label="Kanect home" className="mb-8 flex w-fit items-center gap-3 text-2xl font-semibold tracking-tight text-[#294233]"><BrandMark size={46}/>kanect<span className="-ml-3 text-[#78976a]">.</span></Link>
    <h1 className="text-3xl font-semibold">Welcome to Kanect</h1>
    <p className="my-6 text-muted-foreground">Sign in to manage your app connections.</p>
    <Suspense fallback={<p>Loading sign-in...</p>}><LoginForm searchParams={searchParams} /></Suspense>
  </main>;
}
