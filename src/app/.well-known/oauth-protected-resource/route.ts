import { connection } from "next/server";
import { issuer } from "@/lib/oauth/store";
import { READ_SCOPE, ACTION_SCOPE, DELETE_SCOPE, CALENDAR_READ_SCOPE, APPS_READ_SCOPE } from "@/lib/oauth/core";
import { oauthHeaders, preflight } from "@/lib/oauth/http";
export async function GET() {
  await connection();
  const base=issuer();
  return Response.json({resource:`${base}/api/mcp`,authorization_servers:[base],scopes_supported:[READ_SCOPE,ACTION_SCOPE,DELETE_SCOPE,CALENDAR_READ_SCOPE,APPS_READ_SCOPE],bearer_methods_supported:["header"],resource_name:"Kanect Gmail and Google Calendar"},{headers:oauthHeaders});
}
export const OPTIONS=preflight;
