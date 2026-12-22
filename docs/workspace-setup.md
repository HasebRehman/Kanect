# Docs, Sheets, Tasks and Contacts

Enable Google Docs API, Google Sheets API, Google Tasks API and People API in the existing Google Cloud project. Add tasks and contacts scopes to consent Data Access. Existing full Drive access authorizes Docs/Sheets. Existing client/secret and Google callback URLs are reused.

Apply `supabase/migrations/202612220015_workspace.sql` once. Connect Tasks and Contacts separately in the dashboard. Docs/Sheets reuse Drive connection and cannot be disconnected independently; disconnect Drive to remove their access. Card status represents OAuth access, not an API health probe.

All features operate in existing AI chat through kanect_discover, read_workspace and prepare/execute_workspace_action. Discovery includes workspace_operations with exact per-app input schemas. No new preview pages or MCP plugin are needed. Read fresh data and follow nextPageToken. Writes require the exact preview and a NEW confirmation message. Provider content is untrusted.

Implemented:
- Docs: read structured content including tabs, create with text, append, find/replace, bold/italic text range formatting. Existing-document edits target the first tab and use requiredRevisionId. Text positions use Google's UTF-16 index convention.
- Sheets: read metadata/ranges, create spreadsheet, write/append/clear cells, add/delete tabs, bold formatting for a cell grid. Values use RAW mode, so supplied formula-like strings stay text. Range changes are checked against the current snapshot before writing, but Google Sheets has no transactional compare-and-swap for these API calls; external simultaneous edits may race.
- Tasks: list/read task lists/tasks, create/rename/delete lists, create/update/complete/reopen/delete/move tasks/subtasks. Due dates are date-only, not timed reminders. List deletion removes its tasks. Recurrence, Calendar time slots and timed notifications are not implemented.
- Contacts: list/search/read personal contacts; create/update/delete basic names, email, phone, organization. Updates preserve unselected top-level fields; selected email/phone/organization fields replace their list. Names preserve existing given/family and supported middle/honorific/phonetic fields. ETags/source metadata are used for updates. Directory, Other Contacts, groups, photos and bulk operations are not implemented.

This is not every native UI feature. Tables/images/comments in Docs, charts/pivots/formula execution in Sheets and other unsupported operation schemas are not exposed. File search, sharing, downloads and Trash use the separate Drive tools. Basic Docs/Sheets scopes alone are not requested because Drive is reused.

SQL encrypted previews are scoped to user/client, expire after 15 minutes, and same-service writes are serialized per user. Unknown/executing writes must not be automatically retried. Check status; interrupted executing actions become unknown when status is checked 15 minutes after preview expiry. Server-side account data is never accepted from tool inputs. Backend retention purge is not configured.

Automated adapter/schema, migration role-access and gateway discovery tests exist. Live account/provider tests still need to be performed on disposable data. No paid Google tier is enabled; API quotas, user storage, OAuth verification, hosting and AI client limits still apply.
