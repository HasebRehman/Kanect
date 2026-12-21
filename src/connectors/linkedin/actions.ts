"use server";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { redirect } from "next/navigation";
export async function disconnectLinkedIn(){
 const{data:{user}}=await(await createClient()).auth.getUser();if(!user)redirect("/login");const db=adminClient();
 const cancelled=await db.from("linkedin_jobs").update({status:"cancelled"}).eq("user_id",user.id).in("status",["pending","scheduled"]);if(cancelled.error)redirect("/dashboard?linkedin=failed");
 const{error}=await db.from("linkedin_connections").delete().eq("user_id",user.id);redirect(error?"/dashboard?linkedin=failed":"/dashboard?linkedin=disconnected");
}
