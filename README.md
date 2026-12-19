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
