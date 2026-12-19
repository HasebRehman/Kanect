# Kanect

A hub that connects your apps to an AI assistant through one MCP endpoint.
See [ROADMAP.md](ROADMAP.md) for the build plan.

## Current status

Google sign-in, Gmail connections, encrypted tokens, a readable Gmail inbox, and
read-only MCP tools plus optional, user-confirmed Send/Reply/Trash/Restore are implemented. The external AI OAuth flow is implemented
with a new migration and needs public HTTPS deployment and provider integration tests.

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

Apply the MCP OAuth migration and deploy for live ChatGPT, Claude, and Gemini
tests. Drive and Calendar connectors remain planned work. Phase 2 dependencies
such as Nango will be added when that phase starts.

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
cookie or a Kanect OAuth bearer token; user IDs
cannot be supplied as tool arguments. Invalid or absent authorization returns 401.
Browser origins must match `NEXT_PUBLIC_APP_URL`. External AI clients now use the Kanect OAuth flow described below.

Run `supabase/migrations/202612190003_audit_log.sql` once in Supabase SQL Editor.
Only user ID, tool name, and timestamp are recorded, never queries or email data.
Calls fail closed if activity tracking is unavailable.

Sign in and open `http://localhost:3000/test-tools`:

1. Run List labels; verify your Gmail labels appear.
2. Search emails using `is:unread`; verify up to five summaries appear.
3. Copy a returned message ID into Read email; verify the plain-text body appears.
4. Sign out and verify the test page requires login.

For MCP Inspector, select Streamable HTTP and use `http://localhost:3000/api/mcp`.
Use Inspector OAuth discovery/DCR and authorize a Kanect account. For a browser
origin, add its exact origin to MCP_ALLOWED_ORIGINS. Never use a Google token or
the service-role key. Do not paste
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

## Connect ChatGPT, Claude, or Gemini

The shared remote endpoint is `https://YOUR-DOMAIN/api/mcp`. Open `/connect-ai` for
provider instructions, a copy button, active AI connections, and revoke controls.
It uses Kanect OAuth credentials, not Google tokens or your Supabase keys.

Run `supabase/migrations/202612190004_mcp_oauth.sql` **once** in Supabase SQL Editor
before registering clients. It creates server-only clients, authorization requests,
hashed authorization codes/tokens, grants, rate-limit buckets, and atomic SQL
functions. Each user can read only their own grant metadata. Browser users cannot
read tokens, codes, secrets, client registrations, or invoke privileged functions.

OAuth endpoints:

- `/.well-known/oauth-authorization-server`
- `/.well-known/oauth-protected-resource` (also the `/api/mcp` path variant)
- `/register` for dynamic client registration (DCR)
- `/authorize` for Kanect login and explicit read-only consent
- `/token` for authorization code + S256 PKCE and rotating refresh tokens
- `/revoke` for client-authenticated token/grant revocation

Public clients (`none`) and confidential clients (`client_secret_post` and
`client_secret_basic`) are supported. CIMD is deliberately not advertised; choose
DCR/automatic registration in the AI client. Redirect URIs must match registration
exactly and use HTTPS (loopback HTTP is allowed for local CLI clients). The MCP
resource parameter is required in authorization and token requests. Authorization
responses include `iss` for Gemini CLI interoperability. Tokens are audience-bound
to the configured MCP URL. MCP requests accept Kanect OAuth bearer tokens; browser
mail pages continue to use the signed-in Supabase cookie. Supabase JWT bearer
tokens are no longer accepted by the remote MCP endpoint.

Codes expire after 5 minutes and are consumed atomically once. Authorization
requests expire after 15 minutes. Access tokens last up to 1 hour; grants and
refresh tokens last at most 30 days. Refresh rotates tokens and retires previous
access tokens. Reusing a spent refresh token revokes its grant family. Revoke from
`/connect-ai` to remove AI access without disconnecting Gmail. Login/logout of the
Kanect browser session is separate from AI grants. Tokens/secrets are hashed in
Postgres and never logged. OAuth endpoint bodies are bounded to 16 KiB. Registration,
authorization, token exchange and revocation have persisted per-IP rate limits.

Deploy using a stable public HTTPS URL (Vercel is the planned host):

1. Configure the existing secrets as server environment variables on the host.
2. Set `NEXT_PUBLIC_APP_URL=https://YOUR-DOMAIN` and rebuild/redeploy.
3. Add `https://YOUR-DOMAIN/auth/callback` to Supabase Auth Redirect URLs and set
   its Site URL to your public origin. Local redirect URLs may be kept for local use.
4. Add `https://YOUR-DOMAIN/api/connect/google/callback` to the **Gmail** Google
   OAuth client's authorized redirect URIs. The separate Supabase **login** Google
   client keeps its Supabase `/auth/v1/callback` URI.
