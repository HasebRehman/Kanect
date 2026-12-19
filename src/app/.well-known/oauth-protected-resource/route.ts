import { issuer } from "@/lib/oauth/store";
import { READ_SCOPE } from "@/lib/oauth/core";
import { oauthHeaders, preflight } from "@/lib/oauth/http";
export function GET() {
  const base=issuer();
  return Response.json({resource:`${base}/api/mcp`,authorization_servers:[base],scopes_supported:[READ_SCOPE],bearer_methods_supported:["header"],resource_name:"Kanect Gmail"},{headers:oauthHeaders});
}
export const OPTIONS=preflight;
