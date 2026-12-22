import {workspaceScopes} from "@/connectors/google/workspace-core";
import {driveScope} from "@/connectors/google/drive-core";
import { safeSetupReturn } from "@/lib/oauth/login-return";
import { connection } from "next/server";
import { CodeChallengeMethod } from "google-auth-library";
import { randomBytes } from "node:crypto";
import { googleConsentRedirect } from "@/connectors/google/redirect";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { googleClient } from "@/connectors/google/client";
import { getAuthEnv } from "@/lib/supabase/env";
import { encryptToken } from "@/lib/token-crypto";
import { fullMailScope } from "@/connectors/google/mail-actions-core";
import { calendarScopes } from "@/connectors/google/calendar-scopes";

export async function GET(request: Request) {
  await connection();
  const origin = getAuthEnv().NEXT_PUBLIC_APP_URL;
  const requested=new URL(request.url).searchParams.get("service");
  const service = requested==="tasks"||requested==="contacts"?requested:new URL(request.url).searchParams.get("service") === "drive" ? "drive" : new URL(request.url).searchParams.get("service") === "calendar" ? "calendar" : "gmail";
  const returnTo=safeSetupReturn(new URL(request.url).searchParams.get("return_to"));
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL(returnTo?`/login?return_to=${encodeURIComponent(returnTo)}`:"/login", origin));
  try {
    const client = googleClient();
    const state = randomBytes(32).toString("hex");
    const pkce = await client.generateCodeVerifierAsync();
    const attempt = encryptToken(JSON.stringify({ state, verifier: pkce.codeVerifier, user: user.id, service, return_to: returnTo, manage: service==="gmail", permanent: service==="gmail" }), user.id);
    const response = googleConsentRedirect(client.generateAuthUrl({
      access_type: "offline", prompt: "consent", scope: service==="tasks"||service==="contacts"?[workspaceScopes[service]]:service==="drive" ? [driveScope] : service==="calendar" ? [...calendarScopes] : [fullMailScope], state,
      code_challenge: pkce.codeChallenge, code_challenge_method: CodeChallengeMethod.S256,
    }), attempt, new URL(origin).protocol === "https:");
    return response;
  } catch {
    return NextResponse.redirect(new URL(`/dashboard?connection=setup&service=${service}`, origin));
  }
}
