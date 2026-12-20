import {test,expect} from '@playwright/test';
const event={id:'one',title:'Design review',status:'confirmed',start:'2026-12-20T10:00:00+05:00',end:'2026-12-20T11:00:00+05:00',all_day:false,timezone:'Asia/Karachi',location:'Studio',description:'Review the new designs.',organizer:{name:'Alex',email:'alex@example.com',self:true},attendees:[{name:'Sam',email:'sam@example.com',status:'accepted'}],recurring:true,meet_url:'https://meet.google.com/example',google_url:'https://calendar.google.com/calendar/event?eid=fixture'};
test('calendar filters, pagination and event detail modal work on desktop and mobile',async({page})=>{
 const requests:URL[]=[];
 await page.route('**/api/calendar?*',r=>{const u=new URL(r.request().url());requests.push(u);const data=u.searchParams.get('action')==='calendars'?{calendars:[{id:'mine',name:'Personal',timezone:'Asia/Karachi',primary:true,color:'#426b46'},{id:'work',name:'Work',timezone:'UTC',primary:false,color:'#426b46'}]}:u.searchParams.get('action')==='event'?{event}:u.searchParams.get('period')==='today'?{events:[],next_page_token:null}:u.searchParams.has('page_token')?{events:[{...event,id:'two',title:'Planning',all_day:true,start:'2026-12-21',end:'2026-12-22'}],next_page_token:null}:{events:[event],next_page_token:'next'};return r.fulfill({json:data});});
 await page.goto('/calendar');const row=page.getByRole('button',{name:/Design review/});await expect(row).toBeVisible();
 await row.click();const modal=page.getByRole('dialog',{name:'Design review'});await expect(modal).toBeVisible();await expect(modal.getByText('Review the new designs.')).toBeVisible();await expect(modal.getByRole('link',{name:'Join meeting'})).toHaveAttribute('href',event.meet_url);await expect(modal.getByRole('listitem').filter({hasText:'sam@example.com'})).toBeVisible();await page.keyboard.press('Escape');await expect(modal).toHaveCount(0);await expect(row).toBeFocused();
 await page.getByRole('button',{name:'Load more'}).click();await expect(page.getByRole('button',{name:/Planning/})).toBeVisible();await expect(page.getByText('2 events loaded')).toBeVisible();
 await page.getByRole('button',{name:'Today',exact:true}).click();await expect(page.getByText('No events in this calendar for the selected dates.')).toBeVisible();
 await page.getByRole('button',{name:'Choose date',exact:true}).click();await page.getByRole('button',{name:'2026-12-20',exact:true}).click();await expect(row).toBeVisible();expect(requests.some(u=>u.searchParams.get('date')==='2026-12-20'&&u.searchParams.get('timezone')==='Asia/Karachi')).toBe(true);
 await page.getByRole('button',{name:'Calendar',exact:true}).click();await page.getByRole('option',{name:'Work',exact:true}).click();await expect(row).toBeVisible();expect(requests.some(u=>u.searchParams.get('calendar_id')==='work'&&u.searchParams.get('timezone')==='UTC')).toBe(true);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:`test-results/calendar-${test.info().project.name}.png`,fullPage:true});
});
test('Calendar API protects unauthenticated event access',async({request})=>{const response=await request.get('/api/calendar?action=events');expect(response.status()).toBe(401);expect(response.headers()['cache-control']).toContain('no-store');});
test('new meeting uses calendar timezone and requires preview confirmation',async({page})=>{
 let writes=0;
 await page.route('**/api/calendar?*',r=>r.fulfill({json:new URL(r.request().url()).searchParams.get('action')==='calendars'?{calendars:[{id:'primary',name:'Personal',timezone:'Asia/Karachi',primary:true}]}:{events:[],next_page_token:null}}));
 await page.route('**/api/calendar',r=>{
  const body=r.request().postDataJSON();writes++;
  if(body.operation==='prepare'){
   expect(body.input.fields.start.dateTime).toBe('2026-12-23T05:00:00Z');
   expect(body.input.fields.start.timeZone).toBe('Asia/Karachi');
   expect(body.input.create_meet).toBe(true);
   return r.fulfill({json:{action_id:'prepared',action:'create',changes:body.input.fields}});
  }
  expect(body.input).toEqual({action_id:'prepared',confirmed:true});
  return r.fulfill({json:{status:'completed'}});
 });
 await page.goto('/calendar');
 await page.getByRole('button',{name:'New event or meeting'}).click();
 await page.getByLabel('Title',{exact:true}).fill('Team meeting');
 await page.getByRole('button',{name:'Start date',exact:true}).click();
 await page.getByRole('button',{name:'2026-12-23',exact:true}).click();
 await page.getByRole('button',{name:'Start time',exact:true}).click();
 await page.getByRole('option',{name:'10:00 AM',exact:true}).click();
 await page.getByRole('button',{name:'End date',exact:true}).click();
 await page.getByRole('button',{name:'2026-12-23',exact:true}).click();
 await page.getByRole('button',{name:'End time',exact:true}).click();
 await page.getByRole('option',{name:'11:00 AM',exact:true}).click();
 await page.getByLabel('Add a Google Meet link').check();
 await page.getByRole('button',{name:'Review event',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Review your event'})).toBeVisible();
 expect(writes).toBe(1);
 await expect(page.getByText('Team meeting',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Confirm create',exact:true}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);
 expect(writes).toBe(2);
});
