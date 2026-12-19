import "server-only";
import { z } from "zod";

const schema = z.object({
  NEXT_PUBLIC_APP_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
});
export function getAuthEnv() {
  const result = schema.safeParse(process.env);
  if (!result.success) throw new Error("Check app URL and Supabase settings in .env.local.");
  return result.data;
}
