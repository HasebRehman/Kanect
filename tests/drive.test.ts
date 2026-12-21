import {test} from "node:test";
import assert from "node:assert/strict";
import {driveWrite,driveConfirm,driveRead,driveQueryTool} from "../src/connectors/google/drive-core.ts";
import {driveReader,applyDriveWrite,driveSnapshot,driveQueryRead,readStream} from "../src/connectors/google/drive.ts";
import type {drive_v3} from "googleapis/build/src/apis/drive/v3.js";
import {testDatabase} from "./helpers/oauth-db.ts";
import {readFile} from "node:fs/promises";
test("Drive requires targets, explicit confirmation, valid IDs and file names",()=>{
 const input={request_id:"123e4567-e89b-42d3-a456-426614174000",action:"move"};
 assert.equal(driveWrite.safeParse(input).success,false);
 assert.ok(driveWrite.safeParse({...input,file_id:"abc",parent_id:"folder"}).success);
 assert.equal(driveRead.safeParse({file_id:"../other"}).success,false);
 assert.equal(driveConfirm.safeParse({action_id:input.request_id,confirmed:false}).success,false);
});
test("Drive preserves pagination and refuses binary content and permanent folder deletion",async()=>{
 let deletes=0;
 const api={files:{list:async()=>({data:{files:[{id:"abc"}],nextPageToken:"next",incompleteSearch:true}}),get:async()=>({data:{id:"abc",mimeType:"application/pdf"}}),delete:async()=>{deletes++;}}} as unknown as drive_v3.Drive;
 const result=await driveReader(api).list({});assert.equal(result.next_page_token,"next");assert.equal(result.incomplete_search,true);
 const unsupported=await driveReader(api).read({file_id:"abc",content:true});assert.ok("content_available" in unsupported);assert.equal(unsupported.content_available,false);
 await assert.rejects(applyDriveWrite(api,{request_id:"123e4567-e89b-42d3-a456-426614174000",action:"permanent_delete",file_id:"abc"},{trashed:true,mimeType:"application/vnd.google-apps.folder"}));assert.equal(deletes,0);
});
test("Drive action previews are not readable by browser database roles",async()=>{
 const{db}=await testDatabase();try{await db.exec(await readFile(new URL("../supabase/migrations/202612210013_drive_actions.sql",import.meta.url),"utf8"));await db.exec("set role authenticated");await assert.rejects(db.query("select * from drive_actions"),/permission denied/);}finally{await db.close();}
});

