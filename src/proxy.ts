import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getAuthEnv } from "@/lib/supabase/env";

export async function proxy(request: NextRequest) {
  // The callback must exchange its code before refreshing an old session.
  // Invalid session cleanup can otherwise remove the pending PKCE verifier.
  if (request.nextUrl.pathname === "/auth/callback") {
    const response = NextResponse.next();
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  const env = getAuthEnv();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values) {
        values.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        values.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  await supabase.auth.getUser();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = { matcher: ["/dashboard/:path*", "/login", "/test-tools", "/gmail", "/calendar", "/authorize", "/oauth/consent", "/connect-ai", "/auth/:path*"] };
