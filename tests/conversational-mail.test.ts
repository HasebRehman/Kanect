import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {gmail_v1} from 'googleapis/build/src/apis/gmail/v1.js';
import {gmailTools} from '../src/connectors/google/gmail.ts';
import {prepareMailAction,executeMailAction,type MailActionInput,type MailActionPreview,hasMailManagement,fullMailScope} from '../src/connectors/google/mail-actions-core.ts';
import {chatPreview,confirmChatAction,previewHash} from '../src/lib/mcp/chat-actions.ts';

test('conversational read, today summary, save draft, Trash, Restore and permanent delete use no action URLs',async()=>{
  let trashed=false;const calls:string[]=[];let request:Record<string,unknown>={};
  const message=()=>({id:'email-one',labelIds:trashed?['TRASH']:['INBOX'],payload:{mimeType:'text/plain',headers:[{name:'From',value:'friend@example.com'},{name:'Subject',value:'Friday plans'}],body:{data:Buffer.from('Meet on Friday at 3.').toString('base64url')}}});
  const api={users:{getProfile:async()=>({data:{emailAddress:'owner@example.com'}}),messages:{
    list:async(args:Record<string,unknown>)=>{request=args;return{data:{messages:[{id:'email-one'}]}};},get:async()=>({data:message()}),
    trash:async()=>{trashed=true;calls.push('trash');},untrash:async()=>{trashed=false;calls.push('restore');},delete:async(_:unknown,options:unknown)=>{assert.deepEqual(options,{retry:false});calls.push('permanent');},
  },drafts:{create:async()=>{calls.push('draft');return{data:{id:'draft-one'}};}}}} as unknown as gmail_v1.Gmail;
  const tools=gmailTools(api);
  const today=await tools.search_emails({query:'in:anywhere',max_results:5,period:'today',timezone:'Asia/Karachi'});
  assert.equal(today.messages[0].subject,'Friday plans');assert.match(String(request.q),/after:|newer:|after/);
  assert.equal((await tools.read_email({message_id:'email-one'})).body,'Meet on Friday at 3.');
  let current:MailActionPreview;let runs=0;
  const service={get:async()=>current,confirm:async()=>{if(current.status!=='completed'){await executeMailAction(api,current.action);runs++;current={...current,status:'completed'};}return current;}};
  async function prepare(action:MailActionInput){current={id:'33333333-3333-4333-8333-333333333333',status:'pending',expires_at:'2030-01-01T00:00:00Z',review_url:'https://private.example/review',action:await prepareMailAction(api,action)};const visible=chatPreview(current,true,true);assert.equal('review_url' in visible,false);return visible;}
  async function execute(){return confirmChatAction({action_id:current.id,preview_hash:previewHash(current),confirmed:true},true,service,true);}
  const saved=await prepare({kind:'save_draft',to:['friend@example.com'],subject:'Friday',body:'That works.'});assert.equal(saved.confirmation_required,false);await execute();
  await prepare({kind:'trash',message_id:'email-one'});await execute();assert.equal(trashed,true);
  await prepare({kind:'restore',message_id:'email-one'});await execute();assert.equal(trashed,false);
  await assert.rejects(prepareMailAction(api,{kind:'permanent_delete',message_id:'email-one'}),/already in Trash/);
  await prepare({kind:'trash',message_id:'email-one'});await execute();
  const deletion=await prepare({kind:'permanent_delete',message_id:'email-one'});assert.equal(deletion.confirmation_required,true);assert.equal(calls.includes('permanent'),false);
  await assert.rejects(confirmChatAction({action_id:current!.id,preview_hash:previewHash(current!),confirmed:true},true,service,false),/not authorized/);
  await execute();await execute();assert.equal(calls.filter(c=>c==='permanent').length,1);assert.equal(runs,5);
  assert.equal(hasMailManagement([fullMailScope]),true);
});
