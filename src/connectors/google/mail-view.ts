import type { GmailTools } from "./gmail";
export type EmailSummary = Awaited<ReturnType<GmailTools["search_emails"]>>["messages"][number] & {draft_id?:string};
export type EmailMessage = Awaited<ReturnType<GmailTools["read_email"]>> & {draft_id?:string;draft_revision?:string;editable?:boolean;to_addresses?:string[]};
export type MailLabel = Awaited<ReturnType<GmailTools["list_labels"]>>["labels"][number];
export function senderName(value: string) {
  return value.replace(/<[^>]*>/g, "").replace(/^\s*"|"\s*$/g, "").trim() || value || "Unknown sender";
}
export function mailDate(value: string, full = false) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-US", full ? { dateStyle: "medium", timeStyle: "short" } : { month: "short", day: "numeric" });
}
export function folderQuery(folder: string, search: string) {
  const folders: Record<string, string> = { everything: "in:anywhere", spam: "in:spam", primary: "in:inbox category:primary", promotions: "category:promotions", social: "category:social", updates: "category:updates", trash: "in:trash", inbox: "in:inbox", unread: "is:unread", starred: "is:starred", sent: "in:sent", all: "in:anywhere -in:trash -in:spam" };
  return search.trim() ? `in:anywhere (${search.trim()})` : folders[folder] ?? "in:anywhere";
}
