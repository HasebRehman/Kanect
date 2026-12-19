# MCP Hub: Roadmap and Tech Spec

A web app where non-technical users connect their own apps (Gmail, Drive, Calendar, later Notion/Slack/GitHub) with one click, and get a single MCP URL to add to Claude (or any MCP client). Free to use. Built first for the owner plus a few known users.

## Scope

- In scope: Phase 1 and Phase 2 below.
- Out of scope for now: desktop agent / laptop file access (Tauri). Skip completely until Phases 1-2 are stable.

## Tech Stack

| Layer | Choice | Notes |
|---|---|---|
| Frontend | Next.js (App Router) + TypeScript + Tailwind + shadcn/ui | Deploy on Vercel free tier |
| Backend | Next.js Route Handlers | One repo, no separate server at first |
| Auth + DB | Supabase (Auth with Google login, Postgres, RLS) | Free tier |
| MCP server | `@modelcontextprotocol/sdk` (TypeScript), Streamable HTTP transport; `mcp-handler` adapter for Next.js is an option | Remote server at `/api/mcp` |
| Google APIs | `googleapis` npm package | Gmail, Drive, Calendar |
| Token encryption | Node `crypto`, AES-256-GCM, key in env var | Never store tokens in plain text |
| Validation | `zod` | Tool inputs and env |
| Phase 2 OAuth for other apps | Nango (cloud free tier or self-hosted) | Handles Notion, Slack, GitHub OAuth and token refresh |
| Hosting | Vercel (app + MCP route). Move MCP to Railway/Render/Fly only if serverless limits become a problem | |

## Architecture

1. User signs up with Google via Supabase Auth.
2. Dashboard shows connector cards: Connect Gmail, Drive, Calendar.
3. Click opens Google OAuth. Backend stores encrypted access/refresh tokens in `connections`.
4. User gets one MCP URL, for example `https://yourapp.com/api/mcp`.
5. User adds the URL as a custom connector in Claude. Claude runs the MCP OAuth flow against our server (authorization code + PKCE, dynamic client registration), the user logs in, and Claude receives a token tied to that hub user.
6. On each tool call, the server resolves the hub user from the token, loads that user's Google token, refreshes it if needed, and calls the Google API.

Important: claude.ai custom connectors expect OAuth on the MCP server. A secret URL or static header works only for clients that allow it, so plan the MCP OAuth layer properly (it is part of Phase 1, Week 3).

## Database Schema (Phase 1)

- `profiles`: id (uuid, = auth.users.id), email, created_at
- `connections`: id, user_id, provider (`google`), scopes (text[]), access_token_enc, refresh_token_enc, expires_at, status, created_at
- `mcp_clients`: id, client_id, client_name, redirect_uris (text[]), created_at (dynamic client registration)
- `mcp_auth_codes`: code_hash, client_id, user_id, code_challenge, redirect_uri, expires_at
- `mcp_tokens`: token_hash, user_id, client_id, expires_at, revoked_at
- `audit_log`: id, user_id, tool_name, created_at (no email content, only metadata)

RLS on every table: a user can only read their own rows. Token tables are accessed only by the server (service role key, server-side only).

## Phase 1 (2-3 weeks): Gmail + Drive + Calendar, Supabase auth, dashboard, remote MCP server, Google OAuth in Testing mode

### Week 1: Foundation and Gmail (single user)
- Create the Next.js + TypeScript project, GitHub repo, Vercel project, Supabase project.
- Google Cloud project: enable Gmail API, Drive API, Calendar API. OAuth consent screen in **Testing** mode. Add owner and known users as Test users. Create a Web OAuth client.
- Supabase Auth with Google login. `profiles` table with RLS.
- Google connect flow: `/api/connect/google` and callback. Encrypt and store tokens.
- Build the MCP server skeleton at `/api/mcp` with read-only Gmail tools: `search_emails`, `read_email`, `list_labels`.
- Test with MCP Inspector.

Checkpoint: owner can call Gmail tools from MCP Inspector against the deployed URL.

### Week 2: Drive + Calendar and dashboard
- Add read-only tools: `search_files`, `read_file` (Docs/Sheets exported as text), `list_events`, `get_event`.
- Request only the scopes needed (`gmail.readonly`, `drive.readonly`, `calendar.readonly`). Per-service connect so users can connect Gmail without Drive.
- Dashboard: connector cards with status (connected / not connected), Connect and Disconnect buttons, plain-language labels (no "MCP" jargon in the main UI).
- Disconnect must revoke the Google token and delete the stored row.
- Handle token refresh and a clear "reconnect needed" state. In Testing mode, refresh tokens expire after 7 days, so show a "Reconnect" button.

Checkpoint: one hub user connects all three services from the dashboard.

### Week 3: MCP OAuth and multi-user
- Implement the MCP authorization flow on our server: `/.well-known/oauth-authorization-server`, `/.well-known/oauth-protected-resource`, `/register` (dynamic client registration), `/authorize` (login via Supabase, consent screen), `/token` (PKCE). Return `401` with `WWW-Authenticate` from `/api/mcp` when unauthenticated.
- Resolve the hub user from the MCP access token on every tool call. Strict per-user isolation.
- "Add to Claude" page with simple step-by-step instructions and a copy button for the MCP URL.
- Add 3-5 known users as Google Test users and test end to end.

Checkpoint: a friend with no technical background signs up, connects Gmail, adds the URL in Claude, and asks "show my last 5 unread emails" successfully.

### Phase 1 definition of done
- Gmail, Drive, Calendar read-only tools working through claude.ai
- Multi-user with isolated tokens
- Encrypted token storage, `.env` never committed
- Disconnect and delete-my-data work
- README with setup steps

## Phase 2: Notion, Slack, GitHub via Nango; Google verification

- Integrate Nango for OAuth and token storage of the new providers. Dashboard connection flow uses Nango's connect UI. Keep one unified MCP URL per user.
- Tools (read-only first):
  - Notion: `search_pages`, `read_page`
  - Slack: `list_channels`, `read_channel_history`, `search_messages`
  - GitHub: `list_repos`, `search_issues`, `read_file`
- Provider registry in code so adding a new connector means adding one folder (`/connectors/<name>`) with its tools and scopes.
- Rate limiting per user on the MCP endpoint.
- Optional write tools (send email, create event, create issue) behind a per-connector "allow write actions" toggle, default off.
- Google verification: needed only if more than 100 users or if the 7-day token expiry becomes a problem. Prepare a privacy policy page, terms page, homepage, and a demo video. Note: Gmail scopes are classed as restricted, and verification for them requires a paid third-party security assessment (CASA). Drive and Calendar read scopes are sensitive and need verification without the paid audit. Consider dropping Gmail from the public version if the audit cost is not acceptable.

Checkpoint: one user connects Notion, Slack and GitHub in addition to Google and uses all through the same MCP URL.

## Phase 3 (skipped for now): Desktop agent for laptop files

Not part of the current build. Revisit only after Phase 2 is stable.

## Rules for the coding agent

- Work one task at a time. After each task: run, test, then commit. Tag each finished week (`v0.1-week1`, ...).
- Read-only tools first. No write or delete tools until explicitly requested.
- Never log tokens or email/file content. Never commit secrets. Provide `.env.example`.
- Validate every tool input with zod. Return clear, human-readable errors.
- Keep the UI simple for non-technical users: one-click connect, plain language, clear status.
- Use the minimum OAuth scopes for each connector.
- Prefer small, reviewable commits and ask before big architectural changes.
