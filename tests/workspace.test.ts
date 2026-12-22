import {test} from "node:test";
import assert from "node:assert/strict";
import {schemaFor,workspaceConfirm} from "../src/connectors/google/workspace-core.ts";
import {workspaceApply,workspaceReadApi,workspaceSnapshot,type RequestFn} from "../src/connectors/google/workspace-api.ts";
import {testDatabase} from "./helpers/oauth-db.ts";
import {readFile} from "node:fs/promises";
test("Workspace schemas forbid injected endpoints, unknown fields, invalid contacts and unconfirmed execution",()=>{
 assert.throws(()=>schemaFor("docs","constructor"));
 assert.equal(schemaFor("contacts","create",true).safeParse({email:"invalid"}).success,false);
 assert.equal(schemaFor("sheets","write",true).safeParse({spreadsheet_id:"abc",range:"A1",values:[[1]],user_id:"other"}).success,false);
 assert.equal(workspaceConfirm.safeParse({action_id:"123e4567-e89b-42d3-a456-426614174000",confirmed:false}).success,false);
});
test("Docs writes use first tab and required revision; Sheets writes use RAW values",async()=>{
 const calls:Parameters<RequestFn>[]=[];const request:RequestFn=async(...args)=>{calls.push(args);return {};};
 await workspaceApply(request,"docs","replace_text",{document_id:"doc",find:"before",replacement:"after"},{revisionId:"rev",tabs:[{tabProperties:{tabId:"first"}}]});
 const doc=calls[0][3] as {writeControl:{requiredRevisionId:string};requests:{replaceAllText:{tabsCriteria:{tabIds:string[]}}}[]};
 assert.equal(doc.writeControl.requiredRevisionId,"rev");assert.deepEqual(doc.requests[0].replaceAllText.tabsCriteria.tabIds,["first"]);
 await assert.rejects(workspaceApply(request,"docs","append",{document_id:"doc",text:"new"},{}),/revision/);
 await workspaceApply(request,"sheets","write",{spreadsheet_id:"s",range:"A1",values:[["=IMPORTXML(unsafe)"]]},{});assert.equal(calls.at(-1)?.[4]?.valueInputOption,"RAW");
});
test("Tasks preserve date-only due semantics and conditional updates",async()=>{
 const calls:Parameters<RequestFn>[]=[];const request:RequestFn=async(...args)=>{calls.push(args);return {};};
 await workspaceApply(request,"tasks","update",{list_id:"list",task_id:"task",due:"2026-12-25",completed:true},{etag:"old"});
 const call=calls[0];assert.equal((call[3] as {due:string}).due,"2026-12-25T00:00:00.000Z");assert.equal(call[5],"old");
 await workspaceReadApi(request,"tasks","list",{list_id:"list",page_token:"next"});assert.equal(calls.at(-1)?.[4]?.pageToken,"next");
});
test("Contact updates keep untouched fields out of update mask and preserve the other name",async()=>{
 const calls:Parameters<RequestFn>[]=[];const request:RequestFn=async(...args)=>{calls.push(args);return {};};
 await workspaceApply(request,"contacts","update",{resource_name:"people/abc",fields:{given_name:"New"}},{etag:"etag",names:[{givenName:"Old",familyName:"Family",metadata:{primary:true}}],metadata:{sources:[{type:"CONTACT",etag:"source"}]}});
 const call=calls[0],body=call[3] as {names:{givenName:string;familyName:string;metadata?:unknown}[];etag:string};assert.equal(body.names[0].familyName,"Family");assert.equal(body.names[0].metadata,undefined);assert.equal(call[4]?.updatePersonFields,"names");assert.equal(body.etag,"etag");
});
test("Workspace create previews read no existing data, updates read current target",async()=>{
 let reads=0;const request:RequestFn=async()=>{reads++;return {};};assert.equal(await workspaceSnapshot(request,"docs","create",{title:"Test"}),null);assert.equal(reads,0);
 await workspaceSnapshot(request,"contacts","delete",{resource_name:"people/abc"});assert.equal(reads,1);
});
test("Workspace migration expands only supported services and hides previews from browser roles",async()=>{
 const{db}=await testDatabase();try{await db.exec("create table connections(service text constraint connections_service_check check(service in ('gmail','drive','calendar')))");await db.exec(await readFile(new URL("../supabase/migrations/202612220015_workspace.sql",import.meta.url),"utf8"));await db.exec("insert into connections values ('tasks'),('contacts')");await assert.rejects(db.exec("insert into connections values ('unknown')"),/check/);await db.exec("set role authenticated");await assert.rejects(db.query("select * from workspace_actions"),/permission denied/);}finally{await db.close();}
});
test("Existing MCP discovery exposes all four apps without a second plugin",async()=>{
 const{handleMcpRequest}=await import("../src/lib/mcp/server.ts");const no=async()=>({});
 const response=await handleMcpRequest(new Request("http://localhost/api/mcp",{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json, text/event-stream"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name:"kanect_discover",arguments:{}}})}),{tools:async()=>{throw Error();},audit:async()=>{},connectedApps:async()=>[],workspace:{read:no,prepare:no,execute:no,status:no}});
 const result=JSON.parse((await response.json()).result.content[0].text);assert.deepEqual([...new Set(result.workspace_operations.map((op:{service:string})=>op.service))].sort(),["contacts","docs","sheets","tasks"]);assert.ok(result.action_operations.some((op:{name:string})=>op.name==="prepare_workspace_action"));
});
