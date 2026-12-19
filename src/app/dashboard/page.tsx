import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LogOut, Unplug } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getAppOrigin } from "@/lib/supabase/env";
import { signOut } from "@/app/auth/actions";
import { disconnectGmail } from "@/connectors/google/actions";
import { DashboardView, DashboardSkeleton, type DashboardProps } from "./dashboard-view";
import "./dashboard.css";
import { manageScope } from "@/connectors/google/mail-actions-core";

type SearchParams=Promise<{connection?:string}>;
const messages:Record<string,{message:string;success:boolean}>={
  connected:{message:"Gmail is connected. Your inbox is ready when you are.",success:true},
  disconnected:{message:"Gmail disconnected. You can connect it again anytime.",success:true},
  setup:{message:"Gmail setup needs attention. Please check with the workspace owner.",success:false},
  expired:{message:"That connection request expired. Please try connecting Gmail again.",success:false},
  cancelled:{message:"Connection cancelled. You can try again whenever you’re ready.",success:false},
  permission:{message:"Allow read-only Gmail access to finish connecting your inbox.",success:false},
  storage:{message:"Your connection couldn’t be saved. Please try again or contact the workspace owner.",success:false},
  failed:{message:"Gmail couldn’t connect. Please try again.",success:false},
  disconnect_failed:{message:"Gmail couldn’t disconnect. Please try again; your connection is still available.",success:false},
};
async function Account({searchParams}:{searchParams:SearchParams}){
  const db=await createClient();const{data:{user}}=await db.auth.getUser();
  if(!user)redirect("/login");
  const[profile,gmail,grants,activity,params]=await Promise.all([
    db.from("profiles").select("id").eq("id",user.id).maybeSingle(),
    db.from("connections").select("status,scopes").eq("user_id",user.id).eq("provider","google").eq("service","gmail").maybeSingle(),
    db.from("mcp_grants").select("id",{head:true,count:"exact"}).eq("user_id",user.id).eq("resource",`${getAppOrigin()}/api/mcp`).is("revoked_at",null).gt("expires_at",new Date().toISOString()),
    db.from("audit_log").select("id,tool_name,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(3),searchParams,
  ]);
  const fullName=typeof user.user_metadata.full_name==="string"?user.user_metadata.full_name:typeof user.user_metadata.name==="string"?user.user_metadata.name:"";
  const firstName=fullName.trim().split(/\s+/)[0]||user.email?.split("@")[0]||"there";
  const initials=fullName.trim()?fullName.trim().split(/\s+/).slice(0,2).map((word:string)=>word[0]).join("").toUpperCase():firstName.slice(0,2).toUpperCase();
  const gmailStatus:DashboardProps["gmailStatus"]=gmail.error?"unavailable":!gmail.data?"missing":gmail.data.status==="connected"?"connected":"reconnect";
  return <DashboardView canManage={gmailStatus==="connected"&&gmail.data?.scopes.includes(manageScope)} email={user.email??"Your account"} firstName={firstName} initials={initials} gmailStatus={gmailStatus} aiConnections={grants.error?null:grants.count??0} profileReady={!profile.error&&!!profile.data} activityAvailable={!activity.error} activity={(activity.data??[]).map(item=>({id:item.id,tool:item.tool_name,createdAt:item.created_at}))} notice={params.connection?messages[params.connection]:undefined}
    signOutControl={<form action={signOut}><button className="dash-signout" type="submit" title="Sign out" aria-label="Sign out"><LogOut size={16}/><span>Sign out</span></button></form>}
    disconnectControl={<form action={disconnectGmail}><button className="dash-disconnect" type="submit"><Unplug size={13}/>Disconnect Gmail</button></form>}
  />;
}
export default function Dashboard({searchParams}:{searchParams:SearchParams}){return <Suspense fallback={<DashboardSkeleton/>}><Account searchParams={searchParams}/></Suspense>;}
