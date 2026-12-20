import { connection } from "next/server";
import { issuer } from "@/lib/oauth/store";
import { READ_SCOPE, ACTION_SCOPE, DELETE_SCOPE, CALENDAR_READ_SCOPE, APPS_READ_SCOPE } from "@/lib/oauth/core";
import { oauthHeaders, preflight } from "@/lib/oauth/http";
export async function GET() {
  await connection();
  const base=issuer();
  return Response.json({ issuer:base, authorization_endpoint:`${base}/authorize`, token_endpoint:`${base}/token`, registration_endpoint:`${base}/register`, revocation_endpoint:`${base}/revoke`,
    response_types_supported:["code"], grant_types_supported:["authorization_code","refresh_token"], token_endpoint_auth_methods_supported:["none","client_secret_post","client_secret_basic"],
    code_challenge_methods_supported:["S256"], scopes_supported:[READ_SCOPE,ACTION_SCOPE,DELETE_SCOPE,CALENDAR_READ_SCOPE,APPS_READ_SCOPE], authorization_response_iss_parameter_supported:true, client_id_metadata_document_supported:false,
  },{headers:oauthHeaders});
}
export const OPTIONS=preflight;
