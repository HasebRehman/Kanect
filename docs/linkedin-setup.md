# LinkedIn AI-only setup

Implemented: OAuth, text/link publishing, text edits and deletion of posts published by this connection, backend scheduling, schedule listing and cancellation. No website feed or saved-post preview. No image/video upload, comments, reactions or DMs in this first version. Schedule changes require cancelling the old schedule and confirming a new one.

1. Create a LinkedIn Developer app associated with a LinkedIn Page. Request **Sign In with LinkedIn using OpenID Connect** and **Share on LinkedIn**. Publishing needs `w_member_social`.
2. Register exact callback URLs for each environment:
   - `http://localhost:3000/api/connect/linkedin/callback`
   - `https://kanect-mcp.vercel.app/api/connect/linkedin/callback`
3. Set `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, `LINKEDIN_API_VERSION=202611`, and a long random `CRON_SECRET` in server environment settings. Existing Supabase and token encryption configuration is also required. Never send secrets in chat or commit them.
4. Apply `supabase/migrations/202612210012_linkedin.sql` once in Supabase SQL Editor.
5. Configure a trusted background scheduler to call `GET /api/cron/linkedin` every minute, with `Authorization: Bearer <CRON_SECRET>`. This must run without a browser. No scheduler has been provisioned by this change. A platform scheduler supporting minute intervals is required; check your deployment plan. The handler claims at most ten jobs per call; each provider request times out after 20 seconds. Late jobs publish on the next successful invocation, so minute-exact delivery is not guaranteed.
6. Connect LinkedIn from the dashboard. Use the existing AI connection: `kanect_discover`, `kanect_read` operation `list_linkedin_posts`, and `kanect_action` operations `prepare_linkedin_action` / `execute_linkedin_action`.

## Chat tests

- Ask for a text post; check full content and account preview. Confirm in a NEW message. Check LinkedIn once; status must be completed before claiming success.
- Schedule a post several minutes ahead with an explicit timezone and offset; confirm. Close the browser and verify the scheduler publishes it once.
- List schedules, cancel one after confirmation, and verify it never publishes.
- Edit text of a completed post using its returned ID; confirm and check LinkedIn. Then explicitly delete the test post and confirm.
- Reject an action; it must remain unpublished and pending previews expire after 30 minutes.
- Disconnect LinkedIn; pending schedules are cancelled. An in-flight provider request may still finish.
- Expired access, revoked AI grant or changed LinkedIn account must prevent a pending job publishing to a different account.

Scheduled content is stored only in backend tables protected from direct authenticated reads. History is exposed only through the authenticated AI gateway, scoped to its user and client. Tokens use the existing encryption helper. No automatic token renewal is assumed: reconnect after expiry. Unknown/executing outcomes are never automatically retried; check LinkedIn before preparing another publish. Old completed history remains until account deletion; no automatic retention purge is configured.

This code has not been live-tested against a LinkedIn account. Product access and supported API version must be verified during integration testing. Media posting is a separate follow-up.
