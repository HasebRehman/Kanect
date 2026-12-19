import { NextResponse } from "next/server.js";
import { OAuthError, type oauthService } from "./core.ts";

type AuthorizationService=Pick<ReturnType<typeof oauthService>,"start"|"request">;
type EntryDependencies={origin:string;service:AuthorizationService;signedIn:()=>Promise<boolean>;checkRate:()=>Promise<void>};
// OAuth clients need an actual Location header, not an HTML/RSC redirect instruction.
export async function authorizationEntry(request: Request,deps:EntryDependencies) {
  if(request.url.length>16384)throw new OAuthError("invalid_request","Authorization request is too large.",413);
  const params:Record<string,string>={};
  for(const[key,value]of new URL(request.url).searchParams){if(key in params)throw new OAuthError("invalid_request","Duplicate parameters are not allowed.");params[key]=value;}
  let id=params.request;
  if(id){await deps.service.request(id);}else{await deps.checkRate();id=(await deps.service.start(params)).id;}
  const consent=`/oauth/consent?request=${id}`;
  const target=await deps.signedIn()?consent:`/login?return_to=${encodeURIComponent(consent)}`;
  const response=NextResponse.redirect(new URL(target,deps.origin),302);
  response.headers.set("Cache-Control","private, no-store");
  response.headers.set("Referrer-Policy","no-referrer");
  return response;
}
