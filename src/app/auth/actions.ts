"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { safeLoginReturn } from "@/lib/oauth/login-return";
import { createClient } from "@/lib/supabase/server";
import { getAuthEnv } from "@/lib/supabase/env";

export async function signIn(form: FormData) {
  const returnTo=safeLoginReturn(form.get("return_to"));
  const jar=await cookies();
  jar.set("kanect-login-return",returnTo,{httpOnly:true,sameSite:"lax",secure:new URL(getAuthEnv().NEXT_PUBLIC_APP_URL).protocol==="https:",path:"/auth",maxAge:900});
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: new URL("/auth/callback", getAuthEnv().NEXT_PUBLIC_APP_URL).toString() },
  });
  if (error || !data.url) redirect("/login?error=signin");
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) redirect("/login?error=signout");
  redirect("/login");
}
