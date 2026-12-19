import { test } from 'node:test';
import assert from 'node:assert/strict';
import { googleConsentRedirect } from '../src/connectors/google/redirect.ts';

test('Google redirect sends state cookie to browser with callback path', () => {
  const response = googleConsentRedirect('https://accounts.google.com/o/oauth2/v2/auth?state=test', 'encrypted-attempt', false);
  assert.equal(response.status, 307);
  assert.equal(new URL(response.headers.get('location')!).hostname, 'accounts.google.com');
  const cookie = response.headers.get('set-cookie')!;
  assert.match(cookie, /kanect-google=encrypted-attempt/);
  assert.match(cookie, /Path=\/api\/connect\/google/);
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=lax/i);
  assert.match(cookie, /Max-Age=600/i);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.match(googleConsentRedirect('https://accounts.google.com/', 'attempt', true).headers.get('set-cookie')!, /Secure/);
});
