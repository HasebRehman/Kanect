import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import type { gmail_v1 } from 'googleapis/build/src/apis/gmail/v1.js';
import { actionInput, prepareMailAction, encodeMail, executeMailAction, type PreparedMailAction } from '../src/connectors/google/mail-actions-core.ts';
import { handleMcpRequest } from '../src/lib/mcp/server.ts';

const send: PreparedMailAction = { kind:'send', mailbox:'owner@example.com', to:['friend@example.com'], subject:'A small update', body:'Hello!\nA fresh start.' };
test('MIME encoding preserves text, rejects header injection, and caps recipients',()=>{
  const raw=Buffer.from(encodeMail(send),'base64url').toString('utf8');
  assert.match(raw,/To: friend@example.com\r\n/);
  assert.match(raw,/Content-Type: text\/plain; charset=UTF-8/);
  assert.equal(Buffer.from(raw.split('\r\n\r\n')[1].replaceAll('\r\n',''),'base64').toString(),send.body);
  assert.throws(()=>encodeMail({...send,subject:'hello\r\nBcc: attacker@example.com'}));
  assert.throws(()=>encodeMail({...send,to:['friend@example.com\r\nBcc: attacker@example.com']}));
  assert.equal(actionInput.safeParse({kind:'send',to:Array(11).fill('a@example.com'),subject:'x',body:'x'}).success,false);
  assert.equal(actionInput.safeParse({kind:'delete',message_id:'abc'}).success,false);
  assert.equal(actionInput.safeParse({kind:'trash',message_id:'abc',user_id:'someone-else'}).success,false);
});
function fakeGmail(mailbox='owner@example.com'){
  const calls:{name:string;args:unknown;options:unknown}[]=[];
  const api={users:{getProfile:async()=>({data:{emailAddress:mailbox}}),messages:{
    get:async()=>({data:{threadId:'thread1',payload:{headers:[{name:'From',value:'Original <original@example.com>'},{name:'Reply-To',value:'Support <support@example.com>'},{name:'Subject',value:'An update'},{name:'Message-ID',value:'<original@example.com>'}]}}}),
    send:async(args:unknown,options:unknown)=>{calls.push({name:'send',args,options});return{data:{id:'sent-id'}};},
    trash:async(args:unknown,options:unknown)=>{calls.push({name:'trash',args,options});return{data:{}};},
    untrash:async(args:unknown,options:unknown)=>{calls.push({name:'restore',args,options});return{data:{}};},
  }}} as unknown as gmail_v1.Gmail;
  return {api,calls};
}
test('preparing a reply resolves its actual target and never sends; execution uses the approved thread',async()=>{
  const{api,calls}=fakeGmail();
  const prepared=await prepareMailAction(api,{kind:'reply',message_id:'real-id',body:'Thanks for the update.'});
  assert.deepEqual(prepared.to,['support@example.com']);assert.equal(prepared.subject,'Re: An update');assert.equal(prepared.mailbox,'owner@example.com');assert.equal(calls.length,0);
  const raw=Buffer.from(encodeMail(prepared),'base64url').toString();assert.match(raw,/In-Reply-To: <original@example.com>/);
  await executeMailAction(api,prepared);
  assert.equal(calls.length,1);assert.equal(calls[0].name,'send');assert.deepEqual(calls[0].options,{retry:false});
  assert.equal((calls[0].args as {requestBody:{threadId:string}}).requestBody.threadId,'thread1');
});
test('Trash and Restore use only recoverable methods, and account changes prevent execution',async()=>{
  const{api,calls}=fakeGmail();
  await executeMailAction(api,{kind:'trash',mailbox:send.mailbox,message_id:'abc123',subject:'Fixture'});
  await executeMailAction(api,{kind:'restore',mailbox:send.mailbox,message_id:'abc123',subject:'Fixture'});
  assert.deepEqual(calls.map(c=>c.name),['trash','restore']);
  assert.deepEqual(calls[0].args,{userId:'me',id:'abc123'});
  const changed=fakeGmail('different@example.com');
  await assert.rejects(executeMailAction(changed.api,send),/account changed/);assert.equal(changed.calls.length,0);
});
test('AI can prepare and check actions, never confirm them or select another user',async()=>{
  const request=(name:string,args:unknown)=>new Request('http://localhost/api/mcp',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})});
  let prepared=0;const deps={tools:async()=>{throw new Error('Must not execute Gmail');},audit:async()=>{},actions:{prepare:async()=>{prepared++;return{action_id:'11111111-1111-4111-8111-111111111111',status:'pending',review_url:'https://kanect.example/gmail/actions/11111111-1111-4111-8111-111111111111'};},status:async()=>({status:'pending'})}};
  const result=await(await handleMcpRequest(request('prepare_email_action',{request_id:'request-001',action:{kind:'send',to:['friend@example.com'],subject:'Hi',body:'Hello'}}),deps)).json();
  assert.match(result.result.content[0].text,/review_url/);assert.equal(prepared,1);
  const injection=await(await handleMcpRequest(request('prepare_email_action',{request_id:'request-002',action:{kind:'trash',message_id:'abc',user_id:'other'}}),deps)).json();
  assert.ok(injection.error||injection.result?.isError);assert.equal(prepared,1);
  const confirm=await(await handleMcpRequest(request('confirm_email_action',{action_id:'11111111-1111-4111-8111-111111111111'}),deps)).json();
  assert.ok(confirm.error||confirm.result?.isError);
});
test('database action claims are single-use, scoped, expiring, and inaccessible to browser roles',async()=>{
  const db=new PGlite();
  try{
    await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$select null::uuid$$;");
    await db.exec(await readFile(new URL('../supabase/migrations/202612190003_audit_log.sql',import.meta.url),'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/202612190004_mcp_oauth.sql',import.meta.url),'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/202612190005_mail_actions.sql',import.meta.url),'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/202612190006_gmail_drafts.sql',import.meta.url),'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/202612190007_chat_actions.sql',import.meta.url),'utf8'));
    await db.exec(await readFile(new URL('../supabase/migrations/202612190008_permanent_delete.sql',import.meta.url),'utf8'));
    const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
    await db.query('insert into auth.users values($1),($2)',[a,b]);
    const row=(await db.query<{id:string}>("insert into mail_actions(user_id,request_id,input_hash,kind,payload_enc) values($1,'fixture-request','hash','send','encrypted-fixture') returning id",[a])).rows[0];
    const claim=(user:string)=>db.query("update mail_actions set status='executing' where id=$1 and user_id=$2 and status='pending' and expires_at>now() returning id",[row.id,user]);
    assert.equal((await claim(b)).rows.length,0);
    const attempts=await Promise.all([claim(a),claim(a)]);assert.equal(attempts.reduce((n,r)=>n+r.rows.length,0),1);
    await db.query("update mail_actions set status='unknown' where id=$1",[row.id]);assert.equal((await claim(a)).rows.length,0);
    await db.query("update mail_actions set status='pending',expires_at=now()-interval '1 second' where id=$1",[row.id]);assert.equal((await claim(a)).rows.length,0);
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select * from mail_actions'),/permission denied/);
    await assert.rejects(db.query("update mail_actions set status='completed'"),/permission denied/);
  }finally{await db.close();}
});