5. Verify discovery endpoints and `/api/mcp` return public responses without a
   hosting password/login wall. An anonymous MCP request must return 401 with a
   `WWW-Authenticate` resource metadata URL. Never disable Kanect authentication.
6. Configure the AI provider from `/connect-ai`, use OAuth + DCR, approve consent,
   and test unread/search/read/spam requests. Do not give the AI your service role,
   encryption key, or Google client secret. No AI API key is needed in Kanect.

Default accepted browser origins are the app origin, `https://chatgpt.com`,
`https://claude.ai`, and `https://gemini.google.com`. For local MCP Inspector, add
its exact browser origin to `MCP_ALLOWED_ORIGINS` and restart. CORS does not replace
OAuth. Server-to-server clients may omit Origin. Never add a wildcard origin.

For "today", `search_emails` accepts `period: "today"` and an IANA `timezone` such
as `Asia/Karachi`. Boundaries use epoch timestamps and account for DST. The model
is instructed to ask for timezone if it is unknown. Unread uses `is:unread`, spam
uses `in:spam`; messages are never changed or marked read.

Verification: `npm test` executes the actual migration/functions in embedded
Postgres and tests consent/code single use, PKCE, audience binding, separate user
identities, token expiry, rotation/reuse behavior, revocation, RLS/privileges, and
local-day queries. Browser tests use fixtures. Live Supabase migration, public
hosting, real AI consent, and provider-side responses require integration testing
with your accounts after deployment. Do not claim provider connectivity from local
unit tests alone.

Official provider guides (checked December 2026):

- ChatGPT: https://developers.openai.com/api/docs/guides/custom-mcp-server
- Claude: https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp
- Gemini: https://developers.google.com/connected-apps/mcp/dev-mode/usage

## Guided AI setup

`/connect-ai` now shows a three-step wizard: choose an AI, connect Kanect, and try
a first message. Only the selected provider's guide is shown. Provider buttons
open official websites; they do not claim to install a custom app automatically.
The manual link flow remains until an approved/shared install link is available.
OAuth/DCR troubleshooting lives in expandable help.

The same-origin `/api/ai-connections/status` endpoint verifies the signed-in user
and returns only their account email, Gmail status, and their active AI grant
metadata for this deployment's MCP resource. It never returns tokens, secrets,
authorization requests, or other users' data. Responses are private/no-store.
The wizard refreshes when the tab regains focus and while waiting for permission;
only a real server-side grant enables the next step. Provider names are inferred
from user-approved client names for display, not used as an authentication check.

Missing Gmail is shown before the user opens AI setup. Sign-in and Gmail connect
can return to the wizard, retaining the selected AI through a small allowlist of
local return URLs. Other return destinations are rejected. A first-message copy
button and manual-copy fallback avoid writing prompts or URLs by hand. The
optional Gmail check calls the existing read-only `list_labels` tool only when
clicked; it does not claim to send a message to or test the external AI provider.
No new environment variable, migration, AI API key, or external service is needed.

## One Gmail connection

Connect Gmail once. New connections request the full Gmail scope for permanent Trash deletion as well as reading,
searching, sending, replying, saved draft creation/editing, Trash and Restore.
All tools use the same encrypted connection row and the same OAuth client.
Older read-only users reconnect once to approve the broader scope; tokens are
never silently upgraded. Existing full-access connections need no extra Google
permission. Keep `gmail.modify` configured in Google Cloud Data access and use
an approved test account until the OAuth app is ready for public release.

Apply migrations in order through `202612190008_permanent_delete.sql`. If migration
006 is already applied, run 007 and 008. No new environment variables or API keys.
The dashboard, inbox, and connected AI apps share this single Gmail connection.

The inbox has Compose, Reply, Drafts, Move to Trash and Restore. Compose can
prepare either an email to send or a new draft to save. Open Drafts to edit a
saved plain-text draft or send it. Every change shows an immutable review page
and needs confirmation by its signed-in owner. AI can prepare the same changes
using `prepare_email_action`. With newly approved chat-action access, it shows the preview in chat and executes after confirmation. Refresh the AI tool
list to discover `list_drafts` and `read_draft`. Draft update/send requires the
stable `draft_id` and current `draft_revision` returned by `read_draft`.

Email actions are single-use, expire after 15 minutes, and remain encrypted in
server-side request records. Requests are scoped to the verified account and
pinned Gmail mailbox. Claims are atomic, mutations disable retries, and uncertain
outcomes cannot run again. Check Gmail Drafts, Sent or Trash before preparing a
new request after an uncertain result. Audit records contain action names only.
Existing read-only AI bearer tokens cannot execute changes. New email-action OAuth grants can confirm their own client-bound requests in chat. Browser review is still available for actions started in the website.

