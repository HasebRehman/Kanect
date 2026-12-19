import { z } from "zod";
import type { gmail_v1 } from "googleapis/build/src/apis/gmail/v1.js";

export const manageScope = "https://www.googleapis.com/auth/gmail.modify";
const messageId = z.string().regex(/^[a-zA-Z0-9_-]{1,256}$/);
const body = z.string().min(1).max(20000);
const subject = z.string().trim().max(200).refine(s => !/[\r\n\x00-\x1f]/.test(s), "Subject must be one line.");
export const actionInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("send"), to: z.array(z.email().max(254)).min(1).max(10), subject, body }).strict(),
  z.object({ kind: z.literal("reply"), message_id: messageId, body }).strict(),
  z.object({ kind: z.literal("trash"), message_id: messageId }).strict(),
  z.object({ kind: z.literal("restore"), message_id: messageId }).strict(),
]);
export const prepareInput = z.object({ request_id: z.string().regex(/^[a-zA-Z0-9_-]{8,100}$/).describe("Unique request key. Reuse for retries of this exact action."), action: actionInput }).strict();
export const actionIdInput = z.object({ action_id: z.uuid() }).strict();
export type MailActionInput = z.infer<typeof actionInput>;
export type PreparedMailAction = {
  kind: MailActionInput["kind"]; mailbox: string; to?: string[]; subject: string; body?: string;
  message_id?: string; thread_id?: string; reply_header?: string; from?: string;
};
export type MailActionPreview = { id: string; status: string; expires_at: string; action: PreparedMailAction; review_url: string };
export class MailActionError extends Error {}

export async function prepareMailAction(api: gmail_v1.Gmail, input: MailActionInput): Promise<PreparedMailAction> {
  const action = actionInput.parse(input);
  const profile = await api.users.getProfile({ userId: "me" });
  const mailbox = z.email().parse(profile.data.emailAddress);
  if (action.kind === "send") return { ...action, mailbox };
  const { data } = await api.users.messages.get({ userId: "me", id: action.message_id, format: "metadata", metadataHeaders: ["From", "Reply-To", "Subject", "Message-ID"] });
  const header = (name: string) => data.payload?.headers?.find(h => h.name?.toLowerCase() === name)?.value ?? "";
  const base = { kind: action.kind, mailbox, message_id: action.message_id, subject: header("subject").slice(0, 500), from: header("from").slice(0, 500) };
  if (action.kind !== "reply") return base;
  const address = header("reply-to") || header("from");
  const to = address.match(/<([^<>]+)>/)?.[1] ?? address.trim();
  if (!z.email().safeParse(to).success) throw new MailActionError("This sender has no single valid reply address. Compose a new email instead.");
  const replyHeader = header("message-id");
  if (!/^<[^<>\s\r\n]+>$/.test(replyHeader) || !data.threadId) throw new MailActionError("This message cannot be threaded safely. Compose a new email instead.");
  const replySubject = /^re:/i.test(base.subject) ? base.subject : `Re: ${base.subject}`;
  if (!subject.safeParse(replySubject).success) throw new MailActionError("This subject cannot be used for a reply. Compose a new email instead.");
  return { ...base, to: [to], body: action.body, subject: replySubject, thread_id: data.threadId, reply_header: replyHeader };
}

export function encodeMail(action: PreparedMailAction) {
  // No user-controlled raw headers, HTML, attachments, or sender impersonation.
  const recipients = z.array(z.email().max(254)).min(1).max(10).parse(action.to);
  const title = subject.parse(action.subject);
  const content = body.parse(action.body);
  const encodedSubject = Array.from(title).reduce<string[]>((chunks, c) => {
    if (!chunks.length || Buffer.byteLength(chunks[chunks.length - 1] + c) > 42) chunks.push(c);
    else chunks[chunks.length - 1] += c;
    return chunks;
  }, []).map(chunk => `=?UTF-8?B?${Buffer.from(chunk).toString("base64")}?=`).join("\r\n ");
  const headers = [`From: ${z.email().parse(action.mailbox)}`, `To: ${recipients.join(",\r\n ")}`, `Subject: ${encodedSubject}`, "MIME-Version: 1.0", "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64"];
  if (action.kind === "reply") {
    if (!action.reply_header || !/^<[^<>\s\r\n]+>$/.test(action.reply_header)) throw new MailActionError("Invalid reply reference.");
    headers.push(`In-Reply-To: ${action.reply_header}`, `References: ${action.reply_header}`);
  }
  const encodedBody = Buffer.from(content).toString("base64").match(/.{1,76}/g)?.join("\r\n") ?? "";
  return Buffer.from(`${headers.join("\r\n")}\r\n\r\n${encodedBody}`).toString("base64url");
}

export async function executeMailAction(api: gmail_v1.Gmail, action: PreparedMailAction) {
  const profile = await api.users.getProfile({ userId: "me" });
  if (profile.data.emailAddress?.toLowerCase() !== action.mailbox.toLowerCase()) throw new MailActionError("The connected Gmail account changed. Prepare a new request for the correct account.");
  // Mutations must never retry automatically: a timed-out send may already have succeeded.
  if (action.kind === "send" || action.kind === "reply") {
    const { data } = await api.users.messages.send({ userId: "me", requestBody: { raw: encodeMail(action), ...(action.kind === "reply" ? { threadId: action.thread_id } : {}) } }, { retry: false });
    return { message_id: data.id ?? null };
  }
  const id = messageId.parse(action.message_id);
  if (action.kind === "trash") await api.users.messages.trash({ userId: "me", id }, { retry: false });
  else if (action.kind === "restore") await api.users.messages.untrash({ userId: "me", id }, { retry: false });
  else throw new MailActionError("Unsupported email action.");
  return { message_id: id };
}
