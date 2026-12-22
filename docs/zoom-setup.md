# Zoom setup (AI only)

1. Create a General App, **User-managed**, in Zoom Marketplace. Start with Development credentials.
2. Add the exact development OAuth redirect and allow-list entry: `http://localhost:3000/api/connect/zoom/callback`. Production needs its own credentials/configuration and HTTPS URL: `https://kanect-mcp.vercel.app/api/connect/zoom/callback`.
3. Enable only these user scopes:
   - `user:read:user`
   - `meeting:read:list_meetings`
   - `meeting:read:meeting`
   - `meeting:write:meeting`
   - `meeting:update:meeting`
   - `meeting:delete:meeting`
4. Set `ZOOM_CLIENT_ID` and `ZOOM_CLIENT_SECRET` in `.env.local`. Never commit credentials. Production environment variables belong in Vercel; development and production credentials differ.
5. Run `supabase/migrations/202612220016_zoom.sql` once in Supabase SQL Editor.
6. Open Kanect dashboard and choose **Connect Zoom**. Start here so Kanect creates its OAuth state cookie. Do not begin by using Marketplace's generated Add App authorization URL.
7. Approve access, then use your existing Kanect AI connection. Ask it to discover current connected apps and list upcoming Zoom meetings.

## Supported operations and test sequence

Zoom uses the same `kanect_discover`, `kanect_read`, `kanect_action` gateway as the other apps. No meeting preview page is added to the website.

- Read connected profile; list upcoming hosted meetings with pagination; read meeting details.
- Create an individual scheduled meeting (type 2), topic, agenda, time/timezone, duration, waiting room and mute-on-entry.
- Update or delete your own individual scheduled meeting after a fresh preview and confirmation. Recurring and instant meetings are read-only in this version.
- Preview the exact account, topic, date/time/timezone and changes in chat; wait for a NEW confirmation before executing. Return participant join URLs, never host launch URLs or credentials.

Test with a disposable meeting: list; prepare create for a future time; confirm; read returned meeting ID; prepare reschedule; confirm; read; prepare deletion; confirm; verify deletion. No actual meeting is created by the automated tests. OAuth approval and these live operations require the user's Zoom account.

Account plan and API limits apply (Basic meeting duration/participant limits remain Zoom-controlled). This implementation does not send separate email invitations, host/join meetings, access live media, manage webinars or cloud recordings. Production use by external users requires Zoom's applicable distribution/review process; local testing does not publish the app.

Tokens and action previews/results are encrypted at rest. Browser roles can read only their own connection metadata. Refresh tokens rotate under a database lease. Unknown mutation outcomes are not retried automatically; check meeting list/details first. Check an interrupted action's status after its preview expiry plus 15 minutes to release a stale execution lock as unknown.

Official references: https://developers.zoom.us/docs/integrations/oauth/ and https://developers.zoom.us/docs/build-flow/basic-info/oauth-info/.
