import { connection } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { runDueLinkedIn } from "@/connectors/linkedin/service";
export const maxDuration=300;
export async function GET(request:Request){
 await connection();
 const secret=process.env.CRON_SECRET;const supplied=request.headers.get("authorization")??"";
 const expected=`Bearer ${secret}`;if(!secret||Buffer.byteLength(supplied)!==Buffer.byteLength(expected)||!timingSafeEqual(Buffer.from(supplied),Buffer.from(expected)))return new Response(null,{status:401});
 try{return Response.json(await runDueLinkedIn(),{headers:{"Cache-Control":"no-store"}});}catch{return Response.json({error:"Scheduler storage unavailable"},{status:503});}
}
