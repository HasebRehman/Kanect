import { connection } from "next/server";
import { cookies } from "next/headers";
import { safeLoginReturn } from "@/lib/oauth/login-return";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthEnv } from "@/lib/supabase/env";

export async function GET(request: Request) {
  await connection();
  const code = new URL(request.url).searchParams.get("code");
  const origin = getAuthEnv().NEXT_PUBLIC_APP_URL;
  const jar=await cookies();
  const returnTo=safeLoginReturn(jar.get("kanect-login-return")?.value);
  jar.delete({name:"kanect-login-return",path:"/auth"});
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const response = NextResponse.redirect(new URL(returnTo, origin));
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
  }
  return NextResponse.redirect(new URL("/login?error=callback", origin));
}
