import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { gmail_v1 } from 'googleapis/build/src/apis/gmail/v1.js';
import { gmailTools, formatMessage } from '../src/connectors/google/gmail.ts';
import { handleMcpRequest } from '../src/lib/mcp/server.ts';

function request(method: string, args?: unknown) {
  return new Request('http://localhost/api/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, ...(args ? { params: args } : {}) }) });
}
test('MCP initialize, discovery, pagination, validation and audit before Gmail calls', async () => {
  const calls: unknown[] = [];
  const audit: string[] = [];
  const api = { users: { messages: {
    list: async (args: unknown) => { calls.push(args); return { data: { messages: [{ id: 'abc123' }], nextPageToken: 'next' } }; },
    get: async () => ({ data: { id: 'abc123', payload: { headers: [{ name: 'Subject', value: 'Fixture email' }] } } }),
  }, labels: { list: async () => ({ data: { labels: [{ id: 'INBOX', name: 'INBOX', type: 'system' }] } }) } } } as unknown as gmail_v1.Gmail;
  const deps = { tools: async () => gmailTools(api), audit: async (name: string) => { audit.push(name); } };
  const init = await handleMcpRequest(request('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' } }), deps);
  assert.equal(init.status, 200);
  assert.equal((await init.json()).result.serverInfo.name, 'kanect');
  const discovery = await (await handleMcpRequest(request('tools/list'), deps)).json();
  assert.deepEqual(discovery.result.tools.map((t: {name: string}) => t.name), ['search_emails','read_email','list_labels','list_drafts','read_draft']);
  assert.ok(discovery.result.tools.every((t: {annotations: {readOnlyHint: boolean}}) => t.annotations.readOnlyHint));
  const bad = await (await handleMcpRequest(request('tools/call', { name: 'search_emails', arguments: { query: 'is:unread', max_results: 100 } }), deps)).json();
  assert.ok(bad.error || bad.result?.isError);
  assert.equal(calls.length, 0);
  assert.equal(audit.length, 0);
  const result = await (await handleMcpRequest(request('tools/call', { name: 'search_emails', arguments: { query: 'is:unread', max_results: 5, page_token: 'prev' } }), deps)).json();
  assert.equal(JSON.parse(result.result.content[0].text).next_page_token, 'next');
  assert.deepEqual(calls[0], { userId: 'me', q: 'is:unread', maxResults: 5, pageToken: 'prev' });
  assert.deepEqual(audit, ['search_emails']);
  const labels = await (await handleMcpRequest(request('tools/call', { name: 'list_labels', arguments: {} }), deps)).json();
  assert.equal(JSON.parse(labels.result.content[0].text).labels[0].name, 'INBOX');
  const read = await (await handleMcpRequest(request('tools/call', { name: 'read_email', arguments: { message_id: 'abc123' } }), deps)).json();
  assert.equal(JSON.parse(read.result.content[0].text).subject, 'Fixture email');
  const injected = await (await handleMcpRequest(request('tools/call', { name: 'read_email', arguments: { message_id: 'abc123', user_id: 'other-user' } }), deps)).json();
  assert.ok(injected.error || injected.result?.isError);
});
test('raw provider errors never appear in tool responses', async () => {
  const response = await handleMcpRequest(request('tools/call', { name: 'list_labels', arguments: {} }), { audit: async () => {}, tools: async () => { throw new Error('secret-provider-credential'); } });
  const body = await response.text();
  assert.ok(body.includes('isError'));
  assert.ok(!body.includes('secret-provider-credential'));
});

test('mail summaries decode HTML entities while preserving literal text',()=>{
 const message=formatMessage({snippet:"You&#39;re invited &amp; welcome <team>"});
 assert.equal(message.snippet,"You're invited & welcome <team>");
});
test('multipart mail returns plain text, omits HTML and caps body size', () => {
  const message = formatMessage({ payload: { mimeType: 'multipart/alternative', parts: [
    { mimeType: 'text/html', body: { data: Buffer.from('<script>bad</script>').toString('base64url') } },
    { mimeType: 'text/plain', body: { data: Buffer.from('x'.repeat(60000)).toString('base64url') } },
  ] } });
  assert.equal(message.body.length, 50000);
  assert.equal(message.truncated, true);
  assert.ok(!message.body.includes('<script>'));
});

test('HTML-only emails become readable text without executable or image content', () => {
  const message = formatMessage({ payload: { mimeType:'text/html', body: { data:Buffer.from('<p>Hello &amp; welcome.</p><script>secretScript()</script><style>.bad{}</style><img src="https://tracker.example/pixel"><p>Your update is ready.</p>').toString('base64url') } } });
  assert.ok(message.body.includes('Hello & welcome.'));
  assert.ok(message.body.includes('Your update is ready.'));
  assert.ok(!message.body.includes('secretScript'));
  assert.ok(!message.body.includes('tracker.example'));
  assert.equal(message.body_available,true);
});

test('mail bodies remove template comments and excess blank lines while preserving paragraphs and scripts', () => {
  const body = 'Hello\r\n\r\n\r\n<!--[if !mso]><!-->\r\n<!--[if false]><!-->\r\n\r\nYour update is ready.\r\n\r\n\r\nThanks\r\nTeam';
  const plain = formatMessage({payload:{mimeType:'text/plain',body:{data:Buffer.from(body).toString('base64url')}}});
  assert.equal(plain.body, 'Hello\n\nYour update is ready.\n\nThanks\nTeam');
  const html = formatMessage({payload:{mimeType:'text/html',body:{data:Buffer.from('<p>Hello</p><!--[if mso]><p>Hidden fallback</p><![endif]--><p>Your update is ready.</p>').toString('base64url')}}});
  assert.ok(!html.body.includes('Hidden fallback'));
  assert.ok(!html.body.includes('<!--'));
  assert.ok(html.body.includes('Your update is ready.'));
});

test('explicit spam searches include spam and trash in Gmail API results', async()=>{
  let params: Record<string,unknown>={};
  const api={users:{messages:{list:async(input:Record<string,unknown>)=>{params=input;return{data:{messages:[]}};}}}} as unknown as gmail_v1.Gmail;
  await gmailTools(api).search_emails({query:'in:spam',max_results:5});
  assert.equal(params.includeSpamTrash,true);
  await gmailTools(api).search_emails({query:'is:unread',max_results:5});
  assert.equal(params.includeSpamTrash,undefined);
});
