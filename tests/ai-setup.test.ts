import {test} from 'node:test';
import assert from 'node:assert/strict';
import {safeLoginReturn} from '../src/lib/oauth/login-return.ts';
import {identifyProvider} from '../src/lib/ai-setup/providers.ts';
test('wizard login return is local and narrowly allowlisted',()=>{
 assert.equal(safeLoginReturn('/connect-ai'),'/connect-ai');
 assert.equal(safeLoginReturn('/gmail'),'/gmail');
 assert.equal(safeLoginReturn('/gmail/actions/11111111-1111-4111-8111-111111111111'),'/gmail/actions/11111111-1111-4111-8111-111111111111');
 assert.equal(safeLoginReturn('/gmail?redirect=https://attacker.example'),'/dashboard');
 assert.equal(safeLoginReturn('/connect-ai?ai=chatgpt'),'/connect-ai?ai=chatgpt');
 assert.equal(safeLoginReturn('/connect-ai?ai=unknown'),'/dashboard');
 for(const value of ['//attacker.example/connect-ai','https://attacker.example/connect-ai','/connect-ai?redirect=https://attacker.example','/connect-ai/../admin']) assert.equal(safeLoginReturn(value),'/dashboard');
});
test('unknown AI client names do not imply a provider connection',()=>{
 assert.equal(identifyProvider('ChatGPT'),'chatgpt');assert.equal(identifyProvider('Claude'),'claude');assert.equal(identifyProvider('Gemini CLI'),'gemini');assert.equal(identifyProvider('A different app'),null);
});
