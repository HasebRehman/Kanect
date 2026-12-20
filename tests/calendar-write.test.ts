import {test} from "node:test";
import assert from "node:assert/strict";
import type {calendar_v3} from "googleapis/build/src/apis/calendar/v3.js";
import {calendarWriteInput,applyCalendarWrite} from "../src/connectors/google/calendar-write.ts";
const id="11111111-1111-4111-8111-111111111111";
test("calendar rejects missing details, reversed times and ambiguous event changes",()=>{
 const base={action:"create",request_id:id,fields:{summary:"Planning",start:{date:"2026-12-21"},end:{date:"2026-12-22"}}};
 assert.ok(calendarWriteInput.safeParse(base).success);
 assert.equal(calendarWriteInput.safeParse({...base,fields:{...base.fields,end:{date:"2026-12-20"}}}).success,false);
 assert.equal(calendarWriteInput.safeParse({action:"delete",request_id:id}).success,false);
 assert.equal(calendarWriteInput.safeParse({action:"update",event_id:"abc",request_id:id}).success,false);
 assert.equal(calendarWriteInput.safeParse({...base,fields:{...base.fields,start:{date:"2026-12-21",dateTime:"2026-12-21T10:00:00Z"}}}).success,false);
});
test("calendar creation has a stable retry ID, Meet request and explicit notifications",async()=>{
 let sent:Record<string,unknown>={};
 const api={events:{insert:async(input:Record<string,unknown>)=>{sent=input;return {data:{id:"event"}};}}} as unknown as calendar_v3.Calendar;
 await applyCalendarWrite(api,calendarWriteInput.parse({action:"create",request_id:id,create_meet:true,fields:{summary:"Review",start:{date:"2026-12-21"},end:{date:"2026-12-22"}}}));
 assert.equal(sent.sendUpdates,"all");
 assert.equal(sent.conferenceDataVersion,1);
 assert.equal((sent.requestBody as {id:string}).id,id.replaceAll("-",""));
});
test("calendar edits preserve omitted fields and apply event version precondition",async()=>{
 let body:unknown,headers:unknown;
 const api={events:{patch:async(input:{requestBody:unknown},options:{headers:unknown})=>{body=input.requestBody;headers=options.headers;return {data:{id:"event"}};}}} as unknown as calendar_v3.Calendar;
 await applyCalendarWrite(api,calendarWriteInput.parse({action:"update",event_id:"event",request_id:id,fields:{location:"Office"}}),'"version"');
 assert.deepEqual(body,{location:"Office"});
 assert.deepEqual(headers,{"If-Match":'"version"'});
});
