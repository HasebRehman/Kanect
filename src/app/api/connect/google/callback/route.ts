import {workspaceScopes} from "@/connectors/google/workspace-core";
import {driveScope} from "@/connectors/google/drive-core";
import {drive} from "googleapis/build/src/apis/drive/index.js";
import { safeSetupReturn } from "@/lib/oauth/login-return";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { getAuthEnv } from "@/lib/supabase/env";
import { encryptToken, decryptToken } from "@/lib/token-crypto";
import { googleClient, gmailScope } from "@/connectors/google/client";
import { manageScope, fullMailScope } from "@/connectors/google/mail-actions-core";
import { hasCalendarAccess } from "@/connectors/google/calendar-scopes";
import { calendar } from "googleapis/build/src/apis/calendar/index.js";

const attemptSchema = z.object({ state: z.string().length(64), verifier: z.string().min(32), user: z.uuid(), service:z.enum(["gmail","calendar","drive","tasks","contacts"]).default("gmail"), manage: z.boolean().default(false), permanent:z.boolean().default(false), return_to: z.string().refine(value=>!!safeSetupReturn(value)).optional() });
export async function GET(request: Request) {
  await connection();
  const origin = getAuthEnv().NEXT_PUBLIC_APP_URL;
  let returnTo="/dashboard";
  let service="gmail";
  const finish = (status: string) => {
    const target=new URL(returnTo,origin);
    target.searchParams.set("connection",status);
    target.searchParams.set("service",service);
    const response = NextResponse.redirect(target);
    response.headers.set("Cache-Control", "no-store");
    return response;
  };
  const jar = await cookies();
  const attempt = jar.get("kanect-google")?.value;
  jar.delete({ name: "kanect-google", path: "/api/connect/google" });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", origin));
  try {
    if (!attempt) return finish("expired");
    const saved = attemptSchema.parse(JSON.parse(decryptToken(attempt, user.id)));
    const params = new URL(request.url).searchParams;
    if (saved.user !== user.id || params.get("state") !== saved.state) return finish("expired");
    service=saved.service;
    if(saved.return_to) returnTo=saved.return_to;
    if (params.has("error")) return finish("cancelled");
    const code = z.string().min(1).parse(params.get("code"));
    const client = googleClient();
    const { tokens } = await client.getToken({ code, codeVerifier: saved.verifier });
    const scopes = (tokens.scope ?? "").split(" ");
    const allowed = saved.service==="tasks"||saved.service==="contacts"?scopes.includes(workspaceScopes[saved.service]):saved.service==="drive" ? scopes.includes(driveScope) : saved.service==="calendar" ? hasCalendarAccess(scopes) : saved.permanent ? scopes.includes(fullMailScope) : saved.manage ? scopes.includes(manageScope)||scopes.includes(fullMailScope) : scopes.includes(gmailScope) || scopes.includes(manageScope)||scopes.includes(fullMailScope);
    if (!allowed || !tokens.access_token || !tokens.refresh_token) return finish("permission");
    if(saved.service==="calendar") {
      client.setCredentials(tokens);
      // Read-only probe confirms the enabled API and granted calendar access.
      await calendar({version:"v3",auth:client}).calendarList.list({maxResults:1});
    }
    if(saved.service==="drive"){client.setCredentials(tokens);await drive({version:"v3",auth:client}).files.list({pageSize:1,fields:"files(id)"});}
    const db = adminClient();
    const { error } = await db.from("connections").upsert({
      user_id: user.id, provider: "google", service: saved.service, scopes,
      access_token_enc: encryptToken(tokens.access_token, user.id),
      refresh_token_enc: encryptToken(tokens.refresh_token, user.id),
      expires_at: new Date(tokens.expiry_date ?? Date.now() + 3600_000).toISOString(), status: "connected",
    }, { onConflict: "user_id,provider,service" });
    if (error) return finish("storage");
    return finish("connected");
  } catch { return finish("failed"); }
}
