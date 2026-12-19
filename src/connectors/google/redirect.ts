import { NextResponse } from "next/server.js";

// The state cookie must travel on the same response that redirects to Google.
export function googleConsentRedirect(url: string, attempt: string, secure: boolean) {
  const response = NextResponse.redirect(url);
  response.cookies.set("kanect-google", attempt, {
    httpOnly: true, secure, sameSite: "lax", path: "/api/connect/google", maxAge: 600,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
}
