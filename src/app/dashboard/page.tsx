import {workspaceScopes} from "@/connectors/google/workspace-core";
import {driveScope} from "@/connectors/google/drive-core";
import { hasCalendarAccess } from "@/connectors/google/calendar-scopes";
﻿import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LogOut, Unplug } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getAppOrigin } from "@/lib/supabase/env";
import { signOut } from "@/app/auth/actions";
import { disconnectGmail, disconnectCalendar } from "@/connectors/google/actions";
import { DashboardView, DashboardSkeleton, type DashboardProps } from "./dashboard-view";
import "./dashboard.css";
import "@/components/workspace-header.css";
import { hasMailManagement,fullMailScope } from "@/connectors/google/mail-actions-core";

type SearchParams=Promise<{connection?:string;service?:string;ai_sharing?:string;linkedin?:string;zoom?:string}>;
const messages:Record<string,{message:string;success:boolean}>={
  connected:{message:"Gmail is connected. Your inbox is ready when you are.",success:true},
  disconnected:{message:"Gmail disconnected. You can connect it again anytime.",success:true},
  setup:{message:"Gmail setup needs attention. Please check with the workspace owner.",success:false},
  expired:{message:"That connection request expired. Please try connecting Gmail again.",success:false},
  cancelled:{message:"Connection cancelled. You can try again whenever you’re ready.",success:false},
  permission:{message:"Approve Gmail access to use all email features with one connection.",success:false},
  storage:{message:"Your connection couldn’t be saved. Please try again or contact the workspace owner.",success:false},
  failed:{message:"Gmail couldn’t connect. Please try again.",success:false},
  disconnect_failed:{message:"Gmail couldn’t disconnect. Please try again; your connection is still available.",success:false},
};
async function Account({searchParams}:{searchParams:SearchParams}){
  const db=await createClient();const{data:{user}}=await db.auth.getUser();
  if(!user)redirect("/login");
  const[profile,gmail,grants,params,calendar,linkedin,drive,extra,zoom]=await Promise.all([
    db.from("profiles").select("id").eq("id",user.id).maybeSingle(),
    db.from("connections").select("status,scopes").eq("user_id",user.id).eq("provider","google").eq("service","gmail").maybeSingle(),
    db.from("mcp_grants").select("id",{head:true,count:"exact"}).eq("user_id",user.id).eq("resource",`${getAppOrigin()}/api/mcp`).is("revoked_at",null).gt("expires_at",new Date().toISOString()),
    searchParams,
    db.from("connections").select("status,scopes").eq("user_id",user.id).eq("provider","google").eq("service","calendar").maybeSingle(),
    db.from("linkedin_connections").select("expires_at").eq("user_id",user.id).maybeSingle(),
    db.from("connections").select("status,scopes").eq("user_id",user.id).eq("provider","google").eq("service","drive").maybeSingle(),
    db.from("connections").select("service,status,scopes").eq("user_id",user.id).eq("provider","google").in("service",["tasks","contacts"]),
    db.from("zoom_connections").select("status").eq("user_id",user.id).maybeSingle(),
  ]);
  const fullName=typeof user.user_metadata.full_name==="string"?user.user_metadata.full_name:typeof user.user_metadata.name==="string"?user.user_metadata.name:"";
  const firstName=fullName.trim().split(/\s+/)[0]||user.email?.split("@")[0]||"there";
  const initials=fullName.trim()?fullName.trim().split(/\s+/).slice(0,2).map((word:string)=>word[0]).join("").toUpperCase():firstName.slice(0,2).toUpperCase();
  const gmailStatus:DashboardProps["gmailStatus"]=gmail.error?"unavailable":!gmail.data?"missing":gmail.data.status==="connected"?"connected":"reconnect";
  const calendarStatus:DashboardProps["calendarStatus"]=calendar.error?"unavailable":!calendar.data?"missing":calendar.data.status==="connected"&&hasCalendarAccess(calendar.data.scopes)?"connected":"reconnect";
  const notice=params.connection?messages[params.connection]:undefined;
  const calendarNotice=notice&&params.service==="calendar"?{...notice,message:params.connection==="connected"?"Google Calendar connected. Your connection is ready.":notice.message.replaceAll("Gmail","Google Calendar").replace("Your inbox is ready when you are.","Your connection is ready.")}:notice&&params.service==="drive"?{...notice,message:notice.message.replaceAll("Gmail","Google Drive").replace("Your inbox is ready when you are.","Manage your files through your AI.")}:notice&&["tasks","contacts"].includes(params.service??"")?{...notice,message:notice.message.replaceAll("Gmail",params.service==="tasks"?"Google Tasks":"Google Contacts").replace("Your inbox is ready when you are.","Use it through your AI.")}:notice;
  const extraStatus=(service:"tasks"|"contacts")=>{const row=extra.data?.find(r=>r.service===service);return extra.error?"unavailable":!row?"missing":row.status==="connected"&&row.scopes.includes(workspaceScopes[service])?"connected":"reconnect";};
  return <DashboardView zoomStatus={zoom.error?"unavailable":!zoom.data?"missing":zoom.data.status==="connected"?"connected":"reconnect"} tasksStatus={extraStatus("tasks")} contactsStatus={extraStatus("contacts")} driveStatus={drive.error?"unavailable":!drive.data?"missing":drive.data.status==="connected"&&drive.data.scopes.includes(driveScope)?"connected":"reconnect"} linkedinStatus={linkedin.error?"unavailable":!linkedin.data?"missing":Date.parse(linkedin.data.expires_at)>new Date().getTime()?"connected":"reconnect"} calendarStatus={calendarStatus} calendarDisconnectControl={<form action={disconnectCalendar}><button className="dash-disconnect" type="submit"><Unplug size={13}/>Disconnect Calendar</button></form>} canPermanentDelete={gmailStatus==="connected"&&gmail.data?.scopes.includes(fullMailScope)} canManage={gmailStatus==="connected"&&hasMailManagement(gmail.data?.scopes??[])} email={user.email??"Your account"} firstName={firstName} initials={initials} gmailStatus={gmailStatus} aiConnections={grants.error?null:grants.count??0} profileReady={!profile.error&&!!profile.data} notice={params.zoom?{success:["connected","disconnected"].includes(params.zoom),message:params.zoom==="connected"?"Zoom connected. Use your AI to manage meetings.":params.zoom==="disconnected"?"Zoom disconnected.":params.zoom==="setup"?"Configure Zoom Client ID and Secret.":"Zoom could not connect. Check callback URL, six scopes and SQL migration."}:params.linkedin?{success:["connected","disconnected"].includes(params.linkedin),message:params.linkedin==="connected"?"LinkedIn connected. Manage posts through your AI.":params.linkedin==="disconnected"?"LinkedIn disconnected. Pending schedules cancelled.":params.linkedin==="setup"?"Configure LinkedIn Client ID and Secret, and enable the required Developer products.":"LinkedIn could not connect. Check products, callback URL and try again."}:calendarNotice}
    signOutControl={<form action={signOut}><button className="dash-signout" type="submit" title="Sign out" aria-label="Sign out"><LogOut size={16}/><span>Sign out</span></button></form>}
    disconnectControl={<form action={disconnectGmail}><button className="dash-disconnect" type="submit"><Unplug size={13}/>Disconnect Gmail</button></form>}
  />;
}
export default function Dashboard({searchParams}:{searchParams:SearchParams}){return <Suspense fallback={<DashboardSkeleton/>}><Account searchParams={searchParams}/></Suspense>;}
