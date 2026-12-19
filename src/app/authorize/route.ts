import { connection } from "next/server";
import { authorizationEntry } from "@/lib/oauth/authorization-entry";
import { issuer,oauth } from "@/lib/oauth/store";
import { oauthFailure,rateLimit } from "@/lib/oauth/http";
import { createClient } from "@/lib/supabase/server";

export async function GET(request:Request) {
  await connection();
  try {
    return await authorizationEntry(request,{
      origin:issuer(),service:oauth(),
      signedIn:async()=>{const auth=await createClient();const{data:{user}}=await auth.auth.getUser();return !!user;},
      checkRate:()=>rateLimit(request,"authorize",120),
    });
  }catch(error){return oauthFailure(error);}
}
