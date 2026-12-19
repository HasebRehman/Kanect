import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { gmail_v1 } from 'googleapis/build/src/apis/gmail/v1.js';
import { editableDraft } from '../src/connectors/google/drafts.ts';
import { prepareMailAction, executeMailAction } from '../src/connectors/google/mail-actions-core.ts';
import { gmailTools } from '../src/connectors/google/gmail.ts';

const original={id:'draft-one',message:{id:'revision-one',payload:{mimeType:'text/plain',headers:[{name:'To',value:'Friend <friend@example.com>'},{name:'Subject',value:'Friday'}],body:{data:Buffer.from('Original draft').toString('base64url')}}}};
test('plain drafts expose stable draft ID and revision; complex drafts cannot be overwritten',()=>{
  const draft=editableDraft(original);assert.equal(draft.editable,true);assert.deepEqual(draft.to_addresses,['friend@example.com']);assert.equal(draft.body,'Original draft');
  assert.equal(editableDraft({...original,message:{...original.message,payload:{...original.message.payload,mimeType:'text/html'}}}).editable,false);
  assert.equal(editableDraft({...original,message:{...original.message,payload:{...original.message.payload,parts:[{filename:'report.pdf'}]}}}).editable,false);
  assert.equal(editableDraft({...original,message:{...original.message,payload:{...original.message.payload,headers:[...original.message.payload.headers,{name:'Bcc',value:'hidden@example.com'}]}}}).editable,false);
});
test('one Gmail client reads, creates, edits, and sends drafts; stale revisions never execute',async()=>{
  let revision='revision-one';const calls:string[]=[];
  const api={users:{getProfile:async()=>({data:{emailAddress:'owner@example.com'}}),drafts:{
    list:async()=>({data:{drafts:[{id:'draft-one'}]}}),
    get:async()=>({data:{...original,message:{...original.message,id:revision}}}),
    create:async(_:unknown,opts:unknown)=>{assert.deepEqual(opts,{retry:false});calls.push('create');return{data:{id:'new-draft'}};},
    update:async(params:{id:string;requestBody:{message:{raw:string}}},opts:unknown)=>{assert.equal(params.id,'draft-one');assert.match(Buffer.from(params.requestBody.message.raw,'base64url').toString(),/To: friend@example.com/);assert.deepEqual(opts,{retry:false});calls.push('update');return{data:{id:'draft-one'}};},
    send:async(_:unknown,opts:unknown)=>{assert.deepEqual(opts,{retry:false});calls.push('send');return{data:{id:'sent'}};},
  }}} as unknown as gmail_v1.Gmail;
  const tools=gmailTools(api);assert.equal((await tools.list_drafts({query:'',max_results:20})).messages[0].draft_id,'draft-one');
  assert.equal((await tools.read_draft({draft_id:'draft-one'})).draft_revision,'revision-one');
  const fields={to:['friend@example.com'],subject:'Friday',body:'Updated body'};
  const fresh=await prepareMailAction(api,{kind:'save_draft',...fields});assert.equal(calls.length,0);await executeMailAction(api,fresh);
  const edit=await prepareMailAction(api,{kind:'update_draft',draft_id:'draft-one',draft_revision:'revision-one',...fields});await executeMailAction(api,edit);
  const send=await prepareMailAction(api,{kind:'send_draft',draft_id:'draft-one',draft_revision:'revision-one'});assert.equal(send.body,'Original draft');await executeMailAction(api,send);
  revision='revision-two';await assert.rejects(executeMailAction(api,edit),/changed after review/);await assert.rejects(prepareMailAction(api,{kind:'send_draft',draft_id:'draft-one',draft_revision:'revision-one'}),/changed/);
  assert.deepEqual(calls,['create','update','send']);
});
