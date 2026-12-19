import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { decryptToken, encryptToken } from "@/lib/token-crypto";
import { googleClient } from "./client";

// Only call with a server-verified hub user ID. Never accept a tool-supplied user ID.
export async function getGmailClient(userId: string) {
  const db = adminClient();
  const query = () => db.from("connections").select("*").eq("user_id", userId).eq("provider", "google").eq("service", "gmail");
  const { data, error } = await query().single();
  if (error || !data) throw new Error("Connect Gmail first.");
  if (data.status !== "connected") throw new Error("Reconnect Gmail to continue.");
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
        throw new Error("Gmail access expired. Please reconnect Gmail.");
      }
      throw new Error("Gmail is temporarily unavailable. Please try again.");
    }
  }
  return client;
}
