import {test,expect} from '@playwright/test';
test('AI wizard shows choices and keeps local preview clearly labelled',async({page})=>{
 await page.route('**/api/ai-connections/status',route=>route.fulfill({json:{signedIn:false,email:null,gmail:'missing',connections:[],available:true}}));
 await page.goto('/connect-ai');
 await expect(page.getByRole('heading',{name:'Connect your favorite AI.'})).toBeVisible();
 for(const name of ['ChatGPT','Claude','Gemini']) await expect(page.getByRole('button',{name:new RegExp(name)}).first()).toBeVisible();
 await expect(page.getByRole('button',{name:'Continue',exact:true})).toBeDisabled();
 await page.getByRole('button',{name:/ChatGPT Bring/}).click();
 await page.getByRole('button',{name:'Continue with ChatGPT'}).click();
 await expect(page.getByText('This is a local preview.',{exact:false})).toBeVisible();
 await expect(page.getByRole('link',{name:'Sign in with Google'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Copy link',exact:true})).toBeDisabled();
});

test('invalid authorization requests do not redirect to unregistered destinations',async({page})=>{
 await page.goto('/oauth/consent?request=invalid');
 await expect(page.getByRole('heading',{name:'Connection could not start'})).toBeVisible();
 expect(new URL(page.url()).origin).toBe('http://localhost:3000');
});

test('MCP exposes OAuth discovery and rejects unauthenticated tool calls',async({request})=>{
 const invalidAuthorization=await request.get('/authorize?request=invalid',{maxRedirects:0});
 expect(invalidAuthorization.status()).toBe(400);
 const status=await request.get('/api/ai-connections/status');
 expect(status.status()).toBe(200);
 expect((await status.json()).signedIn).toBe(false);
 const resume=await request.get('/api/connect/google?return_to=/connect-ai',{maxRedirects:0});
 expect(resume.status()).toBe(307);
 expect(new URL(resume.headers().location).searchParams.get('return_to')).toBe('/connect-ai');
 const metadata=await request.get('/.well-known/oauth-authorization-server');
 expect(metadata.status()).toBe(200);
 const auth=await metadata.json();expect(auth.code_challenge_methods_supported).toEqual(['S256']);
 expect(auth.registration_endpoint).toBe('http://localhost:3000/register');
 const resource=await request.get('/.well-known/oauth-protected-resource/api/mcp');expect(resource.status()).toBe(200);
 expect((await resource.json()).resource).toBe('http://localhost:3000/api/mcp');
 const unauthenticated=await request.post('/api/mcp',{data:{jsonrpc:'2.0',id:1,method:'tools/list'}});
 expect(unauthenticated.status()).toBe(401);
 expect(unauthenticated.headers()['www-authenticate']).toContain('resource_metadata=');
 const wrongOrigin=await request.post('/api/mcp',{headers:{Origin:'https://untrusted.example'},data:{}});
 expect(wrongOrigin.status()).toBe(403);
 const invalidToken=await request.post('/api/mcp',{headers:{Authorization:'Bearer not-a-kanect-token'},data:{}});
 expect(invalidToken.status()).toBe(401);
});
