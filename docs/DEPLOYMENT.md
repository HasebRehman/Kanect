# Deploy Kanect on Vercel

Import `HasebRehman/Kanect` into Vercel. Use the Next.js preset, repository root,
Node.js 24, `npm ci`, and the default `npm run build` command.

## Environment variables

Add these in Vercel before building. Copy values privately from `.env.local` into
Vercel's environment settings. Do not upload `.env.local` or put values in GitHub.

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_APP_URL` | Your stable public Vercel/custom-domain origin, starting with `https://` and without a trailing slash |
| `NEXT_PUBLIC_SUPABASE_URL` | Existing Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Existing Supabase publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Existing server-only service-role key |
| `GOOGLE_CLIENT_ID` | Existing Kanect Gmail OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Existing Kanect Gmail OAuth client secret |
| `TOKEN_ENCRYPTION_KEY` | **The same encryption key used locally**, so existing stored connections remain readable |
| `MCP_ALLOWED_ORIGINS` | Optional; leave empty unless an additional exact browser origin is needed |

If the Vercel URL is assigned after the first build, set `NEXT_PUBLIC_APP_URL` to
that stable URL and redeploy. Do not use a per-commit preview URL as the OAuth
issuer. The server-side secrets must never receive a `NEXT_PUBLIC_` prefix.

## Redirects

1. Supabase Auth > URL Configuration: set Site URL to your public origin and add
   `https://YOUR-DOMAIN/auth/callback` to Redirect URLs. Keep the local callback
   too if you still develop locally.
2. Google Cloud > Kanect Gmail OAuth client: add
   `https://YOUR-DOMAIN/api/connect/google/callback` to authorized redirect URIs.
3. Keep the separate Kanect Login Google client's Supabase callback unchanged.
4. Keep Google Testing mode and the existing test-user allowlist for this pilot.

The production MCP and OAuth endpoints must be reachable by the AI providers
without a Vercel login/password gate. Kanect's own OAuth remains enabled.

## Smoke test

- `/api/health`: HTTP 200.
- `/.well-known/oauth-authorization-server`: correct public issuer and endpoint URLs.
- `/.well-known/oauth-protected-resource`: resource is your public `/api/mcp` URL.
- `/api/mcp` without authorization: HTTP 401 with `WWW-Authenticate` metadata.
- Sign in, open Gmail, and read a message.
- `/connect-ai`: copy the HTTPS URL, connect one AI app using OAuth + DCR, allow
  consent, and ask it to summarize unread emails. Then revoke access in Kanect
  and confirm that the AI must reconnect.

The four versioned Supabase SQL migrations must already be applied. If you used
the existing project throughout local setup, no database recreation is needed.
No AI provider API key is required for external MCP connections.

## Build versus runtime configuration

Authentication, Google callbacks, and OAuth discovery read configuration only
when a request arrives. The production build is verified without `.env` files or
app credentials. This does not remove the runtime environment requirements above:
missing/invalid configuration is reported by variable name, without printing values.
Set the variables for the Vercel **Production** environment and redeploy after changes.

OAuth authorization starts with a non-streamed `302` response at `/authorize`.
The permission UI lives at `/oauth/consent`; login returns to that page before
any code is issued. This lets OAuth clients follow a real Location header rather
than depending on a JavaScript/RSC redirect inside an HTTP 200 page. After an OAuth
flow change, reconnect the AI app so it can complete consent and refresh its tools.
