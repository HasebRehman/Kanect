"use server";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {adminClient} from "@/lib/supabase/admin";
export async function saveAppSharing(form:FormData){
 const {data:{user},error}=await(await createClient()).auth.getUser();
 if(error||!user)redirect("/login");
 const {error:saveError}=await adminClient().from("ai_app_sharing").upsert({user_id:user.id,enabled:form.get("enabled")==="on",calendar_actions:form.get("calendar_actions")==="on",updated_at:new Date().toISOString()});
 redirect(`/dashboard?ai_sharing=${saveError?"failed":"saved"}`);
}
