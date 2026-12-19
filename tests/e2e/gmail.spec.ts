import { test, expect } from '@playwright/test';
const messages = [
  { id: 'email-one', from: 'Ayesha Khan <ayesha@example.com>', subject: 'A fresh start for the week', date: 'Sat, 19 Dec 2026 09:30:00 +0500', labels: ['INBOX','UNREAD'], snippet: 'Morning! Here are a few thoughts for the week ahead. Let’s make room for the things that matter.' },
  { id: 'email-two', from: 'Notion <team@example.com>', subject: 'Your ideas, a little more organized', date: 'Sat, 19 Dec 2026 08:00:00 +0500', labels: ['INBOX'], snippet: 'A small collection of templates to help you find your flow. Take a look at what’s new.' },
  { id: 'email-three', from: 'Studio North <hello@example.com>', subject: 'The little details make a difference', date: 'Fri, 18 Dec 2026 14:00:00 +0500', labels: ['INBOX','UNREAD','STARRED'], snippet: 'A few things we’ve been working on, and a little inspiration for your next project.' },
  { id: 'email-four', from: 'Hassan Ali <hassan@example.com>', subject: 'Coffee sometime this week?', date: 'Fri, 18 Dec 2026 12:00:00 +0500', labels: ['INBOX'], snippet: 'Hey! It’s been a while. Would love to catch up when you have a little breathing room.' },
];
async function mockMail(page: import('@playwright/test').Page) {
  await page.route('**/api/mcp', async route => {
    const call = route.request().postDataJSON();
    const { name, arguments: args } = call.params;
    let data;
    if (name === 'list_labels') data = { labels: [{ id: 'Label_1', name: 'Personal', type: 'user' },{ id: 'Label_2', name: 'Projects', type: 'user' }] };
    else if (name === 'read_email') {
      const summary = messages.find(m => m.id === args.message_id)!;
      data = { ...summary, to: 'you@example.com', body: 'Hello,\n\nHere’s to a new week with a little more clarity and a little less noise.\n\nTake your time, make a cup of tea, and start with one thing that matters to you.\n\nWarmly,\nAyesha', body_available: true, truncated: false };
    } else data = { messages: args.query.includes('nothingmatches') ? [] : args.page_token ? [{...messages[3], id:'older-email', subject:'An older conversation'}] : messages, next_page_token: args.page_token ? null : 'page-two', result_size_estimate: 5 };
    await route.fulfill({ json: { jsonrpc:'2.0', id:call.id, result:{content:[{type:'text',text:JSON.stringify(data)}]} } });
  });
}
test('inbox, reader, search, pagination and labels work without raw JSON', async ({ page }, testInfo) => {
  await mockMail(page);
  await page.goto('/gmail');
  await expect(page.getByRole('button', { name: /Ayesha Khan/ })).toBeVisible();
  await expect(page.getByText('4 on this page')).toBeVisible();
  if (testInfo.project.name === 'desktop') {
    await page.screenshot({ path: 'test-results/gmail-desktop.png', fullPage: true });
  }
  await page.getByRole('button', { name: /Ayesha Khan/ }).click();
  await expect(page.getByText('Here’s to a new week', { exact:false })).toBeVisible();
  await expect(page.getByRole('heading', { name:'A fresh start for the week' })).toBeFocused();
  await expect(page.getByText('Text view · remote images blocked')).toBeVisible();
  await page.screenshot({ path:`test-results/gmail-reader-${testInfo.project.name}.png`, fullPage:true });
  await page.getByRole('button', { name:'Back to mail' }).click();
  await page.getByRole('button', { name:'Next page' }).click();
  await expect(page.getByText('An older conversation')).toBeVisible();
  await page.getByRole('button', { name:'Previous page' }).click();
  await expect(page.getByText('A fresh start for the week')).toBeVisible();
  await page.getByRole('textbox', { name:'Search emails' }).fill('nothingmatches');
  await page.getByRole('button', { name:'Search', exact:true }).click();
  await expect(page.getByRole('heading', { name:'No matching emails' })).toBeVisible();
  await page.getByRole('button', { name:'Clear search', exact:true }).last().click();
  await expect(page.getByText('A fresh start for the week')).toBeVisible();
  await page.getByRole('button', { name:'Refresh emails' }).click();
  await expect(page.getByText('A fresh start for the week')).toBeVisible();
  if (testInfo.project.name === 'mobile') await page.getByRole('button', { name:'Open navigation' }).click();
  await page.getByRole('navigation', { name:'Gmail folders' }).getByRole('button', {name:'Unread',exact:true}).click();
  await expect(page.getByRole('heading', {name:'Unread',exact:true})).toBeVisible();
  const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(noOverflow).toBe(true);
});
test('expired sessions show sign-in action without exposing provider data', async ({ page }) => {
  await page.route('**/api/mcp', route => route.fulfill({status:401,json:{error:'not authenticated'}}));
  await page.goto('/gmail');
  await expect(page.getByRole('link', {name:'Sign in with Google'})).toBeVisible();
  await expect(page.getByText('Your session has ended.',{exact:false})).toBeVisible();
});

test('custom label navigation builds a label search', async ({ page }, testInfo) => {
  await mockMail(page);
  await page.goto('/gmail');
  await expect(page.getByText('A fresh start for the week')).toBeVisible();
  if (testInfo.project.name === 'mobile') await page.getByRole('button', {name:'Open navigation'}).click();
  const request = page.waitForRequest(r => r.url().endsWith('/api/mcp') && r.postDataJSON()?.params?.arguments?.query?.includes('label:"Projects"'));
  await page.getByRole('button', {name:'Projects',exact:true}).click();
  await request;
  await expect(page.getByRole('textbox',{name:'Search emails'})).toHaveValue('label:"Projects"');
});

test('Everything refreshes new arrivals, keeps the reader open, and preserves older pages',async({page})=>{
  await page.clock.install();
  let newest='First arrival';const queries:string[]=[];
  await page.route('**/api/mcp',route=>{
    const call=route.request().postDataJSON();const args=call.params.arguments;
    let data;
    if(call.params.name==='list_labels')data={labels:[]};
    else if(call.params.name==='read_email')data={...messages[0],body:'Keep this reader open.',to:'you@example.com'};
    else {queries.push(args.query);data={messages:args.page_token?[{...messages[1],id:'older',subject:'Older page message'}]:[{...messages[0],id:newest==="First arrival"?"email-one":newest==="Second arrival"?"email-new-two":"email-new-three",subject:newest}],next_page_token:args.page_token?null:'older-page'};}
    return route.fulfill({json:{jsonrpc:'2.0',id:call.id,result:{content:[{type:'text',text:JSON.stringify(data)}]}}});
  });
  await page.goto('/gmail');await expect(page.getByText('First arrival',{exact:true})).toBeVisible();expect(queries[0]).toBe('in:anywhere');
  await page.getByRole('button',{name:/Ayesha/}).click();await expect(page.getByText('Keep this reader open.',{exact:true})).toBeVisible();
  newest='Second arrival';await page.clock.fastForward(30000);
  await expect(page.getByText('Keep this reader open.',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Back to mail'}).click();await expect(page.getByText('Second arrival',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Next page'}).click();await expect(page.getByText('Older page message',{exact:true})).toBeVisible();
  newest='Third arrival';await page.clock.fastForward(30000);
  await expect(page.getByRole('button',{name:'New mail available - show latest'})).toBeVisible();
  await expect(page.getByText('Older page message',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'New mail available - show latest'}).click();
  await expect(page.getByText('Third arrival',{exact:true})).toBeVisible();
});
