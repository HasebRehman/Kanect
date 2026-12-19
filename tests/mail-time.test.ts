import { test } from 'node:test';
import assert from 'node:assert/strict';
import { todaySearch } from '../src/connectors/google/mail-time.ts';
import { searchInput } from '../src/connectors/google/gmail.ts';
test('today searches use local calendar boundaries, including daylight saving',()=>{
 const query=todaySearch('Asia/Karachi',new Date('2026-12-19T20:30:00Z'));
 assert.equal(query,`after:${Date.parse('2026-12-19T19:00:00Z')/1000} before:${Date.parse('2026-12-20T19:00:00Z')/1000}`);
 const dst=todaySearch('America/New_York',new Date('2026-03-08T16:00:00Z')).match(/after:(\d+) before:(\d+)/)!;
 assert.equal(Number(dst[2])-Number(dst[1]),23*3600);
 assert.equal(searchInput.safeParse({query:'in:inbox',period:'today'}).success,false);
 assert.equal(searchInput.safeParse({query:'in:inbox',period:'today',timezone:'invalid/timezone'}).success,false);
 assert.equal(searchInput.safeParse({query:'in:spam',period:'today',timezone:'Asia/Karachi'}).success,true);
});
