# Kanect

A hub that connects your apps to an AI assistant through one MCP endpoint.
See [ROADMAP.md](ROADMAP.md) for the build plan.

## Current status

Foundation only: Next.js App Router, TypeScript, Tailwind, shadcn/ui, and the
Supabase, Google APIs, MCP SDK, and zod dependencies. Authentication, database
schema, token encryption, and connector tools will be implemented section by
section. No external cloud resources have been created yet.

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
