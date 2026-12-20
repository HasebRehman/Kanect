import { todaySearch, validTimezone } from "./mail-time.ts";
import { convert } from "html-to-text";
import { z } from "zod";
import type { gmail_v1 } from "googleapis/build/src/apis/gmail/v1.js";
import { draftsInput, draftIdInput, editableDraft } from "./drafts.ts";

export const searchInput = z.object({
  query: z.string().trim().min(1).max(1000).describe("Gmail search query, for example is:unread"),
  max_results: z.number().int().min(1).max(50).default(5),
  page_token: z.string().min(1).max(2048).optional(),
  period: z.literal("today").optional().describe("Use for the current calendar day in the supplied timezone."),
  timezone: z.string().min(1).max(100).refine(validTimezone).optional().describe("IANA timezone, e.g. Asia/Karachi. Required with period=today."),
}).strict().refine(args=>args.period!=="today"||!!args.timezone,{message:"Provide an IANA timezone for period=today."});
export const readInput = z.object({ message_id: z.string().regex(/^[a-zA-Z0-9_-]{1,256}$/) }).strict();
export const labelsInput = z.object({}).strict();

const MAX_BODY = 50_000;
function cleanMailText(value: string) {
  return value.replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[\u200b\u2060\ufeff]/g, "")
    .replace(/^[\t ]+|[\t ]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n").trim();
}
function textParts(part: gmail_v1.Schema$MessagePart, mime = "text/plain"): string[] {
  const own = !part.filename && part.mimeType === mime && part.body?.data
    ? [Buffer.from(part.body.data, "base64url").toString("utf8")] : [];
  return [...own, ...(part.parts ?? []).flatMap(child => textParts(child, mime))];
}
export function formatMessage(message: gmail_v1.Schema$Message) {
  const headers = message.payload?.headers ?? [];
  const header = (name: string) => headers.find(h => h.name?.toLowerCase() === name)?.value ?? "";
  const plain = message.payload ? textParts(message.payload).join("\n").trim() : "";
  const html = !plain && message.payload ? textParts(message.payload, "text/html").join("\n") : "";
  const text = cleanMailText(plain || (html ? convert(html.slice(0, 500_000).replace(/<!--[\s\S]*?-->/g, ""), {
    wordwrap: false,
    selectors: [{ selector: "img", format: "skip" }, { selector: "script", format: "skip" }, { selector: "style", format: "skip" }, { selector: "a", options: { hideLinkHrefIfSameAsText: true } }],
  }) : ""));
  return {
    id: message.id, thread_id: message.threadId,
    subject: header("subject"), from: header("from"), to: header("to"), date: header("date"),
    received_at: message.internalDate && Number.isFinite(Number(message.internalDate)) && !Number.isNaN(new Date(Number(message.internalDate)).getTime()) ? new Date(Number(message.internalDate)).toISOString() : undefined,
    labels: message.labelIds ?? [], snippet: convert((message.snippet ?? "").replaceAll("<","&lt;").replaceAll(">","&gt;"), {wordwrap:false}),
    body: text.slice(0, MAX_BODY), truncated: text.length > MAX_BODY || html.length > 500_000,
    body_available: text.length > 0,
    note: text ? undefined : "No readable body available. Attachments are not included.",
  };
}
export function gmailTools(gmail: gmail_v1.Gmail) {
  return {
    async list_drafts(input: z.infer<typeof draftsInput>) {
      const args = draftsInput.parse(input);
      const { data } = await gmail.users.drafts.list({ userId: "me", q: args.query || undefined, maxResults: args.max_results, pageToken: args.page_token });
      const messages = await Promise.all((data.drafts ?? []).map(async draft => {
        const { data } = await gmail.users.drafts.get({ userId: "me", id: draft.id!, format: "metadata" });
        const message = formatMessage(data.message ?? {});
        return { id: message.id, draft_id: draft.id!, thread_id: message.thread_id, subject: message.subject, from: message.from, date: message.date, received_at: message.received_at, snippet: message.snippet, labels: message.labels };
      }));
      return { messages, next_page_token: data.nextPageToken ?? null, result_size_estimate: data.resultSizeEstimate ?? 0, fetched_at: new Date().toISOString(), complete: !data.nextPageToken };
    },
    async read_draft(input: z.infer<typeof draftIdInput>) {
      const args = draftIdInput.parse(input);
      const { data } = await gmail.users.drafts.get({ userId: "me", id: args.draft_id, format: "full" });
      return editableDraft(data);
    },
    async search_emails(input: z.infer<typeof searchInput>) {
      const args = searchInput.parse(input);
      const { data } = await gmail.users.messages.list({ userId: "me", q: args.period === "today" ? `(${args.query}) ${todaySearch(args.timezone!)}` : args.query, maxResults: args.max_results, pageToken: args.page_token, ...(/(?:^|[\s(])(?:in|label):(?:spam|trash|anywhere)\b/i.test(args.query) ? { includeSpamTrash: true } : {}) });
      const messages = await Promise.all((data.messages ?? []).map(async message => {
        const { data: details } = await gmail.users.messages.get({ userId: "me", id: message.id!, format: "metadata", metadataHeaders: ["Subject", "From", "Date"] });
        const result = formatMessage(details);
        return { id: result.id, thread_id: result.thread_id, subject: result.subject, from: result.from, date: result.date, received_at: result.received_at, snippet: result.snippet, labels: result.labels };
      }));
      return { messages, next_page_token: data.nextPageToken ?? null, result_size_estimate: data.resultSizeEstimate ?? 0, fetched_at: new Date().toISOString(), complete: !data.nextPageToken };
    },
    async read_email(input: z.infer<typeof readInput>) {
      const args = readInput.parse(input);
      const { data } = await gmail.users.messages.get({ userId: "me", id: args.message_id, format: "full" });
      return formatMessage(data);
    },
    async list_labels() {
      const { data } = await gmail.users.labels.list({ userId: "me" });
      return { labels: (data.labels ?? []).map(label => ({ id: label.id, name: label.name, type: label.type })) };
    },
  };
}
export type GmailTools = ReturnType<typeof gmailTools>;
