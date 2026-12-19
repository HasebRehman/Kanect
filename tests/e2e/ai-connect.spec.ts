import {test,expect} from '@playwright/test';
test('AI setup shows the shared URL, provider guides and local deployment notice',async({page})=>{
 await page.goto('/connect-ai');
 await expect(page.getByRole('heading',{name:'Your mail. Your favorite AI.'})).toBeVisible();
 await expect(page.getByRole('textbox',{name:'Your AI connection URL'})).toHaveValue('http://localhost:3000/api/mcp');
 for(const name of ['ChatGPT','Claude','Gemini']) await expect(page.getByRole('heading',{name,exact:true})).toBeVisible();
 await expect(page.getByText('Local testing only.',{exact:false})).toBeVisible();
 await expect(page.getByRole('link',{name:'Sign in',exact:true})).toBeVisible();
});
test('invalid authorization requests do not redirect to unregistered destinations',async({page})=>{
 await page.goto('/oauth/consent?request=invalid');
 await expect(page.getByRole('heading',{name:'Connection could not start'})).toBeVisible();
 expect(new URL(page.url()).origin).toBe('http://localhost:3000');
});

test('MCP exposes OAuth discovery and rejects unauthenticated tool calls',async({request})=>{
 const invalidAuthorization=await request.get('/authorize?request=invalid',{maxRedirects:0});
 expect(invalidAuthorization.status()).toBe(400);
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
