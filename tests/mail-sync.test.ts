import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {gmail_v1} from 'googleapis/build/src/apis/gmail/v1.js';
import {gmailTools} from '../src/connectors/google/gmail.ts';
import {folderQuery} from '../src/connectors/google/mail-view.ts';
test('everything and global searches do not silently exclude folders',()=>{
  assert.equal(folderQuery('everything',''),'in:anywhere');
  assert.equal(folderQuery('spam',''),'in:spam');
  assert.equal(folderQuery('inbox','from:friend@example.com'),'in:anywhere (from:friend@example.com)');
  assert.equal(folderQuery('promotions',''),'category:promotions');
});
test('each search reads fresh provider results and reports page completeness',async()=>{
  let arrival=0;const queries:unknown[]=[];
  const api={users:{messages:{list:async(params:unknown)=>{queries.push(params);arrival++;return{data:{messages:[{id:`mail-${arrival}`}],nextPageToken:arrival===1?'older':undefined}};},get:async({id}:{id:string})=>({data:{id,payload:{headers:[]}}})}}} as unknown as gmail_v1.Gmail;
  const tools=gmailTools(api);
  const first=await tools.search_emails({query:'in:anywhere',max_results:50});
  const fresh=await tools.search_emails({query:'in:anywhere',max_results:50});
  assert.equal(first.messages[0].id,'mail-1');assert.equal(fresh.messages[0].id,'mail-2');
  assert.equal(first.complete,false);assert.equal(fresh.complete,true);assert.ok(Date.parse(fresh.fetched_at));
  assert.equal((queries[0] as {includeSpamTrash:boolean}).includeSpamTrash,true);
});
