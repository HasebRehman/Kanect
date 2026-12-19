import { connection } from "next/server";
import { cookies } from "next/headers";
import { safeLoginReturn } from "@/lib/oauth/login-return";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthEnv } from "@/lib/supabase/env";

export async function GET(request: Request) {
  await connection();
  const params = new URL(request.url).searchParams;
  const code = params.get("code");
  const flowId = params.get("sb_flow_id");
  const origin = getAuthEnv().NEXT_PUBLIC_APP_URL;
  const jar=await cookies();
  const returnTo=safeLoginReturn(jar.get("kanect-login-return")?.value);
  jar.delete({name:"kanect-login-return",path:"/auth"});
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
    if (error) console.error("[auth/callback] Session exchange failed", { code: error.code, status: error.status, name: error.name });
    if (!error) {
      const response = NextResponse.redirect(new URL(returnTo, origin));
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
  }
  return NextResponse.redirect(new URL("/login?error=callback", origin));
}
