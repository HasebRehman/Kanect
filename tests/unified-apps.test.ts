import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import type {calendar_v3} from "googleapis/build/src/apis/calendar/v3.js";
import {ALL_APP_SCOPE,CALENDAR_READ_SCOPE,READ_SCOPE,scopeSchema,oauthService,pkceChallenge} from "../src/lib/oauth/core.ts";
import {testDatabase,USER_A} from "./helpers/oauth-db.ts";
import {calendarReader} from "../src/connectors/google/calendar.ts";
import {handleMcpRequest,ToolError} from "../src/lib/mcp/server.ts";
import type {GmailTools} from "../src/connectors/google/gmail.ts";
function request(method:string,params:unknown={}){return new Request("https://kanect.example/api/mcp",{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json, text/event-stream"},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params})});}
test("one OAuth client and grant support Gmail and Calendar; old tokens never gain Calendar by refresh",async()=>{
 const {db,repo}=await testDatabase();try{
  await db.exec("create table audit_log(tool_name text constraint audit_log_tool_name_check check(tool_name='search_emails'))");
  const migration=await readFile(new URL('../supabase/migrations/202612200009_calendar_tools.sql',import.meta.url),'utf8');
  await db.exec(migration);await db.exec(migration);
  await db.exec("insert into audit_log values ('search_emails'),('permanent_delete_email'),('list_calendars'),('list_calendar_events'),('read_calendar_event')");
  await assert.rejects(db.exec("insert into audit_log values ('unknown_tool')"));
  const oauth=oauthService(repo,"https://kanect.example");const client=await oauth.register({redirect_uris:["https://ai.example/callback"]});const verifier="a".repeat(64);
  async function connect(scope?:string){const r=await oauth.start({client_id:client.client_id,redirect_uri:client.redirect_uris[0],response_type:"code",code_challenge:pkceChallenge(verifier),code_challenge_method:"S256",resource:oauth.resource,...(scope?{scope}:{})});const code=new URL(await oauth.approve(r.id,USER_A)).searchParams.get("code")!;return oauth.token({grant_type:"authorization_code",client_id:client.client_id,code,code_verifier:verifier,redirect_uri:client.redirect_uris[0],resource:oauth.resource},"none");}
  const combined=await connect();assert.equal(combined.scope,ALL_APP_SCOPE);assert.equal((await oauth.authenticate(combined.access_token))?.scope,ALL_APP_SCOPE);
  assert.equal((await db.query<{count:number}>("select count(*)::int as count from mcp_clients")).rows[0].count,1);
  assert.equal((await db.query<{count:number}>("select count(*)::int as count from mcp_grants")).rows[0].count,1);
  const legacy=await connect(READ_SCOPE);await assert.rejects(oauth.token({grant_type:"refresh_token",client_id:client.client_id,refresh_token:legacy.refresh_token,resource:oauth.resource,scope:`${READ_SCOPE} ${CALENDAR_READ_SCOPE}`},"none"),/cannot upgrade/);
  const refreshed=await oauth.token({grant_type:"refresh_token",client_id:client.client_id,refresh_token:legacy.refresh_token,resource:oauth.resource},"none");assert.equal(refreshed.scope,READ_SCOPE);
  assert.equal(scopeSchema.parse(CALENDAR_READ_SCOPE),CALENDAR_READ_SCOPE);assert.equal(scopeSchema.safeParse("calendar:write").success,false);
 }finally{await db.close();}
});
test("same MCP endpoint discovers and reads both apps, and Calendar works independently of Gmail availability",async()=>{
 const audit:string[]=[];const calls:string[]=[];
 const api={calendarList:{list:async()=>({data:{items:[{id:"primary",summary:"My calendar",timeZone:"Asia/Karachi"}]}})},events:{list:async()=>({data:{items:[{id:"meeting",summary:"Design review",start:{dateTime:"2026-12-20T10:00:00+05:00"},end:{dateTime:"2026-12-20T11:00:00+05:00"}}]}}),get:async()=>({data:{id:"meeting",summary:"Design review"}})}} as unknown as calendar_v3.Calendar;
 const deps={audit:async(name:string)=>{audit.push(name);},tools:async()=>({search_emails:async()=>{calls.push("gmail");return{messages:[{id:"mail",subject:"Agenda"}]};}} as unknown as GmailTools),calendar:async()=>{calls.push("calendar");return calendarReader(api);}};
 const discovery=await(await handleMcpRequest(request("tools/list"),deps)).json();const names=discovery.result.tools.map((t:{name:string})=>t.name);assert.ok(names.includes("search_emails"));assert.ok(names.includes("list_calendars"));assert.ok(names.includes("list_calendar_events"));assert.ok(names.includes("read_calendar_event"));
 const mail=await(await handleMcpRequest(request("tools/call",{name:"search_emails",arguments:{query:"is:unread"}}),deps)).json();assert.equal(JSON.parse(mail.result.content[0].text).messages[0].subject,"Agenda");
 const events=await(await handleMcpRequest(request("tools/call",{name:"list_calendar_events",arguments:{calendar_id:"primary",timezone:"Asia/Karachi",period:"today"}}),deps)).json();assert.equal(JSON.parse(events.result.content[0].text).events[0].title,"Design review");assert.deepEqual(calls,["gmail","calendar"]);
 const onlyCalendar={...deps,tools:async()=>{throw new ToolError("Gmail not connected");}};const list=await(await handleMcpRequest(request("tools/call",{name:"list_calendars",arguments:{}}),onlyCalendar)).json();assert.equal(JSON.parse(list.result.content[0].text).calendars[0].id,"primary");
 const denied={...deps,calendar:async()=>{throw new ToolError("Reauthorize this same Kanect connection with calendar:read");}};const noGrant=await(await handleMcpRequest(request("tools/call",{name:"list_calendars",arguments:{}}),denied)).json();assert.equal(noGrant.result.isError,true);assert.match(noGrant.result.content[0].text,/same Kanect connection/);
 assert.ok(audit.includes("list_calendar_events"));
});