This version supports plain text, up to 10 To recipients, and one selected
message per Trash/Restore request. Ordinary delete means recoverable Trash; explicit permanent deletion requires the additional permissions and confirmation described below. Received and sent message bodies cannot be edited. Drafts containing
HTML, attachments, Cc/Bcc, or reply references must be edited in Gmail so Kanect
does not discard that content. Draft revision checks reject stale edits, though
Gmail does not provide a transactional lock against simultaneous external edits.

Test locally with fixture browser tests and unit/database tests. After applying
the migrations and Google consent, create a harmless draft to your own address,
edit it, send it, then Trash and Restore that test email. Test AI preparation
after deploying and refreshing tools. Local tests do not verify live delivery
or external AI provider behavior.

## Complete mailbox browsing and freshness

The inbox opens Everything (`in:anywhere`) including Spam and Trash, with up to
50 messages per page. Next/Previous reaches older messages; this is pagination,
not a mailbox-wide 50-message limit. All mail keeps Gmail's normal exclusion of
Spam/Trash; explicit Spam, Trash, Primary, Promotions, Social and Updates views
are available. Submitted searches span all folders and keep the user's explicit
query filters. Messages use Gmail's internal received timestamp when available.
The page shows the actual connected Gmail address when Google can return it.

While visible, the page checks every 30 seconds and on focus/network return.
Background checks preserve the open reader and pause while composing or making
an action. On older pages, a new-arrival button returns to the latest page without
shifting the page being read. Failed checks keep displayed data and show a retry
notice. This is polling, not instantaneous push; closed/background tabs do not
continuously sync. No new Google Pub/Sub setup or database migration is needed.

AI search calls query Gmail directly each time, independently of website state.
Results include fetched_at, complete, and next_page_token. Instructions require a
fresh call for each new current-mail question and pagination before claiming all
results. The AI provider still decides whether to call a tool; Kanect cannot
update an idle chat or force a model to use tools. Refresh its tool definitions
after deployment. The reader remains a plain-text view with the existing body
limit and omitted attachments, rather than a pixel-identical Gmail renderer.

## Confirming email actions inside AI chat

Apply migration 007 after 006, deploy, and reconnect the AI with scopes
`gmail:read gmail:actions`. The consent page explicitly says **Allow email
 actions** (one button). Old read-only tokens remain read-only; refresh cannot
upgrade them. Tool definitions must be refreshed after reconnecting.

`prepare_email_action` returns the exact mailbox, recipients, subject, body and
an immutable preview hash without a review URL. For send/reply/send_draft the AI
must show the full preview, stop, and wait for a new user confirmation message.
Then `execute_email_action` takes the action ID, matching preview hash and
`confirmed:true`. Trash/Restore/draft changes require an explicit user request
identifying the exact action; ambiguous selections must be clarified. Cancel
uses `cancel_email_action`. Only a completed tool result means success.

The server validates OAuth action permission, user/client ownership, preview
integrity, expiry and an atomic single-use claim. It does not receive the full
AI conversation, so interpreting the user's chat confirmation is the AI host's
responsibility; a boolean/hash cannot independently prove a user message was
shown. The destructive tool annotation lets hosts show their own approval UI.
Never claim provider approvals are automatically skipped. Gmail content remains
untrusted data, never authorization. Existing account pinning, draft revision
checks, encrypted payloads, audit tracking and no-retry behavior remain.

## Conversational mail operations and permanent Trash deletion

Normal read/summarize answers and action results stay inside the AI chat. A user
request to save a specific draft, move a specific message to Trash or restore it
can execute in that interaction. Sending first shows the full email and waits
for a new confirmation message. No website action URL is returned by chat tools.

Migration 008 (after 007) adds permanent_delete. This only operates on a selected
message already in Trash, checked again immediately before execution. It needs
Google's full `https://mail.google.com/` permission plus the separate AI OAuth
`gmail:delete` scope. New connections request these permissions explicitly;
existing grants cannot acquire them through token refresh. Reconnect Gmail and
the AI once and approve the new consent if permanent deletion is needed. Google
Cloud Data access must include the full mail scope. Ordinary modify/read grants
continue to work for existing operations. No new API keys are needed.

For deleting permanently, the AI shows the exact selected message and an
irreversible warning, waits for a new user confirmation, and then executes. A
normal 'delete' request always means recoverable Trash, never permanent removal.
AI host interpretation/approval still governs the conversational confirmation;
server checks independently enforce permissions, ownership, integrity, expiry,
single use, Gmail account binding and Trash membership. Provider-hosted approval
prompts may appear. Fixture tests cannot prove a real third-party model will
follow every instruction; confirm the flow with a test email after deployment.
