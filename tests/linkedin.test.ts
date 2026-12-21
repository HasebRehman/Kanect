import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {linkedinInput,linkedinExecute} from "../src/connectors/linkedin/core.ts";
import {testDatabase} from "./helpers/oauth-db.ts";
const base={request_id:"123e4567-e89b-42d3-a456-426614174000",operation:"publish",text:"A test post",timezone:"Asia/Karachi"};
test("LinkedIn validates schedules, confirmation, ownership inputs and safe URLs",()=>{
 assert.ok(linkedinInput.safeParse(base).success);
 for(const input of [{...base,text:""},{...base,timezone:"invalid"},{...base,scheduled_at:"2000-01-01T00:00:00Z"},{...base,link:"javascript:alert(1)"},{...base,user_id:"another"},{...base,operation:"delete"}])assert.equal(linkedinInput.safeParse(input).success,false);
 assert.equal(linkedinExecute.safeParse({action_id:base.request_id,confirmed:false}).success,false);
});
test("LinkedIn storage hides content/tokens and atomically claims a schedule once",async()=>{
 const{db}=await testDatabase();
 try{
 await db.exec(await readFile(new URL("../supabase/migrations/202612210012_linkedin.sql",import.meta.url),"utf8"));
 await db.exec("set role authenticated");
 await assert.rejects(db.query("select * from linkedin_jobs"),/permission denied/);
 await assert.rejects(db.query("select token_enc from linkedin_connections"),/permission denied/);
 await db.exec("reset role");
 // Minimal ownership graph, separate from browser roles.
 await db.exec("insert into auth.users(id) values ('123e4567-e89b-42d3-a456-426614174000') on conflict do nothing");
 await db.exec("insert into mcp_clients(client_id,client_name,redirect_uris,token_endpoint_auth_method) values ('linkedin-test','Test',array['https://example.com/callback'],'none')");
 const clients=await db.query<{client_id:string}>("select client_id from mcp_clients limit 1");
 {
 const args=[base.request_id,clients.rows[0].client_id];
 await db.query("insert into linkedin_jobs(user_id,client_id,request_id,operation,subject,text,run_at,timezone,status) values($1,$2,$1,'publish','member','test',now(),'Asia/Karachi','scheduled')",args);
 const first=await db.query("update linkedin_jobs set status='executing' where request_id=$1 and status='scheduled' returning id",[base.request_id]);
 const second=await db.query("update linkedin_jobs set status='executing' where request_id=$1 and status='scheduled' returning id",[base.request_id]);
 assert.equal(first.rows.length,1);assert.equal(second.rows.length,0);
 }
 }finally{await db.close();}
});

test("Existing MCP gateway discovers and validates LinkedIn actions without native new tools",async()=>{
 const {handleMcpRequest}=await import("../src/lib/mcp/server.ts");
 const calls:unknown[]=[];
 const deps={tools:async()=>{throw new Error("Not Gmail");},audit:async()=>{},connectedApps:async()=>[{service:"linkedin",ai_access:true}],actions:{prepare:async()=>null,status:async()=>null},linkedin:{list:async()=>({jobs:[]}),prepare:async(input:unknown)=>{calls.push(linkedinInput.parse(input));return {status:"pending"};},execute:async(input:unknown)=>linkedinExecute.parse(input)}};
 async function call(name:string,args:unknown){const response=await handleMcpRequest(new Request("http://localhost/api/mcp",{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json, text/event-stream"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}})}),deps);return (await response.json()).result;}
 const catalog=JSON.parse((await call("kanect_discover",{})).content[0].text);
 assert.ok(catalog.action_operations.some((op:{name:string})=>op.name==="prepare_linkedin_action"));
 assert.ok(catalog.operations.some((op:{name:string})=>op.name==="list_linkedin_posts"));
 await call("kanect_action",{operation:"prepare_linkedin_action",input:base});assert.equal(calls.length,1);
 assert.equal((await call("kanect_action",{operation:"execute_linkedin_action",input:{action_id:base.request_id,confirmed:false}})).isError,true);
});
