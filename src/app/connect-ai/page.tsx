import { Suspense } from "react";
import { connection } from "next/server";
import { LogOut } from "lucide-react";
import { issuer } from "@/lib/oauth/store";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/auth/actions";
import { WorkspaceHeader, type WorkspaceProfile } from "@/components/workspace-header";
import { SetupWizard } from "./setup-wizard";
async function Setup(){
  await connection();
  let profile:WorkspaceProfile|undefined;
  try {
    const db=await createClient();const{data:{user}}=await db.auth.getUser();
    if(user){
      const fullName=typeof user.user_metadata.full_name==="string"?user.user_metadata.full_name:typeof user.user_metadata.name==="string"?user.user_metadata.name:"";
      const name=fullName.trim().split(/\s+/)[0]||user.email?.split("@")[0]||"Your account";
      const initials=fullName.trim()?fullName.trim().split(/\s+/).slice(0,2).map(word=>word[0]).join("").toUpperCase():name.slice(0,2).toUpperCase();
      profile={name,initials,email:user.email??"Your account"};
    }
  }catch{/* Public connection instructions remain available without a session. */}
  return <SetupWizard connectionUrl={`${issuer()}/api/mcp`} header={<WorkspaceHeader profile={profile} signOutControl={profile?<form action={signOut}><button type="submit" aria-label="Sign out"><LogOut size={16}/><span>Sign out</span></button></form>:undefined}/>}/>;
}
export default function ConnectAI(){return <Suspense fallback={null}><Setup/></Suspense>;}
