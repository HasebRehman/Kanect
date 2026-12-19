import type { MailActionPreview, MailActionInput } from "@/connectors/google/mail-actions-core";
export async function mailActionRequest<T>(url: string, body?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { method: body ? "POST" : "GET", credentials: "same-origin", cache: "no-store", signal, ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Email action could not complete.");
  return data;
}
export function prepareAction(requestId: string, action: MailActionInput) {
  return mailActionRequest<MailActionPreview>("/api/gmail/actions", { operation: "prepare", input: { request_id: requestId, action } });
}
