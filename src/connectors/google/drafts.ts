import { z } from "zod";
import type { gmail_v1 } from "googleapis/build/src/apis/gmail/v1.js";
import { formatMessage } from "./gmail.ts";

export const draftIdInput = z.object({ draft_id: z.string().regex(/^[a-zA-Z0-9_-]{1,256}$/) }).strict();
export const draftsInput = z.object({ query: z.string().trim().max(1000).default(""), max_results: z.number().int().min(1).max(20).default(20), page_token: z.string().max(2048).optional() }).strict();
export function editableDraft(data: gmail_v1.Schema$Draft) {
  const message = data.message;
  const headers = message?.payload?.headers ?? [];
  const header = (name: string) => headers.find(h => h.name?.toLowerCase() === name)?.value ?? "";
  const recipients = header("to").split(",").map(s => s.match(/<([^<>]+)>/)?.[1] ?? s.trim()).filter(Boolean);
  // Replacing an HTML/multipart/attachment draft would silently discard content.
  const editable = message?.payload?.mimeType === "text/plain" && !message.payload.filename && !message.payload.parts?.length && !header("cc") && !header("bcc") && !header("in-reply-to") && !header("references") && recipients.length > 0 && recipients.length <= 10 && recipients.every(s => z.email().safeParse(s).success);
  return { ...formatMessage(message ?? {}), draft_id: data.id ?? "", draft_revision: message?.id ?? "", to_addresses: recipients, editable: !!editable };
}
