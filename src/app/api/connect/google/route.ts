import { CodeChallengeMethod } from "google-auth-library";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { googleClient, gmailScope } from "@/connectors/google/client";
import { getAuthEnv } from "@/lib/supabase/env";
import { encryptToken } from "@/lib/token-crypto";

export async function GET() {
  const origin = getAuthEnv().NEXT_PUBLIC_APP_URL;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", origin));
  try {
    const client = googleClient();
    const state = randomBytes(32).toString("hex");
    const pkce = await client.generateCodeVerifierAsync();
    const jar = await cookies();
    jar.set("kanect-google", encryptToken(JSON.stringify({ state, verifier: pkce.codeVerifier, user: user.id }), user.id), {
      httpOnly: true, secure: new URL(origin).protocol === "https:", sameSite: "lax", path: "/api/connect/google", maxAge: 600,
    });
    const response = NextResponse.redirect(client.generateAuthUrl({
      access_type: "offline", prompt: "consent", scope: [gmailScope], state,
      code_challenge: pkce.codeChallenge, code_challenge_method: CodeChallengeMethod.S256,
    }));
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch {
    return NextResponse.redirect(new URL("/dashboard?connection=setup", origin));
  }
}
