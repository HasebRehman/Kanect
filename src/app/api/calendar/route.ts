import {connection} from "next/server";
import {calendar} from "googleapis/build/src/apis/calendar/index.js";
import {createClient} from "@/lib/supabase/server";
import {getCalendarClient} from "@/connectors/google/tokens";
import {calendarQuery,calendarReader} from "@/connectors/google/calendar";
const headers={"Cache-Control":"private, no-store",Vary:"Cookie","X-Content-Type-Options":"nosniff"};
export async function GET(request:Request){
 await connection();
 const {data:{user},error}=await(await createClient()).auth.getUser();
 if(error||!user)return Response.json({error:"Sign in to view your Calendar."},{status:401,headers});
 const parsed=calendarQuery.safeParse(Object.fromEntries(new URL(request.url).searchParams));
 if(!parsed.success)return Response.json({error:"Check the calendar, date and timezone."},{status:400,headers});
 try{
  const api=calendarReader(calendar({version:"v3",auth:await getCalendarClient(user.id)}));const input=parsed.data;
  const result=input.action==="calendars"?await api.calendars():input.action==="event"?await api.event(input.calendar_id,input.event_id!):await api.events(input);
  return Response.json(result,{headers});
 }catch(error){
  const status=(error as {response?:{status?:number}}).response?.status;
  return Response.json({error:status===404?"This event or calendar is no longer available.":"Calendar could not load. Check your connection and try again."},{status:status===404?404:400,headers});
 }
}
