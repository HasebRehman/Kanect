import {test} from "node:test";
import assert from "node:assert/strict";
import type {calendar_v3} from "googleapis/build/src/apis/calendar/v3.js";
import {calendarQuery,calendarRange,calendarEvent,calendarReader} from "../src/connectors/google/calendar.ts";
test("calendar date ranges respect timezone midnight and daylight saving",()=>{
 const r=calendarRange("today","Asia/Karachi",undefined,new Date("2026-12-19T20:00:00Z"));
 assert.equal(r.timeMin,"2026-12-19T19:00:00Z");assert.equal(r.timeMax,"2026-12-20T19:00:00Z");
 const dst=calendarRange("date","America/New_York","2026-03-08");assert.equal((Date.parse(dst.timeMax)-Date.parse(dst.timeMin))/3600000,23);
 assert.equal(calendarQuery.safeParse({timezone:"bad/timezone"}).success,false);
 assert.equal(calendarQuery.safeParse({action:"event"}).success,false);
});
test("event display preserves all-day end dates and strips executable descriptions and unsafe links",()=>{
 const e=calendarEvent({id:"event",summary:"Holiday",start:{date:"2026-12-20"},end:{date:"2026-12-22"},description:"<p>Plans</p><script>bad()</script>",hangoutLink:"javascript:alert(1)",recurrence:["RRULE:FREQ=DAILY"]});
 assert.equal(e.all_day,true);assert.equal(e.end,"2026-12-22");assert.equal(e.recurring,true);assert.equal(e.description,"Plans");assert.equal(e.meet_url,null);
});
test("calendar reads paginate calendars and expand recurring events with explicit time bounds",async()=>{
 const calls:Record<string,unknown>[]=[];
 const api={
  calendarList:{list:async(p:Record<string,unknown>)=>({data:p.pageToken?{items:[{id:"work",summary:"Work"}]}:{items:[{id:"mine",summary:"Mine",primary:true,timeZone:"Asia/Karachi"}],nextPageToken:"next"}})},
  events:{list:async(p:Record<string,unknown>)=>{
   calls.push(p);
   return {data:{items:[{id:"one",start:{date:"2026-12-20"},end:{date:"2026-12-21"}},{id:"removed",status:"cancelled"}],nextPageToken:"more"}};
  }},
 } as unknown as calendar_v3.Calendar;
 const reader=calendarReader(api);assert.equal((await reader.calendars()).calendars.length,2);
 const events=await reader.events(calendarQuery.parse({calendar_id:"work",period:"date",date:"2026-12-20",timezone:"Asia/Karachi",page_token:"older"}));
 assert.equal(events.events.length,1);assert.equal(events.next_page_token,"more");assert.equal(calls[0].singleEvents,true);assert.equal(calls[0].calendarId,"work");assert.equal(calls[0].pageToken,"older");assert.equal(calls[0].timeMin,"2026-12-19T19:00:00Z");
});
