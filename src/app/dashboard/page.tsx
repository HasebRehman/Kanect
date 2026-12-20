import { saveAppSharing } from "@/app/authorize/sharing-actions";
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

type SearchParams=Promise<{connection?:string;service?:string;ai_sharing?:string}>;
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
  const[profile,gmail,grants,sharing,params,calendar]=await Promise.all([
    db.from("profiles").select("id").eq("id",user.id).maybeSingle(),
    db.from("connections").select("status,scopes").eq("user_id",user.id).eq("provider","google").eq("service","gmail").maybeSingle(),
    db.from("mcp_grants").select("id",{head:true,count:"exact"}).eq("user_id",user.id).eq("resource",`${getAppOrigin()}/api/mcp`).is("revoked_at",null).gt("expires_at",new Date().toISOString()),
    db.from("ai_app_sharing").select("enabled,calendar_actions").eq("user_id",user.id).maybeSingle(),
    searchParams,
    db.from("connections").select("status,scopes").eq("user_id",user.id).eq("provider","google").eq("service","calendar").maybeSingle(),
  ]);
  const fullName=typeof user.user_metadata.full_name==="string"?user.user_metadata.full_name:typeof user.user_metadata.name==="string"?user.user_metadata.name:"";
  const firstName=fullName.trim().split(/\s+/)[0]||user.email?.split("@")[0]||"there";
  const initials=fullName.trim()?fullName.trim().split(/\s+/).slice(0,2).map((word:string)=>word[0]).join("").toUpperCase():firstName.slice(0,2).toUpperCase();
  const gmailStatus:DashboardProps["gmailStatus"]=gmail.error?"unavailable":!gmail.data?"missing":gmail.data.status==="connected"?"connected":"reconnect";
  const calendarStatus:DashboardProps["calendarStatus"]=calendar.error?"unavailable":!calendar.data?"missing":calendar.data.status==="connected"&&hasCalendarAccess(calendar.data.scopes)?"connected":"reconnect";
  const notice=params.connection?messages[params.connection]:undefined;
  const calendarNotice=notice&&params.service==="calendar"?{...notice,message:params.connection==="connected"?"Google Calendar connected. Your connection is ready.":notice.message.replaceAll("Gmail","Google Calendar").replace("Your inbox is ready when you are.","Your connection is ready.")}:notice;
  return <DashboardView sharingControl={<form action={saveAppSharing}><label><input type="checkbox" name="enabled" defaultChecked={sharing.data?.enabled===true}/> Automatically share connected apps with all my connected AI apps</label><label><input type="checkbox" name="calendar_actions" defaultChecked={sharing.data?.calendar_actions===true}/> Allow my connected AI apps to create, edit and delete Calendar events after confirmation</label><p>New apps you connect to Kanect become readable through your existing AI connections. This does not grant new send, edit or delete permissions.</p>{sharing.error&&<p role="alert">Apply the AI app sharing database migration before saving.</p>}{params.ai_sharing&&<p role="status">{params.ai_sharing==="saved"?"Sharing preference saved.":"Sharing could not be saved. Apply the latest migration and retry."}</p>}<button className="dash-button dash-button-primary" type="submit">Save preference</button></form>} calendarStatus={calendarStatus} calendarDisconnectControl={<form action={disconnectCalendar}><button className="dash-disconnect" type="submit"><Unplug size={13}/>Disconnect Calendar</button></form>} canPermanentDelete={gmailStatus==="connected"&&gmail.data?.scopes.includes(fullMailScope)} canManage={gmailStatus==="connected"&&hasMailManagement(gmail.data?.scopes??[])} email={user.email??"Your account"} firstName={firstName} initials={initials} gmailStatus={gmailStatus} aiConnections={grants.error?null:grants.count??0} profileReady={!profile.error&&!!profile.data} notice={calendarNotice}
    signOutControl={<form action={signOut}><button className="dash-signout" type="submit" title="Sign out" aria-label="Sign out"><LogOut size={16}/><span>Sign out</span></button></form>}
    disconnectControl={<form action={disconnectGmail}><button className="dash-disconnect" type="submit"><Unplug size={13}/>Disconnect Gmail</button></form>}
  />;
}
export default function Dashboard({searchParams}:{searchParams:SearchParams}){return <Suspense fallback={<DashboardSkeleton/>}><Account searchParams={searchParams}/></Suspense>;}
