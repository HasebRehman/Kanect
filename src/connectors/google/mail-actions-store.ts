import "server-only";
import { createHash } from "node:crypto";
import { gmail } from "googleapis/build/src/apis/gmail/index.js";
import { adminClient } from "@/lib/supabase/admin";
import { getAppOrigin } from "@/lib/supabase/env";
import { encryptToken, decryptToken } from "@/lib/token-crypto";
import { getGmailClient } from "./tokens";
import { actionIdInput, prepareInput, prepareMailAction, executeMailAction, hasMailManagement, fullMailScope, MailActionError, type PreparedMailAction, type MailActionPreview } from "./mail-actions-core";

// Only create this service with a server-verified session/OAuth user, never a tool argument.
export function mailActions(userId: string, clientId?: string) {
  const db = adminClient();
  const own = () => {const query=db.from("mail_actions").select("*").eq("user_id",userId);return clientId?query.eq("client_id",clientId):query;};
  async function capability(includeMailbox = false) {
    const { data, error } = await db.from("connections").select("scopes,status").eq("user_id", userId).eq("provider", "google").eq("service", "gmail").maybeSingle();
    if (error) throw new MailActionError("Gmail permissions could not be checked. Try again.");
    let mailboxEmail: string | null = null;
    if (includeMailbox && data?.status === "connected") {
      try { const profile = await gmail({version:"v1",auth:await getGmailClient(userId)}).users.getProfile({userId:"me"}); mailboxEmail=profile.data.emailAddress??null; } catch { /* Metadata remains available when Google is temporarily unavailable. */ }
    }
    return { can_manage: data?.status === "connected" && hasMailManagement(data.scopes), can_permanent_delete:data?.status==="connected"&&data.scopes.includes(fullMailScope), ...(includeMailbox ? {mailbox_email:mailboxEmail} : {}) };
  }
  async function api(permanent=false) {
    const permissions=await capability();
    if(permanent&&!permissions.can_permanent_delete)throw new MailActionError("Google has not authorized permanent deletion. Reconnect Gmail once and approve the full mail permission, then ask again.");
    if (!permissions.can_manage) throw new MailActionError("Reconnect Gmail once from Kanect to enable all email features, then try again.");
    try { return gmail({ version: "v1", auth: await getGmailClient(userId) }); }
    catch { throw new MailActionError("Reconnect Gmail from your Kanect dashboard, then try again."); }
  }
  function preview(row: { id: string; status: string; expires_at: string; payload_enc: string }): MailActionPreview {
    return { id: row.id, status: row.status === "pending" && Date.parse(row.expires_at) <= Date.now() ? "expired" : row.status, expires_at: row.expires_at, action: JSON.parse(decryptToken(row.payload_enc, `${userId}:mail-action`)), review_url: `${getAppOrigin()}/gmail/actions/${row.id}` };
  }
  async function get(id: string) {
    actionIdInput.parse({ action_id: id });
    const { data, error } = await own().eq("id", id).maybeSingle();
    if (error) throw new MailActionError("Email actions are unavailable. Apply the mail actions database migration.");
    if (!data) throw new MailActionError("This action was not found for your signed-in account.");
    return preview(data);
  }
  async function prepare(input: unknown) {
    const args = prepareInput.parse(input);
    const requestKey=clientId?createHash("sha256").update(`${clientId}:${args.request_id}`).digest("hex"):args.request_id;
    const hash = createHash("sha256").update(JSON.stringify(args.action)).digest("hex");
    const existing = await own().eq("request_id", requestKey).maybeSingle();
    if (existing.error) throw new MailActionError("Email actions are unavailable. Apply the mail actions database migration.");
    if (existing.data) {
      if (existing.data.input_hash !== hash) throw new MailActionError("That request key belongs to a different action. Use a new request key.");
      return preview(existing.data);
    }
    const { count, error: countError } = await db.from("mail_actions").select("id", { count: "exact", head: true }).eq("user_id", userId).gt("created_at", new Date(Date.now() - 3600_000).toISOString());
    if (countError || (count ?? 0) >= 60) throw new MailActionError("Too many email action requests. Please try again later.");
    const action = await prepareMailAction(await api(args.action.kind==="permanent_delete"), args.action);
    const { data, error } = await db.from("mail_actions").insert({ user_id: userId, request_id: requestKey, input_hash: hash, ...(clientId?{client_id:clientId}:{}), kind: action.kind, payload_enc: encryptToken(JSON.stringify(action), `${userId}:mail-action`) }).select("*").single();
    if (error) {
      // A simultaneous retry may have inserted the same immutable request.
      const raced = await own().eq("request_id", requestKey).maybeSingle();
      if (raced.data?.input_hash === hash) return preview(raced.data);
      throw new MailActionError("The action could not be saved. No email was changed.");
    }
    return preview(data);
  }
  async function confirm(id: string) {
    actionIdInput.parse({ action_id: id });
    const approvedPreview=await get(id); // Owner/client binding is checked before the atomic claim.
    const client = await api(approvedPreview.action.kind==="permanent_delete");
    // Compare-and-set is atomic across double clicks, processes, and requests.
    const { data, error } = await db.from("mail_actions").update({ status: "executing" }).eq("id", id).eq("user_id", userId).eq("status", "pending").gt("expires_at", new Date().toISOString()).select("*").maybeSingle();
    if (error) throw new MailActionError("This action could not be confirmed. No email was changed.");
    if (!data) {
      const current = await get(id);
      if (current.status === "completed") return current;
      throw new MailActionError("This action expired, was cancelled, or has already started. Check its status before creating another.");
    }
    try {
      const action: PreparedMailAction = preview(data).action;
      const { error: auditError } = await db.from("audit_log").insert({ user_id: userId, tool_name: `${action.kind}_email` });
      if (auditError) throw new Error("Audit unavailable");
      await executeMailAction(client, action);
      const { error: saveError } = await db.from("mail_actions").update({ status: "completed" }).eq("id", id).eq("user_id", userId).eq("status", "executing");
      if (saveError) throw new Error("Status unavailable");
      return await get(id);
    } catch {
      await db.from("mail_actions").update({ status: "unknown" }).eq("id", id).eq("user_id", userId).eq("status", "executing");
      throw new MailActionError("The outcome could not be confirmed. Check Gmail Drafts, Sent or Trash before trying a new action. This request will not run again.");
    }
  }
  async function reject(id: string) {
    actionIdInput.parse({ action_id: id });
    if(clientId) await get(id);
    const { error } = await db.from("mail_actions").update({ status: "rejected" }).eq("id", id).eq("user_id", userId).eq("status", "pending");
    if (error) throw new MailActionError("Could not cancel this action. Try again.");
    return get(id);
  }
  return { capability, prepare, get, confirm, reject };
}
