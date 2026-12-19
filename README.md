# Kanect

A hub that connects your apps to an AI assistant through one MCP endpoint.
See [ROADMAP.md](ROADMAP.md) for the build plan.

## Current status

Foundation only: Next.js App Router, TypeScript, Tailwind, shadcn/ui, and the
Supabase, Google APIs, MCP SDK, and zod dependencies. Google sign-in, session handling, and a profiles/RLS migration are implemented.
Token encryption and connector tools are next. No external cloud resources have been created yet.

## Local development

Requires Node.js 24 LTS and npm. From the repository root:

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Open http://localhost:3000. The starter page and `/api/health` work without
credentials. Integrations will require the values in `.env.local`.
Never commit real credentials. Only `NEXT_PUBLIC_` values may reach the browser;
the Supabase service role, Google client secret, and encryption key stay server-side.
The public Supabase key is the publishable key from your project settings.

## Validation

```powershell
npm run lint
npm run typecheck
npm run build
```

After building, use `npm start` to serve the production app. A health check at
`GET /api/health` returns `{ "status": "ok", "app": "kanect" }` without secrets.

## Structure

- `src/app`: pages and Route Handlers
- `src/components/ui`: shadcn components
- `src/lib`: shared helpers and server environment validation
- `src/connectors`: future provider tools
- `supabase/migrations`: future versioned schema and RLS policies

## Next section

Create the Supabase project and configure Google sign-in, then implement profiles
with RLS. After that: Google app connections and encrypted token storage, Gmail
tools, Drive and Calendar, dashboard, and MCP OAuth with per-user isolation.

Deployment will use Vercel with the same environment variables. GitHub, Vercel,
Supabase, and Google Cloud setup requires the corresponding account access.
Phase 2 dependencies such as Nango will be added when that phase starts.

## Google sign-in setup

1. In Supabase Authentication > Sign In / Providers > Google, enable Google and
   enter the Google Cloud web client's ID and secret. Its redirect URI must match
   the callback URL shown by Supabase (ending in `/auth/v1/callback`).
2. In Authentication > URL Configuration, set Site URL to `http://localhost:3000`
   and add `http://localhost:3000/auth/callback` to Redirect URLs.
3. In Supabase SQL Editor, run `supabase/migrations/202612190001_profiles.sql`
   once. It creates the profiles table, own-row read policy, and auth-user sync
   trigger. User creation/deletion manages profiles; browser writes are denied.
4. Restart the app after editing `.env.local`. Authentication only needs the app
   URL, Supabase URL, and publishable key; future connector secrets can stay blank.
5. Open `/login`, continue with Google, verify `/dashboard` shows your email and
   no profile warning, then sign out. Opening `/dashboard` while signed out must
   return to `/login`. Test a second account to verify separate profile rows.

Code uses cookie-based SSR sessions with PKCE, server-verified users, and a proxy
for refreshing session cookies. Provider errors and tokens are never logged.
Full Google consent and authenticated RLS tests require interactive login and the
remote migration; local build and anonymous HTTP checks do not prove those flows.

## Gmail connector setup

The Gmail OAuth client should be a **separate Web application client** from the
Supabase login client, so Gmail token revocation does not disrupt login grants.

1. Enable Gmail API in Google Cloud for the Kanect project.
2. Create a Web application OAuth client named `Kanect Gmail` and add exactly
   `http://localhost:3000/api/connect/google/callback` as an authorized redirect URI.
3. Add `https://www.googleapis.com/auth/gmail.readonly` under Google Auth Platform
   Data access. Keep Testing mode and add the intended account as a test user.
4. In `.env.local`, set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from this
   Gmail client. Set `SUPABASE_SERVICE_ROLE_KEY` using Supabase's legacy service
   role key (server only). Never use the public publishable key for this value.
5. Set `TOKEN_ENCRYPTION_KEY` to 32 random bytes encoded as 64 hex characters,
   generated using the command in `.env.example`. Keep it stable and backed up:
   changing it makes existing tokens unreadable. Do not share it in chat.
6. Run `supabase/migrations/202612190002_connections.sql` once in Supabase SQL
   Editor. It grants authenticated users only own-row metadata reads; token
   columns and all writes are server-only.
