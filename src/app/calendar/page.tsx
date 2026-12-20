import {Suspense} from "react";
import {LogOut} from "lucide-react";
import {createClient} from "@/lib/supabase/server";
import {signOut} from "@/app/auth/actions";
import {WorkspaceHeader} from "@/components/workspace-header";
import {CalendarView} from "./view";
import "@/components/workspace-header.css";
import "./calendar.css";
async function Schedule(){
 const {data:{user}}=await(await createClient()).auth.getUser();
 if(!user)return <CalendarView header={<WorkspaceHeader/>}/>;
 const fullName=typeof user.user_metadata.full_name==="string"?user.user_metadata.full_name:typeof user.user_metadata.name==="string"?user.user_metadata.name:"";
 const name=fullName.trim().split(/\s+/)[0]||user.email?.split("@")[0]||"Your account";
 const initials=fullName.trim()?fullName.trim().split(/\s+/).slice(0,2).map(word=>word[0]).join("").toUpperCase():name.slice(0,2).toUpperCase();
 return <CalendarView header={<WorkspaceHeader profile={{name,initials,email:user.email??""}} signOutControl={<form action={signOut}><button type="submit"><LogOut size={16}/>Sign out</button></form>}/>}/>;
}
export default function CalendarPage(){return <Suspense fallback={<main className="cal-app"><p role="status">Loading your calendar…</p></main>}><Schedule/></Suspense>;}
