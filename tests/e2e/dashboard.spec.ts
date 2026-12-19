import {test,expect,type Page} from '@playwright/test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFileSync} from 'node:fs';
import {DashboardView,type DashboardProps} from '../../src/app/dashboard/dashboard-view';
const css=readFileSync('src/app/dashboard/dashboard.css','utf8');
const props:DashboardProps={email:'alex@example.com',firstName:'Alex',initials:'AL',gmailStatus:'connected',aiConnections:1,profileReady:true,activityAvailable:true,activity:[{id:'1',tool:'search_emails',createdAt:'2026-12-19T08:00:00Z'},{id:'2',tool:'read_email',createdAt:'2026-12-19T07:00:00Z'},{id:'3',tool:'list_labels',createdAt:'2026-12-18T07:00:00Z'}],signOutControl:createElement('button',{'aria-label':'Sign out',className:'dash-signout'},'?'),disconnectControl:createElement('button',{className:'dash-disconnect'},'Disconnect Gmail')};
async function preview(page:Page,overrides:Partial<DashboardProps>={}){
 const html=renderToStaticMarkup(createElement(DashboardView,{...props,...overrides}));
 await page.route('**/dashboard',route=>route.fulfill({contentType:'text/html',body:`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}button{font:inherit}svg{display:block} ${css}</style></head><body>${html}</body></html>`}));
 await page.goto('/dashboard');
}
test('connected workspace keeps Gmail and AI actions clear without exposing email content',async({page},testInfo)=>{
 await preview(page);
 await expect(page.getByRole('heading',{name:'Hello, Alex.'})).toBeVisible();
 await expect(page.getByRole('link',{name:'Open inbox',exact:true})).toHaveAttribute('href','/gmail');
 await expect(page.getByRole('link',{name:'Manage your AI',exact:true})).toHaveAttribute('href','/connect-ai');
 await expect(page.getByRole('button',{name:'Disconnect Gmail'})).toBeHidden();
 await page.getByText('Connection settings',{exact:true}).click();
 await expect(page.getByRole('button',{name:'Disconnect Gmail'})).toBeVisible();
 await expect(page.getByRole('link',{name:'Reconnect Gmail',exact:true})).toHaveAttribute('href','/api/connect/google');
 await page.getByText('Connection settings',{exact:true}).click();
 await expect(page.getByRole('button',{name:'Sign out'})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.evaluate(()=>window.scrollTo(0,0));
 await page.screenshot({path:`test-results/dashboard-${testInfo.project.name}.png`,fullPage:true});
});
test('new and unavailable connections show honest status and relevant actions',async({page})=>{
 await preview(page,{gmailStatus:'missing',aiConnections:0,activity:[]});
 await expect(page.getByRole('link',{name:'Connect Gmail',exact:true})).toHaveAttribute('href','/api/connect/google');
 await expect(page.getByText('Not connected',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Disconnect Gmail'})).toHaveCount(0);
 await expect(page.getByText(/A fresh start/)).toBeVisible();
 await page.unroute('**/dashboard');
 await preview(page,{gmailStatus:'unavailable',aiConnections:null,activity:[],activityAvailable:false});
 await expect(page.getByRole('alert')).toContainText('check Gmail right now');
 await expect(page.getByRole('link',{name:'Connect Gmail',exact:true})).toHaveCount(0);
});
