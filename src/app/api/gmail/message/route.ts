import { connection } from "next/server";
import { gmail } from "googleapis/build/src/apis/gmail/index.js";
import { createClient } from "@/lib/supabase/server";
import { getGmailClient } from "@/connectors/google/tokens";
import { formatMessage } from "@/connectors/google/gmail";
import { mailDocument, emailFrameDocument } from "@/connectors/google/mail-document";
import { getAppOrigin } from "@/lib/supabase/env";
const headers = {"Cache-Control":"private, no-store", Vary:"Cookie", "X-Content-Type-Options":"nosniff"};
export async function GET(request: Request) {
  await connection();
  const {data:{user},error} = await (await createClient()).auth.getUser();
  if(error || !user) return Response.json({error:"Sign in to view this email."},{status:401,headers});
  const id = new URL(request.url).searchParams.get("message_id");
  if(!id || !/^[\w-]{1,256}$/.test(id)) return Response.json({error:"Invalid message."},{status:400,headers});
  try {
    const api = gmail({version:"v1",auth:await getGmailClient(user.id)});
    const {data} = await api.users.messages.get({userId:"me",id,format:"full"});
    const rich = mailDocument(data);
    return Response.json({...formatMessage(data),attachments:rich.attachments,html_document:rich.html ? emailFrameDocument(rich.html,getAppOrigin()) : null},{headers});
  } catch {return Response.json({error:"This email could not load. Check your Gmail connection and try again."},{status:400,headers});}
}
