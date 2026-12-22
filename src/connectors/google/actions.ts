"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { googleClient } from "./client";
import { decryptToken } from "@/lib/token-crypto";

async function disconnectService(service:"gmail"|"calendar"|"drive"|"tasks"|"contacts") {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  let result = "disconnected";
  try {
    const db = adminClient();
    const { data, error } = await db.from("connections").select("refresh_token_enc").eq("user_id", user.id).eq("service", service).eq("provider", "google").maybeSingle();
    if (error) throw new Error("Connection lookup failed");
    if (data) {
      const others=await db.from("connections").select("id",{head:true,count:"exact"}).eq("user_id",user.id).eq("provider","google").neq("service",service);
      if(others.error) throw new Error("Connection lookup failed");
      // Google revocation can revoke the entire client grant, including Gmail.
      // Retain that grant while another connected service still uses it.
      if(!others.count){
      const client = googleClient();
      try { await client.revokeToken(decryptToken(data.refresh_token_enc, user.id)); }
      catch (error) {
        // Already-invalid tokens are revoked; transient failures must be retried.
        const response = (error as { response?: { data?: { error?: string } } }).response;
        if (response?.data?.error !== "invalid_token") throw new Error("Revocation failed");
      }
      }
      const { error: deletion } = await db.from("connections").delete().eq("user_id", user.id).eq("provider", "google").eq("service", service);
      if (deletion) throw new Error("Deletion failed");
    }
  } catch { result = "disconnect_failed"; }
  redirect(`/dashboard?connection=${result}&service=${service}`);
}
export async function disconnectGmail(){return disconnectService("gmail");}
export async function disconnectCalendar(){return disconnectService("calendar");}

export async function disconnectDrive(){return disconnectService("drive");}

export async function disconnectTasks(){return disconnectService("tasks");}
export async function disconnectContacts(){return disconnectService("contacts");}
