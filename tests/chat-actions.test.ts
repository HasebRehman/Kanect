import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chatPreview,confirmChatAction,previewHash} from '../src/lib/mcp/chat-actions.ts';
import type {MailActionPreview} from '../src/connectors/google/mail-actions-core.ts';
import {oauthService,pkceChallenge,READ_SCOPE,EMAIL_SCOPE,canExecuteMail} from '../src/lib/oauth/core.ts';
import {testDatabase,USER_A} from './helpers/oauth-db.ts';
import {handleMcpRequest} from '../src/lib/mcp/server.ts';
const preview:MailActionPreview={id:'33333333-3333-4333-8333-333333333333',status:'pending',expires_at:'2030-01-01T00:00:00Z',review_url:'https://kanect.example/private-review',action:{kind:'send',mailbox:'owner@example.com',to:['friend@example.com'],subject:'Friday',body:'Friday at 3 works.'}};
test('chat previews contain exact email and no website link; execution requires matching preview and write access',async()=>{
  const result=chatPreview(preview,true);assert.deepEqual(result.preview,preview.action);assert.ok(!JSON.stringify(result).includes('private-review'));assert.ok(!('review_url' in result));
  let calls=0;const service={get:async()=>preview,confirm:async()=>{calls++;return{...preview,status:'completed'};}};
  const args={action_id:preview.id,preview_hash:previewHash(preview),confirmed:true as const};
  await assert.rejects(confirmChatAction(args,false,service),/read-only/);
  await assert.rejects(confirmChatAction({...args,preview_hash:'0'.repeat(64)},true,service),/does not match/);
  await assert.rejects(confirmChatAction({...args,confirmed:false} as unknown as typeof args,true,service));assert.equal(calls,0);
  assert.equal((await confirmChatAction(args,true,service)).status,'completed');assert.equal(calls,1);
});
test('OAuth preserves read-only grants, authorizes explicit actions and refuses refresh upgrades',async()=>{
  const{db,repo}=await testDatabase();
  try{
    const service=oauthService(repo,'https://kanect.example');const redirect='https://ai.example/cb';const verifier='x'.repeat(64);
    const client=await service.register({client_name:'Fixture AI',redirect_uris:[redirect]});
    async function connect(scope:string){const r=await service.start({client_id:client.client_id,redirect_uri:redirect,response_type:'code',code_challenge:pkceChallenge(verifier),code_challenge_method:'S256',resource:service.resource,scope});const code=new URL(await service.approve(r.id,USER_A)).searchParams.get('code')!;return service.token({client_id:client.client_id,grant_type:'authorization_code',code,code_verifier:verifier,redirect_uri:redirect,resource:service.resource},'none');}
    const read=await connect(READ_SCOPE);assert.equal(read.scope,READ_SCOPE);assert.equal(canExecuteMail((await service.authenticate(read.access_token))!.scope),false);
    await assert.rejects(service.token({client_id:client.client_id,grant_type:'refresh_token',refresh_token:read.refresh_token,resource:service.resource,scope:EMAIL_SCOPE},'none'),/cannot upgrade/);
    const full=await connect(EMAIL_SCOPE);assert.equal(full.scope,EMAIL_SCOPE);assert.equal(canExecuteMail((await service.authenticate(full.access_token))!.scope),true);
    const refreshed=await service.token({client_id:client.client_id,grant_type:'refresh_token',refresh_token:full.refresh_token,resource:service.resource},'none');assert.equal(refreshed.scope,EMAIL_SCOPE);assert.equal(canExecuteMail((await service.authenticate(refreshed.access_token))!.scope),true);
  }finally{await db.close();}
});
test('MCP exposes destructive execution separately from preparation, without review URLs',async()=>{
  let completed=false;
  const service={get:async()=>({...preview,status:completed?'completed':'pending'}),confirm:async()=>{completed=true;return{...preview,status:'completed'};}};
  const deps={tools:async()=>{throw new Error('Unused');},audit:async()=>{},actions:{prepare:async()=>chatPreview(preview,true),status:async()=>({status:completed?'completed':'pending'}),execute:(input:Parameters<typeof confirmChatAction>[0])=>confirmChatAction(input,true,service)}};
  const request=(method:string,params?:unknown)=>new Request('https://kanect.example/api/mcp',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
  const list=await(await handleMcpRequest(request('tools/list'),deps)).json();assert.equal(list.result.tools.find((t:{name:string})=>t.name==='execute_email_action').annotations.destructiveHint,true);
  const prepared=await(await handleMcpRequest(request('tools/call',{name:'prepare_email_action',arguments:{request_id:'chat-request',action:{kind:'send',to:preview.action.to,subject:preview.action.subject,body:preview.action.body}}}),deps)).json();
  assert.ok(!prepared.result.content[0].text.includes('review_url'));assert.equal(completed,false);
  const done=await(await handleMcpRequest(request('tools/call',{name:'execute_email_action',arguments:{action_id:preview.id,preview_hash:previewHash(preview),confirmed:true}}),deps)).json();assert.equal(JSON.parse(done.result.content[0].text).status,'completed');
});
