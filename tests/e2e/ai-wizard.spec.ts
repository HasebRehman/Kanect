import {test,expect,type Page} from '@playwright/test';
import type {SetupStatus} from '../../src/lib/ai-setup/providers';
const grant={id:'11111111-1111-4111-8111-111111111111',name:'ChatGPT',provider:'chatgpt' as const,expiresAt:'2030-01-01T00:00:00Z'};
const ready:SetupStatus={signedIn:true,email:'friend@example.com',gmail:'connected',connections:[],available:true};
async function publicPreview(page:Page){
 // Only substitute the public URL in fixture HTML/serialized props. Production has no test bypass.
 await page.route('**/connect-ai',async route=>{const response=await route.fetch();const body=(await response.text()).replaceAll('http://localhost:3000/api/mcp','https://kanect.example/api/mcp');await route.fulfill({response,body});});
}
async function clipboard(page:Page,fail=false){
 await page.addInitScript(fail=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:async(value:string)=>{if(fail)throw new Error('Clipboard blocked');(window as unknown as {copiedText:string}).copiedText=value;}}});},fail);
}
test('wizard copies setup data, waits for actual access, and guides the first message',async({page,context},testInfo)=>{
 let status:SetupStatus={...ready};let gmailChecks=0;
 await publicPreview(page);await clipboard(page);
 await context.route('https://chatgpt.com/**',route=>route.fulfill({body:'Fixture AI setup'}));
 await page.route('**/api/ai-connections/status',route=>route.fulfill({json:status}));
 await page.route('**/api/mcp',route=>{const body=route.request().postDataJSON();expect(body.params.name).toBe('kanect_read');expect(body.params.arguments.operation).toBe('list_labels');gmailChecks++;return route.fulfill({json:{jsonrpc:'2.0',id:body.id,result:{content:[{type:'text',text:JSON.stringify({labels:[{name:'INBOX'}]})}]}}});});
 await page.goto('/connect-ai');await expect(page.getByText('friend@example.com',{exact:true})).toBeVisible();
 await page.screenshot({path:`test-results/ai-choose-${testInfo.project.name}.png`,fullPage:true});
 await page.getByRole('button',{name:/ChatGPT Bring/}).click();await page.getByRole('button',{name:'Continue with ChatGPT'}).click();
 await expect(page.getByRole('heading',{name:'Add Kanect in ChatGPT'})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Add Kanect in Claude'})).toHaveCount(0);
 await page.getByRole('button',{name:'Copy link',exact:true}).click();
 expect(await page.evaluate(()=>(window as unknown as {copiedText:string}).copiedText)).toBe('https://kanect.example/api/mcp');
 await expect(page.getByText('Client ID', {exact:true})).toHaveCount(0);
 await page.screenshot({path:`test-results/ai-connect-${testInfo.project.name}.png`,fullPage:true});
 const popupPromise=page.waitForEvent('popup');await page.getByRole('link',{name:'Open ChatGPT',exact:true}).click();const popup=await popupPromise;
 await expect(page.getByText('Permission pending',{exact:true})).toBeVisible();
 // A grant for another AI must not complete the selected AI setup.
 status={...ready,connections:[{...grant,name:'Claude',provider:'claude'}]};
 await page.getByRole('button',{name:/allowed access/}).click();
 await expect(page.getByRole('heading',{name:'ChatGPT access is approved.'})).toHaveCount(0);
 status={...ready,connections:[grant]};await popup.close();
 await page.getByRole('button',{name:'Refresh status',exact:true}).click();
 await expect(page.getByRole('heading',{name:'ChatGPT access is approved.'})).toBeVisible();
 await page.getByRole('button',{name:'Try your first message'}).click();
 await page.getByRole('button',{name:'Copy first message'}).click();
 expect(await page.evaluate(()=>(window as unknown as {copiedText:string}).copiedText)).toContain('latest 5 unread emails');
 expect(gmailChecks).toBe(0); // Merely opening the wizard must not access Gmail.
 await page.getByRole('button',{name:'Test connected apps'}).click();
 await expect(page.getByText('Your connected apps are responding.',{exact:false})).toBeVisible();expect(gmailChecks).toBe(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.screenshot({path:`test-results/ai-ready-${testInfo.project.name}.png`,fullPage:true});
 status={...ready,connections:[]};
 await page.evaluate(()=>window.history.pushState(null,"","/connect-ai?revoked=1"));
 await expect(page.getByRole("heading",{name:"Finish your connection first."})).toBeVisible();
});
test('An app must be connected for the current account before opening an AI',async({page})=>{
 await publicPreview(page);
 await page.route('**/api/ai-connections/status',route=>route.fulfill({json:{...ready,gmail:'missing'}}));
 await page.goto('/connect-ai');await page.getByRole('button',{name:/Claude A little/}).click();await page.getByRole('button',{name:'Continue with Claude'}).click();
 await expect(page.getByRole('heading',{name:'Connect an app first.'})).toBeVisible();
 await expect(page.getByRole('link',{name:'Choose an app',exact:true})).toHaveAttribute('href','/dashboard');
 await expect(page.getByText('Open Claude',{exact:true})).toHaveAttribute('aria-disabled','true');
});
test('clipboard failures have a manual copy fallback',async({page})=>{
 await publicPreview(page);await clipboard(page,true);
 await page.route('**/api/ai-connections/status',route=>route.fulfill({json:ready}));
 await page.goto('/connect-ai');await page.getByRole('button',{name:/Gemini Your Gmail/}).click();await page.getByRole('button',{name:'Continue with Gemini'}).click();
 await expect(page.getByRole('button',{name:'Copy link',exact:true})).toBeEnabled();await page.getByRole('button',{name:'Copy link',exact:true}).click();
 await expect(page.getByRole('textbox',{name:'Copy link manually'})).toHaveValue('https://kanect.example/api/mcp');
 await page.getByText('Need a little help?',{exact:true}).click();await expect(page.getByText('Use Dynamic Client Registration', {exact:false})).toBeVisible();
});
test('existing AI skips installation and checks Calendar without Gmail',async({page})=>{
 await page.route('**/api/ai-connections/status',route=>route.fulfill({json:{...ready,gmail:'missing',calendar:'connected',connections:[{...grant,canCalendar:true}]}}));
 await page.route('**/api/mcp',route=>{
   const {params}=route.request().postDataJSON();
   expect(params).toEqual({name:'kanect_read',arguments:{operation:'list_calendars',input:{}}});
   return route.fulfill({json:{result:{content:[{type:'text',text:'{"calendars":[]}'}]}}});
 });
 await page.goto('/connect-ai');
 await expect(page.getByLabel('ChatGPT connection',{exact:true})).toContainText('Connected');
 await expect(page.getByLabel('AI connection',{exact:true})).toHaveCount(0);
 await page.getByText('Already connected',{exact:true}).click();
 await page.getByRole('button',{name:'Continue with ChatGPT'}).click();
 await expect(page.getByText(/show my Google Calendar meetings/)).toBeVisible();
 await expect(page.getByText('Copy your connection link')).toHaveCount(0);
 await page.getByRole('button',{name:'Test connected apps'}).click();
 await expect(page.getByText(/Your connected apps are responding/)).toBeVisible();
});

test('saved AI connections remain visible before selection and while choosing another provider',async({page})=>{
 let status:SetupStatus={...ready,calendar:'connected',connections:[grant]};
 await page.route('**/api/ai-connections/status',route=>route.fulfill({json:status}));
 await page.goto('/connect-ai');
 const chatgpt=page.getByLabel('ChatGPT connection',{exact:true});
 await expect(chatgpt).toContainText('Connected');
 await expect(page.getByText('No AI connected yet',{exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:/Gemini Your Gmail/}).click();
 await expect(chatgpt).toContainText('Connected');
 await expect(page.getByLabel('Gemini connection',{exact:true})).toContainText('Not connected yet');
 status={...status,available:false,connections:[]};
 await page.getByRole('button',{name:'Refresh status',exact:true}).click();
 await expect(page.getByLabel('Gemini connection',{exact:true})).toContainText('Status unavailable');
 await expect(page.getByText('Not connected yet',{exact:true})).toHaveCount(0);
});
