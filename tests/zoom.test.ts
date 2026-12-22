import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {zoomRead,zoomWrite,zoomConfirm,publicMeeting,meetingBody} from "../src/connectors/zoom/core.ts";
import {testDatabase,USER_A,USER_B} from "./helpers/oauth-db.ts";
const request_id="123e4567-e89b-42d3-a456-426614174000";
const create={request_id,action:"create",fields:{topic:"Test",start_time:"2099-12-25T12:00:00+05:00",timezone:"Asia/Karachi"}};
test("Zoom mutations reject invalid targets, injected settings and missing confirmation",()=>{
 assert.equal(zoomRead.safeParse({operation:"read",meeting_id:"../users/me"}).success,false);
 assert.equal(zoomRead.safeParse({operation:"list",page_size:101}).success,false);
 assert.equal(zoomWrite.safeParse({...create,fields:{...create.fields,host_id:"other"}}).success,false);
 assert.equal(zoomWrite.safeParse({...create,fields:{...create.fields,timezone:"nonsense"}}).success,false);
 assert.equal(zoomWrite.safeParse({request_id,action:"delete",meeting_id:"123456789",fields:{topic:"different"}}).success,false);
 assert.equal(zoomWrite.safeParse({request_id,action:"update",meeting_id:"123456789"}).success,false);
 assert.equal(zoomConfirm.safeParse({action_id:request_id,confirmed:false}).success,false);
 assert.equal(zoomWrite.safeParse({...create,fields:{...create.fields,start_time:"2000-01-01T00:00:00Z"}}).success,false);
});
test("Meeting responses exclude host launch secrets and meeting writes keep waiting rooms on by default",()=>{
 const safe=publicMeeting({id:123456789,topic:"Test",start_url:"host-secret",zak:"secret",access_token:"secret",join_url:"https://zoom.us/j/123456789",settings:{waiting_room:true,secret:"hidden"}});
 const json=JSON.stringify(safe);assert.ok(!json.includes("secret"));assert.ok(!json.includes("start_url"));assert.ok(json.includes("join_url"));
 assert.throws(()=>publicMeeting({topic:"Missing ID"}),/invalid meeting ID/);
 const body=meetingBody(zoomWrite.parse(create));assert.equal(body.type,2);assert.equal(body.settings.waiting_room,true);
 const patch=meetingBody(zoomWrite.parse({request_id,action:"update",meeting_id:"123456789",fields:{topic:"Changed"}}));assert.equal(patch.type,undefined);assert.deepEqual(patch.settings,{});
});
test("Zoom storage exposes only own connection metadata and hides credentials/previews",async()=>{
 const{db}=await testDatabase();try{
 await db.exec(await readFile(new URL("../supabase/migrations/202612220016_zoom.sql",import.meta.url),"utf8"));
 await db.query("insert into zoom_connections(user_id,zoom_user_id,email,access_enc,refresh_enc,scopes,expires_at) values($1,'za','a@example.com','encrypted','encrypted','{}',now()),($2,'zb','b@example.com','encrypted','encrypted','{}',now())",[USER_A,USER_B]);
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[USER_A]);await db.exec("set role authenticated");
 assert.equal((await db.query("select email from zoom_connections")).rows.length,1);
 await assert.rejects(db.query("select access_enc from zoom_connections"),/permission denied/);
 await assert.rejects(db.query("select * from zoom_actions"),/permission denied/);
 await assert.rejects(db.query("delete from zoom_connections"),/permission denied/);
 }finally{await db.close();}
});
test("Existing AI gateway discovers and dispatches Zoom without a new plugin",async()=>{
 const{handleMcpRequest}=await import("../src/lib/mcp/server.ts");let seen:unknown;
 const no=async()=>({});const deps={tools:async()=>{throw Error();},audit:async()=>{},connectedApps:async()=>[{service:"zoom",ai_access:true}],zoom:{read:async(v:unknown)=>{seen=v;return {meetings:[]};},prepare:no,execute:no,status:no}};
 async function call(name:string,args:unknown){const response=await handleMcpRequest(new Request("http://localhost/api/mcp",{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json, text/event-stream"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}})}),deps);return (await response.json()).result;}
 const catalog=JSON.parse((await call("kanect_discover",{})).content[0].text);assert.ok(catalog.operations.some((op:{name:string})=>op.name==="read_zoom"));assert.ok(catalog.action_operations.some((op:{name:string})=>op.name==="prepare_zoom_action"));
 const result=await call("kanect_read",{operation:"read_zoom",input:{operation:"list"}});assert.ok(!result.isError);assert.equal((seen as {operation:string}).operation,"list");
});
