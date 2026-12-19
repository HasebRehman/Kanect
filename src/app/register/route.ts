import { oauth } from "@/lib/oauth/store";
import { oauthHeaders, oauthFailure, preflight, rateLimit, readBody } from "@/lib/oauth/http";
export async function POST(request: Request) {
  try {
    await rateLimit(request,"register",20);
    if(!request.headers.get("content-type")?.includes("application/json")) return Response.json({error:"invalid_request"},{status:400,headers:oauthHeaders});
    let input; try { input=JSON.parse(await readBody(request)); } catch { return Response.json({error:"invalid_request"},{status:400,headers:oauthHeaders}); }
    return Response.json(await oauth().register(input),{status:201,headers:oauthHeaders});
  } catch(error) { return oauthFailure(error); }
}
export const OPTIONS=preflight;
