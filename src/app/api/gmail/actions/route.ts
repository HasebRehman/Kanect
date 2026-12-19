import { connection } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAppOrigin } from "@/lib/supabase/env";
import { mailActions } from "@/connectors/google/mail-actions-store";
import { MailActionError } from "@/connectors/google/mail-actions-core";

const headers = { "Cache-Control": "private, no-store", Vary: "Cookie", "X-Content-Type-Options": "nosniff" };
async function service() {
  const auth = await createClient();
  const { data: { user }, error } = await auth.auth.getUser();
  return !error && user ? { actions: mailActions(user.id), email: user.email } : null;
}
function failure(error: unknown) {
  return Response.json({ error: error instanceof MailActionError ? error.message : error instanceof z.ZodError ? "Check the email fields and try again." : "Email actions are unavailable. Please try again." }, { status: 400, headers });
}
export async function GET(request: Request) {
  await connection();
  try {
    const current = await service();
    if (!current) return Response.json({ error: "Sign in to Kanect to continue." }, { status: 401, headers });
    const id = new URL(request.url).searchParams.get("id");
    return Response.json({ email: current.email, ...await current.actions.capability(!id), ...(id ? { pending: await current.actions.get(id) } : {}) }, { headers });
  } catch (error) { return failure(error); }
}
export async function POST(request: Request) {
  await connection();
  // AI bearer tokens cannot confirm. Only a same-origin browser session can.
  if (request.headers.get("origin") !== getAppOrigin() || request.headers.has("authorization") || !request.headers.get("content-type")?.startsWith("application/json")) return Response.json({ error: "Open Kanect to review and confirm this action." }, { status: 403, headers });
  try {
    const current = await service();
    if (!current) return Response.json({ error: "Sign in to Kanect to continue." }, { status: 401, headers });
    const text = await request.text();
    if (Buffer.byteLength(text) > 64000) return Response.json({ error: "This request is too large." }, { status: 413, headers });
    const input = JSON.parse(text);
    if (input.operation === "prepare") return Response.json(await current.actions.prepare(input.input), { headers });
    const args = z.object({ operation: z.enum(["confirm", "reject"]), action_id: z.uuid(), confirmed: z.boolean().optional() }).strict().parse(input);
    if (args.operation === "confirm" && args.confirmed !== true) throw new MailActionError("Review this action and confirm it first.");
    return Response.json(await current.actions[args.operation](args.action_id), { headers });
  } catch (error) { return failure(error); }
}
