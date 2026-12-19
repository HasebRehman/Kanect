import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { gmail } from "googleapis/build/src/apis/gmail/index.js";
import { createClient } from "@/lib/supabase/server";
import { getAuthEnv } from "@/lib/supabase/env";
import { adminClient } from "@/lib/supabase/admin";
import { getGmailClient } from "@/connectors/google/tokens";
import { gmailTools } from "@/connectors/google/gmail";
import { handleMcpRequest, ToolError } from "@/lib/mcp/server";


export async function POST(request: Request) {
  const env = getAuthEnv();
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(env.NEXT_PUBLIC_APP_URL).origin) return new Response("Origin not allowed", { status: 403 });
  let userId: string | undefined;
  const authorization = request.headers.get("authorization");
  if (authorization) {
    if (!authorization.startsWith("Bearer ")) return unauthorized();
    const auth = createSupabaseClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await auth.auth.getUser(authorization.slice(7));
    if (!error) userId = data.user?.id;
  } else {
    const auth = await createClient();
    const { data, error } = await auth.auth.getUser();
    if (!error) userId = data.user?.id;
  }
  if (!userId) return unauthorized();
  const id = userId;
  return handleMcpRequest(request, {
    tools: async () => {
      let client;
      try { client = await getGmailClient(id); }
      catch { throw new ToolError("Connect or reconnect Gmail from your Kanect dashboard, then try again."); }
      return gmailTools(gmail({ version: "v1", auth: client }));
    },
    audit: async tool => {
      const { error } = await adminClient().from("audit_log").insert({ user_id: id, tool_name: tool });
      if (error) throw new ToolError("Activity tracking is not ready. Apply the audit log database migration.");
    },
  });
}
function unauthorized() {
  return Response.json({ error: "Sign in to Kanect first. MCP OAuth for external clients will be added in Week 3." }, { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="kanect"', "Cache-Control": "no-store" } });
}
export function GET() { return new Response(null, { status: 405, headers: { Allow: "POST" } }); }
export function DELETE() { return new Response(null, { status: 405, headers: { Allow: "POST" } }); }
