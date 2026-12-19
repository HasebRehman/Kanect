import { oauth } from "@/lib/oauth/store";
import { oauthHeaders, oauthFailure, preflight, rateLimit, tokenForm } from "@/lib/oauth/http";
export async function POST(request: Request) {
  try { await rateLimit(request,"revoke",120); const {form,method}=await tokenForm(request); await oauth().revoke(form,method); return new Response(null,{status:200,headers:oauthHeaders}); }
  catch(error) { return oauthFailure(error); }
}
export const OPTIONS=preflight;
