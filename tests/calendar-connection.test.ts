import {test} from "node:test";
import assert from "node:assert/strict";
import {calendarScopes,hasCalendarAccess} from "../src/connectors/google/calendar-scopes.ts";
test("Calendar requires calendar list and event permissions without Gmail access",()=>{
 assert.deepEqual(calendarScopes,["https://www.googleapis.com/auth/calendar.calendarlist.readonly","https://www.googleapis.com/auth/calendar.events"]);
 assert.equal(hasCalendarAccess([...calendarScopes]),true);
 assert.equal(hasCalendarAccess([calendarScopes[0]]),false);
 assert.equal(hasCalendarAccess([calendarScopes[1]]),false);
 assert.equal(hasCalendarAccess(["https://mail.google.com/"]),false);
 assert.equal(hasCalendarAccess(["https://www.googleapis.com/auth/calendar"]),true);
});
