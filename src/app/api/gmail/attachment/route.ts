import { connection } from "next/server";
import { gmail } from "googleapis/build/src/apis/gmail/index.js";
import { createClient } from "@/lib/supabase/server";
import { getGmailClient } from "@/connectors/google/tokens";
import { messageParts } from "@/connectors/google/mail-document";
const headers = {"Cache-Control":"private, no-store", Vary:"Cookie", "X-Content-Type-Options":"nosniff", "Content-Security-Policy":"default-src 'none'; sandbox"};
export async function GET(request:Request) {
  await connection();
  const {data:{user},error} = await (await createClient()).auth.getUser();
  if(error||!user) return new Response("Sign in to download this file.",{status:401,headers});
  const params=new URL(request.url).searchParams; const id=params.get("message_id"); const partId=params.get("part_id");
  if(!id||!/^[\w-]{1,256}$/.test(id)||partId===null||partId.length>128||!/^\d*(\.\d+)*$/.test(partId)) return new Response("Invalid file.",{status:400,headers});
  try {
    const api=gmail({version:"v1",auth:await getGmailClient(user.id)});
    const {data}=await api.users.messages.get({userId:"me",id,format:"full"});
    const part=messageParts(data.payload).find(p=>(p.partId??"")===partId && (p.filename||p.body?.attachmentId));
    if(!part) return new Response("File not found.",{status:404,headers});
    if((part.body?.size??0)>25_000_000) return new Response("This file is too large. Download it in Gmail.",{status:413,headers});
    const encoded=part.body?.attachmentId ? (await api.users.messages.attachments.get({userId:"me",messageId:id,id:part.body.attachmentId})).data.data : part.body?.data;
    if(!encoded) return new Response("File unavailable.",{status:404,headers});
    const bytes=Buffer.from(encoded,"base64url");
    if(bytes.length>25_000_000) return new Response("This file is too large. Download it in Gmail.",{status:413,headers});
    const inline=params.get("inline")==="1"&&/^image\/(png|jpeg|gif|webp|avif)$/i.test(part.mimeType??"");
    const name=(part.filename||"attachment").replace(/[\r\n"\\]/g,"_");
    return new Response(bytes,{headers:{...headers,"Content-Type":inline?part.mimeType!:"application/octet-stream","Content-Disposition":`${inline?"inline":"attachment"}; filename="attachment"; filename*=UTF-8''${encodeURIComponent(name)}`}});
  } catch {return new Response("File could not load. Try again.",{status:400,headers});}
}