7. Restart the app (`npm run dev`), sign in, click Connect Gmail, and approve the
   read-only permission. The card should say Connected. Disconnect should revoke
   Google's token and remove the row. Cancelling consent should show a clear
   message. Reconnect should work. A second user must not see the first user's
   connection, and querying token columns with a user session must be denied.

The OAuth attempt is user-bound, encrypted, expires after 10 minutes, uses PKCE,
checks state, and is removed when the callback arrives. Tokens use AES-256-GCM.
Refresh support is prepared for the next Gmail tools section; invalid grants mark
connections as requiring reconnection when a tool attempts refresh. Dashboard
status alone does not proactively validate Google grants.

`npm test` verifies encrypted token round trips and user binding. The remote
migration, provider consent, revocation, refresh, and authenticated database
isolation require live integration tests after the above configuration.

## Gmail MCP tools

Endpoint: `POST /api/mcp` (stateless Streamable HTTP, JSON responses). Each request
creates a fresh SDK server. Identity comes from a server-verified Supabase session
cookie or Supabase access token supplied as `Authorization: Bearer ...`; user IDs
cannot be supplied as tool arguments. Invalid or absent authorization returns 401.
Browser origins must match `NEXT_PUBLIC_APP_URL`. MCP OAuth and Claude's Add
Connector flow remain Week 3 work; this endpoint is not yet ready for claude.ai.

Run `supabase/migrations/202612190003_audit_log.sql` once in Supabase SQL Editor.
Only user ID, tool name, and timestamp are recorded, never queries or email data.
Calls fail closed if activity tracking is unavailable.

Sign in and open `http://localhost:3000/test-tools`:

1. Run List labels; verify your Gmail labels appear.
2. Search emails using `is:unread`; verify up to five summaries appear.
3. Copy a returned message ID into Read email; verify the plain-text body appears.
4. Sign out and verify the test page requires login.

For MCP Inspector, select Streamable HTTP and use `http://localhost:3000/api/mcp`.
Inspector needs a current Supabase user access token in its Authorization header;
never use a Google token or the service-role key. Inspector browser origins are
not enabled by default: use its server proxy with no Origin header. Do not paste
credentials into chat, URLs, committed files, or terminal logs. The browser test
page uses your login cookie and avoids copying credentials.

Tools: `search_emails` (query, max_results 1-20, optional page_token), `read_email`
(message_id), `list_labels` (no arguments). Search returns summaries and pagination.
Read returns up to 50,000 plain-text characters; HTML and attachments are omitted.
These tools never send, delete, or mark messages as read. Email text is untrusted
content and must not be treated as assistant instructions.

`npm test` covers SDK initialization/discovery/calls, schema rejection, pagination,
MIME handling, response bounds, and sanitized provider errors using fixture data.
Live Gmail calls, token refresh, per-user RLS, and Inspector remain integration
checks requiring configured accounts. Existing login/connection tests also run.

## Gmail workspace

Open `/gmail` or click **Open inbox** on your connected Gmail card. The page
provides inbox/unread/starred/sent/all-mail folders, custom labels, Gmail search,
20-message pages, refresh, and a responsive email reader. Mail opens with one
click; IDs are never required. Read actions leave Gmail unread flags unchanged.
The interface only holds results in memory, and refresh re-fetches from Gmail.

HTML-only email bodies are converted to readable text on the server. Script,
style, and image content is omitted; no sender HTML is injected into the page
and remote images are not loaded. Attachments remain out of scope. Long bodies
are limited to 50,000 characters. Existing MCP clients receive the same readable
text fallback. The client UI never receives provider credentials.

The page shell can load without a session; all data requests use the authenticated
MCP route. An expired session shows a sign-in action. Session cookies refresh via
Next.js proxy, and rapid navigation aborts stale requests.

`npm run test:e2e` runs desktop and mobile browser tests using Chrome and fixture
MCP responses (start the app first). It covers reading, focus, pagination, empty
searches, refresh, folders, overflow, and expired sessions. Screenshots in
`test-results` contain fixtures only and are ignored by Git. Live mail remains a
separate integration check with the signed-in user's connected account.
