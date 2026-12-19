import { z } from "zod";
import type { gmail_v1 } from "googleapis/build/src/apis/gmail/v1.js";

export const searchInput = z.object({
  query: z.string().trim().min(1).max(1000).describe("Gmail search query, for example is:unread"),
  max_results: z.number().int().min(1).max(20).default(5),
  page_token: z.string().min(1).max(2048).optional(),
}).strict();
export const readInput = z.object({ message_id: z.string().regex(/^[a-zA-Z0-9_-]{1,256}$/) }).strict();
export const labelsInput = z.object({}).strict();

const MAX_BODY = 50_000;
function textParts(part: gmail_v1.Schema$MessagePart): string[] {
  const own = part.mimeType === "text/plain" && part.body?.data
    ? [Buffer.from(part.body.data, "base64url").toString("utf8")] : [];
  return [...own, ...(part.parts ?? []).flatMap(textParts)];
}
export function formatMessage(message: gmail_v1.Schema$Message) {
  const headers = message.payload?.headers ?? [];
  const header = (name: string) => headers.find(h => h.name?.toLowerCase() === name)?.value ?? "";
  const text = message.payload ? textParts(message.payload).join("\n") : "";
  return {
    id: message.id, thread_id: message.threadId,
    subject: header("subject"), from: header("from"), to: header("to"), date: header("date"),
    labels: message.labelIds ?? [], snippet: message.snippet ?? "",
    body: text.slice(0, MAX_BODY), truncated: text.length > MAX_BODY,
    body_available: text.length > 0,
    note: text ? undefined : "No plain-text body available. HTML and attachments are not returned.",
  };
}
export function gmailTools(gmail: gmail_v1.Gmail) {
  return {
    async search_emails(input: z.infer<typeof searchInput>) {
      const args = searchInput.parse(input);
      const { data } = await gmail.users.messages.list({ userId: "me", q: args.query, maxResults: args.max_results, pageToken: args.page_token });
      const messages = await Promise.all((data.messages ?? []).map(async message => {
        const { data: details } = await gmail.users.messages.get({ userId: "me", id: message.id!, format: "metadata", metadataHeaders: ["Subject", "From", "Date"] });
        const result = formatMessage(details);
        return { id: result.id, thread_id: result.thread_id, subject: result.subject, from: result.from, date: result.date, snippet: result.snippet, labels: result.labels };
      }));
      return { messages, next_page_token: data.nextPageToken ?? null, result_size_estimate: data.resultSizeEstimate ?? 0 };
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
