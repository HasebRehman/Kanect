import { test } from 'node:test';
import assert from 'node:assert/strict';
import { oauthService, pkceChallenge, digest, OAuthError, validRedirect } from '../src/lib/oauth/core.ts';
import { safeLoginReturn } from '../src/lib/oauth/login-return.ts';
import { testDatabase,USER_A,USER_B } from './helpers/oauth-db.ts';
const issuer='https://kanect.example';const resource=issuer+'/api/mcp';const redirect='https://ai.example/callback';const verifier='a'.repeat(64);

test('OAuth SQL migration: consent, user binding, PKCE, single use, refresh rotation and revocation',async()=>{
  const {db,repo}=await testDatabase();
  try{
    assert.equal((await db.query<{ok:boolean}>("select mcp_rate_limit('fixture',1) as ok")).rows[0].ok,true);
    assert.equal((await db.query<{ok:boolean}>("select mcp_rate_limit('fixture',1) as ok")).rows[0].ok,false);
    const service=oauthService(repo,issuer);
    const client=await service.register({client_name:'Fixture AI',redirect_uris:[redirect]});
    const args={client_id:client.client_id,redirect_uri:redirect,response_type:'code',code_challenge:pkceChallenge(verifier),code_challenge_method:'S256',resource,state:'original-state'};
    const request=await service.start(args);
    const callback=new URL(await service.approve(request.id,USER_A));
    assert.equal(callback.searchParams.get('state'),'original-state');assert.equal(callback.searchParams.get('iss'),issuer);
    await assert.rejects(()=>service.approve(request.id,USER_B));
    const code=callback.searchParams.get('code')!;
    const form={client_id:client.client_id,grant_type:'authorization_code',code,code_verifier:verifier,redirect_uri:redirect,resource};
    await assert.rejects(()=>service.token({...form,code_verifier:'b'.repeat(64)},'none'),(e:unknown)=>e instanceof OAuthError&&e.error==='invalid_grant');
    await assert.rejects(()=>service.token({...form,resource:'https://other.example/mcp'},'none'));
    const results=await Promise.allSettled([service.token(form,'none'),service.token(form,'none')]);
    assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
    const success=results.find(r=>r.status==='fulfilled');assert.ok(success&&success.status==='fulfilled');
    const tokens=success.value;
    assert.equal((await service.authenticate(tokens.access_token))?.user_id,USER_A);
    assert.equal(await service.authenticate(tokens.refresh_token),null);
    assert.equal(await oauthService(repo,'https://other.example').authenticate(tokens.access_token),null);
    const stored=(await db.query<{token_hash:string}>('select token_hash from mcp_tokens')).rows;
    assert.ok(stored.every(t=>t.token_hash!==tokens.access_token&&t.token_hash!==tokens.refresh_token));
    const refreshed=await service.token({client_id:client.client_id,grant_type:'refresh_token',refresh_token:tokens.refresh_token,resource},'none');
    assert.equal(await service.authenticate(tokens.access_token),null);
    assert.equal((await service.authenticate(refreshed.access_token))?.user_id,USER_A);
    await assert.rejects(()=>service.token({client_id:client.client_id,grant_type:'refresh_token',refresh_token:tokens.refresh_token,resource},'none'));
    assert.equal(await service.authenticate(refreshed.access_token),null,'replayed refresh revokes its grant family');
    const request2=await service.start(args);const code2=new URL(await service.approve(request2.id,USER_B)).searchParams.get('code')!;
    const userB=await service.token({...form,code:code2},'none');
    assert.equal((await service.authenticate(userB.access_token))?.user_id,USER_B);
    await service.revoke({client_id:client.client_id,token:userB.refresh_token},'none');
    assert.equal(await service.authenticate(userB.access_token),null);
    await assert.rejects(()=>service.token({client_id:client.client_id,grant_type:'refresh_token',refresh_token:userB.refresh_token,resource},'none'));
  }finally{await db.close();}
});
test('OAuth validates exact redirects, client secrets, expiry and database permissions',async()=>{
 const {db,repo}=await testDatabase();
 try{
  const service=oauthService(repo,issuer);
  const client=await service.register({client_name:'Private fixture',redirect_uris:[redirect],token_endpoint_auth_method:'client_secret_post'});
  const args={client_id:client.client_id,redirect_uri:redirect,response_type:'code',code_challenge:pkceChallenge(verifier),code_challenge_method:'S256',resource};
  await assert.rejects(()=>service.start({...args,redirect_uri:'https://attacker.example/callback'}));
  await assert.rejects(()=>service.start({...args,code_challenge_method:'plain'}));
  const request=await service.start(args);
  const code=new URL(await service.approve(request.id,USER_A)).searchParams.get('code')!;
  const form={client_id:client.client_id,client_secret:client.client_secret!,grant_type:'authorization_code',code,code_verifier:verifier,redirect_uri:redirect,resource};
  await assert.rejects(()=>service.token({...form,client_secret:'wrong'},'client_secret_post'));
  await assert.rejects(()=>service.token(form,'none'));
  const tokens=await service.token(form,'client_secret_post');
  await db.query('update mcp_tokens set expires_at=now()-interval \'1 second\' where token_hash=$1',[digest(tokens.access_token)]);
  assert.equal(await service.authenticate(tokens.access_token),null);
  await db.exec(`set role authenticated;set request.jwt.claim.sub='${USER_B}';`);
  assert.equal((await db.query('select id,user_id from mcp_grants')).rows.length,0);
  await assert.rejects(()=>db.query('select * from mcp_tokens'));
  await assert.rejects(()=>db.query('select * from mcp_auth_codes'));
  await assert.rejects(()=>db.query('select * from mcp_clients'));
  await assert.rejects(()=>db.query('select * from mcp_authenticate($1,$2)',[digest(tokens.access_token),resource]));
  await db.exec(`reset role;set role authenticated;set request.jwt.claim.sub='${USER_A}';`);
  assert.equal((await db.query('select id,user_id from mcp_grants')).rows.length,1);
 }finally{await db.close();}
});
test('OAuth redirects only allow HTTPS or loopback HTTP and login returns stay local',()=>{
 for(const uri of ['javascript:alert(1)','http://public.example/cb','https://user:password@ai.example/cb','https://ai.example/cb#fragment','https://*.example/cb']) assert.equal(validRedirect(uri),false);
 assert.equal(validRedirect('http://127.0.0.1:5566/oauth/callback'),true);
 assert.equal(validRedirect(redirect),true);
 assert.equal(safeLoginReturn('https://attacker.example'),'/dashboard');
 assert.equal(safeLoginReturn('//attacker.example'),'/dashboard');
 assert.equal(safeLoginReturn('/authorize?request=11111111-1111-4111-8111-111111111111'),'/authorize?request=11111111-1111-4111-8111-111111111111');
});
