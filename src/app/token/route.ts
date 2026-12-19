import { oauth } from "@/lib/oauth/store";
import { oauthHeaders, oauthFailure, preflight, rateLimit, tokenForm } from "@/lib/oauth/http";
export async function POST(request: Request) {
  try {
    await rateLimit(request,"token",240);
    const {form,method}=await tokenForm(request);
    return Response.json(await oauth().token(form,method),{headers:oauthHeaders});
  } catch(error) { return oauthFailure(error); }
}
export const OPTIONS=preflight;
