import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getAuthEnv, getAppOrigin } from '../src/lib/supabase/env.ts';
test('runtime config errors identify variable names without exposing values',()=>{
 const fields=['NEXT_PUBLIC_APP_URL','NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'];
 const saved=Object.fromEntries(fields.map(name=>[name,process.env[name]]));
 try {
  for(const field of fields) delete process.env[field];
  assert.throws(()=>getAuthEnv(),error=>error instanceof Error&&fields.every(field=>error.message.includes(field))&&error.message.includes('Vercel'));
  process.env.NEXT_PUBLIC_APP_URL='https://kanect.example';
  assert.equal(getAppOrigin(),'https://kanect.example');
  process.env.NEXT_PUBLIC_SUPABASE_URL='private-invalid-value';
  assert.throws(()=>getAuthEnv(),error=>error instanceof Error&&!error.message.includes('private-invalid-value'));
 } finally {for(const field of fields){const value=saved[field];if(value===undefined) delete process.env[field];else process.env[field]=value;}}
});