test("Drive is discoverable through existing MCP gateway",async()=>{
 const{handleMcpRequest}=await import("../src/lib/mcp/server.ts");
 const no=async()=>({});const response=await handleMcpRequest(new Request("http://localhost/api/mcp",{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json, text/event-stream"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name:"kanect_discover",arguments:{}}})}),{tools:async()=>{throw Error();},audit:async()=>{},connectedApps:async()=>[{service:"drive",ai_access:true}],drive:{query:no,list:no,read:no,prepare:no,execute:no,status:no}});
 const catalog=JSON.parse((await response.json()).result.content[0].text);
 assert.ok(catalog.operations.some((v:{name:string})=>v.name==="search_drive_files"));assert.ok(catalog.operations.some((v:{name:string})=>v.name==="inspect_drive"));assert.ok(catalog.action_operations.some((v:{name:string})=>v.name==="prepare_drive_action"));
});

const request_id="123e4567-e89b-42d3-a456-426614174000";
test("Drive sharing schemas reject unsupported ownership, stale fields and oversized uploads",()=>{
 assert.ok(driveWrite.safeParse({request_id,action:"share",file_id:"abc",permission:{type:"user",role:"reader",email:"person@example.com"}}).success);
 for(const permission of [{type:"user",role:"owner",email:"person@example.com"},{type:"user",role:"writer"},{type:"anyone",role:"reader",email:"person@example.com"}])assert.equal(driveWrite.safeParse({request_id,action:"share",file_id:"abc",permission}).success,false);
 assert.equal(driveWrite.safeParse({request_id,action:"trash",file_id:"abc",text:"silent extra change"}).success,false);
 assert.equal(driveWrite.safeParse({request_id,action:"upload",name:"x",mime_type:"text/plain",data_base64:Buffer.alloc(262145).toString("base64")}).success,false);
 assert.equal(driveQueryTool.safeParse({operation:"replies",file_id:"abc"}).success,false);
});
test("Sharing uses exact recipient, notification choice, link visibility and no ownership transfer",async()=>{
 const calls:Record<string,unknown>[]=[];
 const api={permissions:{create:async(i:Record<string,unknown>)=>{calls.push(i);return {data:{id:"p"}};}}} as unknown as drive_v3.Drive;
 await applyDriveWrite(api,{request_id,action:"share",file_id:"abc",permission:{type:"user",role:"writer",email:"person@example.com",notify:false}});
 assert.equal(calls[0].sendNotificationEmail,false);assert.equal((calls[0].requestBody as {emailAddress:string}).emailAddress,"person@example.com");assert.equal(calls[0].transferOwnership,undefined);
 await applyDriveWrite(api,{request_id,action:"share",file_id:"abc",permission:{type:"anyone",role:"reader"}});
 assert.equal(calls[1].sendNotificationEmail,undefined);assert.equal((calls[1].requestBody as {allowFileDiscovery:boolean}).allowFileDiscovery,false);
});
test("Owner/inherited permissions and other users' comments cannot be mutated",async()=>{
 let permission:Record<string,unknown>={role:"owner"};
 const api={permissions:{get:async()=>({data:permission})},comments:{get:async()=>({data:{id:"c",author:{me:false}}})}} as unknown as drive_v3.Drive;
 await assert.rejects(driveSnapshot(api,driveWrite.parse({request_id,action:"remove_permission",file_id:"abc",permission_id:"p"})),/Ownership/);
 permission={role:"reader",permissionDetails:[{inherited:true}]};
 await assert.rejects(driveSnapshot(api,driveWrite.parse({request_id,action:"remove_permission",file_id:"abc",permission_id:"p"})),/Inherited/);
 await assert.rejects(driveSnapshot(api,driveWrite.parse({request_id,action:"delete_comment",file_id:"abc",comment_id:"c"})),/own comments/);
});
test("Native content cannot be accidentally overwritten through the binary update endpoint",async()=>{
 const api={} as drive_v3.Drive;
 await assert.rejects(applyDriveWrite(api,{request_id,action:"update_text",file_id:"abc",text:"replace"},{mimeType:"application/vnd.google-apps.document"}),/Native document/);
 await assert.rejects(applyDriveWrite(api,{request_id,action:"delete_revision",file_id:"abc",revision_id:"r"},{mimeType:"application/vnd.google-apps.spreadsheet"}),/binary/);
});
test("Document text decoding preserves split UTF-8 and bounded streams stop oversized responses",async()=>{
 const{Readable}=await import("node:stream");const bytes=Buffer.from("Hello ??");
 assert.equal((await readStream(Readable.from([bytes.subarray(0,8),bytes.subarray(8)]))).toString(),"Hello ??");
 await assert.rejects(readStream(Readable.from([Buffer.alloc(11)]),10),/supported chat size/);
});
test("Revision and permission queries return pagination without claiming complete history",async()=>{
 const api={permissions:{list:async()=>({data:{permissions:[{id:"p"}],nextPageToken:"next"}})},revisions:{list:async()=>({data:{revisions:[{id:"r"}]}})}} as unknown as drive_v3.Drive;
 const permissions=await driveQueryRead(api,{operation:"permissions",file_id:"abc"});assert.ok("next_page_token" in permissions);assert.equal(permissions.next_page_token,"next");
 const revisions=await driveQueryRead(api,{operation:"revisions",file_id:"abc"});assert.ok("note" in revisions);
});

test("Drive migration serializes same-file writes and releases locks for recorded outcomes",async()=>{
 const{db}=await testDatabase();try{
 await db.exec(await readFile(new URL("../supabase/migrations/202612210013_drive_actions.sql",import.meta.url),"utf8"));
 const migration=await readFile(new URL("../supabase/migrations/202612220014_drive_extended.sql",import.meta.url),"utf8");await db.exec(migration);await db.exec(migration);
 await db.exec("insert into mcp_clients(client_id,client_name,redirect_uris,token_endpoint_auth_method) values ('drive-test','Test',array['https://example.com/callback'],'none')");
 await db.exec("insert into drive_actions(user_id,client_id,request_id,payload,target_file_id) values ('11111111-1111-4111-8111-111111111111','drive-test','123e4567-e89b-42d3-a456-426614174000','encrypted','file-a'),('22222222-2222-4222-8222-222222222222','drive-test','123e4567-e89b-42d3-a456-426614174001','encrypted','file-a')");
 await db.exec("update drive_actions set status='executing' where user_id='11111111-1111-4111-8111-111111111111'");
 await assert.rejects(db.exec("update drive_actions set status='executing' where user_id='22222222-2222-4222-8222-222222222222'"),/unique/);
 await db.exec("update drive_actions set status='completed' where user_id='11111111-1111-4111-8111-111111111111'");
 await db.exec("update drive_actions set status='executing' where user_id='22222222-2222-4222-8222-222222222222'");
 }finally{await db.close();}
});
