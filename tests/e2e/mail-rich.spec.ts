import {test,expect} from '@playwright/test';
import {mailDocument,emailFrameDocument} from '../../src/connectors/google/mail-document';
test('original email shows a styled CTA, clickable links, images and attachment download',async({page})=>{
 const summary={id:'fixture-rich',from:'Team <team@example.com>',subject:'Your account update',date:'2026-12-20T10:00:00Z',labels:['INBOX'],snippet:'Open your account.'};
 const html='<style>.info{background:#d3e3fd;padding:16px 20px;margin-bottom:24px;border-radius:12px}.cta{display:inline-block;background-color:#426b46;color:white;padding:12px 24px;border-radius:8px;margin-top:16px}</style><div class="info">Hello!</div><a href="https://example.com/account" class="cta">Open account</a><p><a href="https://example.com/help">Help centre</a></p><img src="https://example.com/logo.png" alt="Company logo">';
 const sanitized=mailDocument({id:summary.id,payload:{mimeType:'text/html',body:{data:Buffer.from(html).toString('base64url')}}});
 await page.route('**/api/mcp',r=>{const call=r.request().postDataJSON();const data=call.params.name==='list_labels'?{labels:[]}:call.params.name==='read_email'?{...summary,body:'Hello! Open account.',body_available:true,truncated:false}:{messages:[summary],next_page_token:null};return r.fulfill({json:{jsonrpc:'2.0',id:call.id,result:{content:[{type:'text',text:JSON.stringify(data)}]}}});});
 let releaseRich!:()=>void;const richReady=new Promise<void>(resolve=>{releaseRich=resolve;});
 await page.route('**/api/gmail/message?*',async r=>{await richReady;return r.fulfill({json:{html_document:emailFrameDocument(sanitized.html!,'http://localhost:3000'),attachments:[{part_id:'1',name:'report.pdf',mime_type:'application/pdf',size:1024,url:'/api/gmail/attachment?message_id=fixture-rich&part_id=1'}]}});});
 await page.route('https://example.com/logo.png',r=>r.fulfill({path:'public/brand/gmail-official.png',contentType:'image/png'}));
 await page.goto('/gmail');
 const row=page.getByRole('button',{name:/Team.*Your account update/});
 await expect(row).toBeVisible();
 const list=await page.locator('.mail-list-pane').boundingBox();const panes=await page.locator('.mail-panes').boundingBox();
 expect(list!.width).toBeGreaterThan(panes!.width*0.95);
 await row.click();
 await expect(page.getByRole('dialog',{name:'Email',exact:true})).toBeVisible();
 await expect(page.getByText('Loading original email…',{exact:true})).toBeVisible();
 await expect(page.locator('.mail-email-body')).toHaveCount(0);releaseRich();
 const frame=page.frameLocator('iframe[title="Original email"]');
 await expect(frame.getByRole('link',{name:'Open account'})).toHaveAttribute('href','https://example.com/account');
 await expect(frame.getByRole('link',{name:'Open account'})).toBeVisible();
 await expect(frame.getByRole('link',{name:'Open account'})).toHaveCSS('background-color','rgb(66, 107, 70)');
 await expect(frame.getByRole('link',{name:'Open account'})).toHaveCSS('padding','12px 24px');
 await expect(frame.getByRole('link',{name:'Open account'})).toHaveCSS('margin-top','16px');
 await expect(frame.getByText('Hello!',{exact:true})).toHaveCSS('background-color','rgb(211, 227, 253)');
 await expect(frame.getByText('Hello!',{exact:true})).toHaveCSS('padding','16px 20px');
 await expect(frame.getByRole('link',{name:'Help centre'})).toHaveAttribute('target','_blank');
 await expect(frame.getByAltText('Company logo')).toBeVisible();
 await expect(page.locator('iframe')).toHaveAttribute('sandbox','allow-popups allow-popups-to-escape-sandbox');
 await expect(page.getByRole('link',{name:/report.pdf/})).toHaveAttribute('href',/\/api\/gmail\/attachment/);
 await page.context().route('https://example.com/account',route=>route.fulfill({body:'Original button destination'}));
 const popupPromise=page.waitForEvent('popup');
 await frame.getByRole('link',{name:'Open account'}).click();
 const popup=await popupPromise;await expect(popup).toHaveURL('https://example.com/account');await popup.close();
 await page.screenshot({path:`test-results/rich-email-${test.info().project.name}.png`,fullPage:true});
 await page.bringToFront();await page.getByRole('button',{name:'Close email',exact:true}).focus();
 await page.keyboard.press('Escape');
 await expect(page.getByRole('dialog',{name:'Email',exact:true})).toHaveCount(0);
 await expect(row).toBeFocused();
 await row.click();await expect(page.getByRole('dialog',{name:'Email',exact:true})).toBeVisible();
 await page.mouse.click(2,2);
 await expect(page.getByRole('dialog',{name:'Email',exact:true})).toHaveCount(0);
});
test('email and attachment endpoints require a signed-in session',async({request})=>{
 for(const url of ['/api/gmail/message?message_id=fixture','/api/gmail/attachment?message_id=fixture&part_id=1']){
  const response=await request.get(url);expect(response.status()).toBe(401);expect(response.headers()['cache-control']).toContain('no-store');
 }
});
