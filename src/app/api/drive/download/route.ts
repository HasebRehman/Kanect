import {connection} from "next/server";
import {downloadDrive} from "@/connectors/google/drive-transfer";
import {z} from "zod";
export async function GET(request:Request){
 await connection();
 try{const params=new URL(request.url).searchParams;const user=z.uuid().parse(params.get("user"));const ticket=z.string().min(1).max(4096).parse(params.get("ticket"));const result=await downloadDrive(user,ticket);
 const name=result.name.replace(/[\r\n]/g,"");
 return new Response(new Uint8Array(result.bytes),{headers:{"Content-Type":result.mime,"Content-Disposition":`attachment; filename="download"; filename*=UTF-8''${encodeURIComponent(name).replace(/'/g,"%27")}`,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Content-Security-Policy":"sandbox; default-src 'none'"}});
 }catch{return Response.json({error:"Download unavailable, expired or larger than 4 MiB. Ask your AI for a new link or open Drive."},{status:400,headers:{"Cache-Control":"no-store"}});}
}
