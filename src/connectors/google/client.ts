import "server-only";
import { OAuth2Client } from "google-auth-library";
import { getServerEnv } from "@/lib/env";
export const gmailScope = "https://www.googleapis.com/auth/gmail.readonly";
export function googleClient() {
  const env = getServerEnv();
  return new OAuth2Client(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET,
    new URL("/api/connect/google/callback", env.NEXT_PUBLIC_APP_URL).toString());
}
