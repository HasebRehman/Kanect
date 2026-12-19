import type { GmailTools } from "@/connectors/google/gmail";
export class MailRequestError extends Error {
  constructor(message: string, public status: number) { super(message); }
}
export async function callMailTool<K extends keyof GmailTools>(name: K, args: object, signal?: AbortSignal): Promise<Awaited<ReturnType<GmailTools[K]>>> {
  const response = await fetch("/api/mcp", {
    method: "POST", credentials: "same-origin", cache: "no-store", signal,
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: crypto.randomUUID(), method: "tools/call", params: { name, arguments: args } }),
  });
  if (response.status === 401) throw new MailRequestError("Your session has ended. Sign in again to view your mail.", 401);
  if (!response.ok) throw new MailRequestError("We couldn’t load your mail. Please try again.", response.status);
  const data = await response.json();
  const text = data.result?.content?.[0]?.text;
  if (data.error || data.result?.isError || !text) throw new MailRequestError(data.result?.isError ? text : "We couldn’t complete that request. Please try again.", 400);
  return JSON.parse(text);
}
