import { test, expect, type Page } from '@playwright/test';
import type { MailActionPreview, PreparedMailAction } from '../../src/connectors/google/mail-actions-core';
const id='33333333-3333-4333-8333-333333333333';
const message={id:'fixture-mail',from:'Ayesha <ayesha@example.com>',to:'owner@example.com',subject:'Coffee this week?',body:'Shall we meet on Friday?',date:'2026-12-19T09:00:00Z',labels:['INBOX','UNREAD'],snippet:'Shall we meet on Friday?',body_available:true,truncated:false};
async function fixtures(page:Page,{manage=true,uncertain=false,trashed=false,permanent=false}={}){
  let current:MailActionPreview|null=null;let confirms=0;
  await page.route('**/api/mcp',route=>{
    const mail=trashed?{...message,labels:['TRASH']}:message;
    const draft={...message,draft_id:'draft-fixture',draft_revision:'revision-fixture',to_addresses:['friend@example.com'],editable:true,labels:['DRAFT']};
    const call=route.request().postDataJSON();const data=call.params.name==='list_labels'?{labels:[]}:call.params.name==='read_draft'?draft:call.params.name==='list_drafts'?{messages:[draft],next_page_token:null}:call.params.name==='read_email'?mail:{messages:[mail],next_page_token:null};
    return route.fulfill({json:{jsonrpc:'2.0',id:call.id,result:{content:[{type:'text',text:JSON.stringify(data)}]}}});
  });
  await page.route('**/api/gmail/actions**',route=>{
    const request=route.request();
    if(request.method()==='GET')return route.fulfill({json:{email:'owner@example.com',can_manage:manage,can_permanent_delete:permanent,...(new URL(request.url()).searchParams.has('id')?{pending:current}:{})}});
    const input=request.postDataJSON();
    if(input.operation==='prepare'){
      const action=input.input.action;
      const prepared:PreparedMailAction={mailbox:'owner@example.com',subject:message.subject,...action,...(action.kind==='reply'?{to:['ayesha@example.com'],subject:'Re: Coffee this week?',from:message.from,thread_id:'thread-fixture'}:{}),...(action.kind==='trash'||action.kind==='restore'?{from:message.from}:{})};
      current={id,status:'pending',expires_at:'2030-01-01T00:00:00Z',action:prepared,review_url:`http://localhost:3000/gmail/actions/${id}`};
      return route.fulfill({json:current});
    }
    expect(input.action_id).toBe(id);
    if(input.operation==='confirm'){
      expect(input.confirmed).toBe(true);confirms++;
      current={...current!,status:uncertain?'unknown':'completed'};
      return route.fulfill(uncertain?{status:400,json:{error:'The outcome could not be confirmed. Check Gmail Sent or Trash before trying a new action.'}}:{json:current});
    }
    current={...current!,status:'rejected'};return route.fulfill({json:current});
  });
  return {confirms:()=>confirms};
}
test('compose reviews exact recipients and content, then sends once after explicit approval',async({page},info)=>{
  const fixture=await fixtures(page);await page.goto('/gmail');
  if(info.project.name==='mobile')await page.getByRole('button',{name:'Open navigation'}).click();
  await page.getByRole('button',{name:'Compose email'}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('textbox',{name:'To',exact:false}).fill('friend@example.com');
  await page.getByRole('textbox',{name:'Subject',exact:true}).fill('Friday plans');
  await page.getByRole('textbox',{name:'Message',exact:true}).fill('Hello! Friday at 3 works for me.');
  await page.getByRole('button',{name:'Review email',exact:true}).click();
  await expect(page.getByRole('heading',{name:'A moment to review.'})).toBeVisible();
  await expect(page.getByText('friend@example.com',{exact:true})).toBeVisible();
  await expect(page.locator('.mail-action-body')).toHaveText('Hello! Friday at 3 works for me.');
  const confirm=page.getByRole('button',{name:'Confirm and send'});
  await expect(confirm).toBeDisabled();expect(fixture.confirms()).toBe(0);
  await page.getByRole('checkbox').check();
  await page.screenshot({path:`test-results/send-review-${info.project.name}.png`,fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await confirm.click();await expect(page.getByRole('dialog').getByRole('status')).toContainText('Email sent successfully.');
  await expect(page).toHaveURL(/\/gmail$/);
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button',{name:'Done',exact:true}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();expect(fixture.confirms()).toBe(1);
});
test('reply uses a selected message; uncertain sends have no retry button',async({page})=>{
  const fixture=await fixtures(page,{uncertain:true});await page.goto('/gmail');
  await page.getByRole('button',{name:/Ayesha/}).click();await page.getByRole('button',{name:'Reply',exact:true}).click();
  await page.getByRole('textbox',{name:'Message',exact:true}).fill('Yes, Friday works.');await page.getByRole('button',{name:'Review email',exact:true}).click();
  await expect(page.getByText('ayesha@example.com',{exact:true})).toBeVisible();
  await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Confirm and send'}).click();
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('outcome is uncertain');
  await expect(page.getByRole('button',{name:'Confirm and send'})).toHaveCount(0);expect(fixture.confirms()).toBe(1);
});
test('Trash is previewed and can be cancelled without changing Gmail',async({page})=>{
  const fixture=await fixtures(page);await page.goto('/gmail');await page.getByRole('button',{name:/Ayesha/}).click();
  await page.getByRole('button',{name:'Move to Trash',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Move email to Trash'})).toBeVisible();
  await expect(page.getByRole('dialog').getByText('Coffee this week?',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Confirm move to Trash'})).toBeDisabled();
  await page.getByRole('button',{name:'Cancel request'}).click();await expect(page.getByRole('dialog').getByRole('status')).toContainText('Cancelled.');expect(fixture.confirms()).toBe(0);
});
test('a trashed message can be restored only after review',async({page})=>{
  const fixture=await fixtures(page,{trashed:true});await page.goto('/gmail');await page.getByRole('button',{name:/Ayesha/}).click();
  await page.getByRole('button',{name:'Restore from Trash',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Restore email from Trash'})).toBeVisible();
  await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Confirm restore',exact:true}).click();
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('Email restored from Trash.');expect(fixture.confirms()).toBe(1);
});
test('read-only users get permission upgrade; browser confirmation endpoint rejects AI and foreign origins',async({page,request},info)=>{
  await fixtures(page,{manage:false});await page.goto('/gmail');
  if(info.project.name==='mobile')await page.getByRole('button',{name:'Open navigation'}).click();
  await expect(page.getByRole('button',{name:'Compose email'})).toBeDisabled();
  await expect(page.getByRole('link',{name:'Reconnect for all features',exact:true})).toHaveAttribute('href','/api/connect/google?access=manage&return_to=%2Fgmail');
  const post={operation:'confirm',action_id:id,confirmed:true};
  const foreign=await request.post('/api/gmail/actions',{headers:{Origin:'https://foreign.example'},data:post});expect(foreign.status()).toBe(403);
  const ai=await request.post('/api/gmail/actions',{headers:{Origin:'http://localhost:3000',Authorization:'Bearer kaccess_fixture'},data:post});expect(ai.status()).toBe(403);
  const anonymous=await request.post('/api/gmail/actions',{headers:{Origin:'http://localhost:3000'},data:post});expect(anonymous.status()).toBe(401);
});
test('the same connection saves a draft without sending and edits a saved draft',async({page},info)=>{
  const fixture=await fixtures(page);await page.goto('/gmail');
  if(info.project.name==='mobile')await page.getByRole('button',{name:'Open navigation'}).click();
  await page.getByRole('button',{name:'Compose email'}).click();
  await page.getByRole('textbox',{name:'To',exact:false}).fill('friend@example.com');
  await page.getByRole('textbox',{name:'Subject',exact:true}).fill('Draft plans');
  await page.getByRole('textbox',{name:'Message',exact:true}).fill('An unfinished thought.');
  await page.getByRole('button',{name:'Review draft',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Save a new draft'})).toBeVisible();
  await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Confirm and save draft'}).click();
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('No email was sent.');
  await expect(page).toHaveURL(/\/gmail$/);
  await page.getByRole('button',{name:'Done',exact:true}).click();
  if(info.project.name==='mobile')await page.getByRole('button',{name:'Open navigation'}).click();
  await page.getByRole('navigation',{name:'Gmail folders'}).getByRole('button',{name:'Drafts',exact:true}).click();
  await page.getByRole('button',{name:/Ayesha/}).click();
  await page.getByRole('button',{name:'Edit draft',exact:true}).click();
  await expect(page.getByRole('textbox',{name:'To',exact:false})).toHaveValue('friend@example.com');
  await page.getByRole('textbox',{name:'Message',exact:true}).fill('Here is the edited draft.');
  await page.getByRole('button',{name:'Review changes'}).click();
  await expect(page.getByRole('heading',{name:'Update saved draft'})).toBeVisible();
  await expect(page.locator('.mail-action-body')).toHaveText('Here is the edited draft.');
  await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Confirm and save draft'}).click();
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('Draft saved successfully.');expect(fixture.confirms()).toBe(2);
});
test('permanent delete permission is distinguished from core mail access',async({page})=>{
  await fixtures(page,{manage:true,permanent:false});await page.goto('/gmail');
  await expect(page.getByText('Read, send, drafts and Trash work. Permanent deletion has not been approved by Google.')).toBeVisible();
  await expect(page.getByRole('link',{name:'Approve permanent deletion',exact:true})).toHaveAttribute('href','/api/connect/google?return_to=%2Fgmail');
  await page.unroute('**/api/gmail/actions**');await fixtures(page,{manage:true,permanent:true});await page.reload();
  await expect(page.getByText('Google permission: permanent Trash deletion enabled. Your AI also needs gmail:delete access.')).toBeVisible();
  await expect(page.getByRole('link',{name:'Approve permanent deletion',exact:true})).toHaveCount(0);
});
