import "server-only";
import { z } from "zod";

const schema = z.object({
  NEXT_PUBLIC_APP_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
});
function configurationError(fields: string[]) {
  return new Error(`Missing or invalid environment variables: ${fields.join(", ")}. Configure them in Vercel Project Settings > Environment Variables for Production, or in .env.local for local development.`);
}
export function getAppOrigin() {
  const result = schema.shape.NEXT_PUBLIC_APP_URL.safeParse(process.env.NEXT_PUBLIC_APP_URL);
  if (!result.success) throw configurationError(["NEXT_PUBLIC_APP_URL"]);
  return new URL(result.data).origin;
}
export function getAuthEnv() {
  const result = schema.safeParse(process.env);
  if (!result.success) throw configurationError([...new Set(result.error.issues.map(issue=>issue.path.join(".")))]);
  return result.data;
}
