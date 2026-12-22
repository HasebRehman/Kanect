import {workspaceScopes,type WorkspaceService} from "./workspace-core";
import {driveScope} from "./drive-core";
import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { decryptToken, encryptToken } from "@/lib/token-crypto";
import { googleClient } from "./client";

// Only call with a server-verified hub user ID. Never accept a tool-supplied user ID.
async function getGoogleServiceClient(userId: string, service: "gmail"|"calendar"|"drive"|"tasks"|"contacts") {
  const label=service==="tasks"?"Google Tasks":service==="contacts"?"Google Contacts":service==="drive"?"Google Drive":service==="calendar"?"Google Calendar":"Gmail";
  const db = adminClient();
  const query = () => db.from("connections").select("*").eq("user_id", userId).eq("provider", "google").eq("service", service);
  const { data, error } = await query().single();
  if (error || !data) throw new Error(`Connect ${label} first.`);
  if((service==="tasks"||service==="contacts")&&!data.scopes.includes(workspaceScopes[service]))throw new Error("Reconnect and approve required permission.");
  if(service==="drive"&&!data.scopes.includes(driveScope))throw new Error("Reconnect Drive and approve full Drive access.");
  if (data.status !== "connected") throw new Error(`Reconnect ${label} to continue.`);
  const client = googleClient();
  client.setCredentials({ access_token: decryptToken(data.access_token_enc, userId), refresh_token: decryptToken(data.refresh_token_enc, userId), expiry_date: Date.parse(data.expires_at) });
  if (Date.parse(data.expires_at) < Date.now() + 60_000) {
    try {
      const { credentials } = await client.refreshAccessToken();
      if (!credentials.access_token) throw new Error("No access token");
      const { error: saveError } = await db.from("connections").update({
        access_token_enc: encryptToken(credentials.access_token, userId),
        refresh_token_enc: credentials.refresh_token ? encryptToken(credentials.refresh_token, userId) : data.refresh_token_enc,
        expires_at: new Date(credentials.expiry_date ?? Date.now() + 3600_000).toISOString(),
      }).eq("id", data.id).eq("user_id", userId);
      if (saveError) throw new Error("Refresh storage failed");
    } catch (error) {
      const code = (error as { response?: { data?: { error?: string } } }).response?.data?.error;
      if (code === "invalid_grant") {
        await db.from("connections").update({ status: "reconnect_needed" }).eq("id", data.id).eq("user_id", userId);
        throw new Error(`${label} access expired. Please reconnect.`);
      }
      throw new Error(`${label} is temporarily unavailable. Please try again.`);
    }
  }
  return client;
}

export async function getGmailClient(userId:string){return getGoogleServiceClient(userId,"gmail");}
export async function getCalendarClient(userId:string){return getGoogleServiceClient(userId,"calendar");}

export async function getDriveClient(userId:string){return getGoogleServiceClient(userId,"drive");}

export async function getWorkspaceClient(userId:string,service:WorkspaceService){return getGoogleServiceClient(userId,service==="docs"||service==="sheets"?"drive":service);}
