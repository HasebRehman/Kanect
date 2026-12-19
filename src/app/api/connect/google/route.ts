import { safeSetupReturn } from "@/lib/oauth/login-return";
import { connection } from "next/server";
import { CodeChallengeMethod } from "google-auth-library";
import { randomBytes } from "node:crypto";
import { googleConsentRedirect } from "@/connectors/google/redirect";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { googleClient, gmailScope } from "@/connectors/google/client";
import { getAuthEnv } from "@/lib/supabase/env";
import { encryptToken } from "@/lib/token-crypto";
import { manageScope } from "@/connectors/google/mail-actions-core";

export async function GET(request: Request) {
  await connection();
  const origin = getAuthEnv().NEXT_PUBLIC_APP_URL;
  const returnTo=safeSetupReturn(new URL(request.url).searchParams.get("return_to"));
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL(returnTo?`/login?return_to=${encodeURIComponent(returnTo)}`:"/login", origin));
  try {
    const client = googleClient();
    const existing = await supabase.from("connections").select("scopes").eq("user_id",user.id).eq("provider","google").eq("service","gmail").maybeSingle();
    if (existing.error) throw new Error("Permission lookup failed");
    const manage = new URL(request.url).searchParams.get("access") === "manage" || existing.data?.scopes.includes(manageScope);
    const state = randomBytes(32).toString("hex");
    const pkce = await client.generateCodeVerifierAsync();
    const attempt = encryptToken(JSON.stringify({ state, verifier: pkce.codeVerifier, user: user.id, return_to: returnTo, manage: !!manage }), user.id);
    const response = googleConsentRedirect(client.generateAuthUrl({
      access_type: "offline", prompt: "consent", scope: [manage ? manageScope : gmailScope], state,
      code_challenge: pkce.codeChallenge, code_challenge_method: CodeChallengeMethod.S256,
    }), attempt, new URL(origin).protocol === "https:");
    return response;
  } catch {
    return NextResponse.redirect(new URL("/dashboard?connection=setup", origin));
  }
}
