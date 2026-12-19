import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { encryptToken, decryptToken } from '../src/lib/token-crypto.ts';

process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString('hex');
test('token storage round trip and user binding', () => {
  const stored = encryptToken('sample-refresh-token', 'user-one');
  assert.ok(!stored.includes('sample-refresh-token'));
  assert.equal(decryptToken(stored, 'user-one'), 'sample-refresh-token');
  assert.throws(() => decryptToken(stored, 'user-two'));
  assert.notEqual(stored, encryptToken('sample-refresh-token', 'user-one'));
});
