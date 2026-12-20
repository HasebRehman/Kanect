import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";

export const READ_SCOPE = "gmail:read";
export const ACTION_SCOPE = "gmail:actions";
export const EMAIL_SCOPE = `${READ_SCOPE} ${ACTION_SCOPE}`;
export const DELETE_SCOPE="gmail:delete";
export const ALL_EMAIL_SCOPE=`${EMAIL_SCOPE} ${DELETE_SCOPE}`;
export const CALENDAR_READ_SCOPE="calendar:read";
export const APPS_READ_SCOPE="apps:read";
export const ALL_APP_SCOPE=`${ALL_EMAIL_SCOPE} ${CALENDAR_READ_SCOPE} ${APPS_READ_SCOPE}`;
const scopeOrder=[READ_SCOPE,ACTION_SCOPE,DELETE_SCOPE,CALENDAR_READ_SCOPE,APPS_READ_SCOPE];
export const scopeSchema = z.string().transform(value=>[...new Set(value.trim().split(/\s+/))].sort((a,b)=>scopeOrder.indexOf(a)-scopeOrder.indexOf(b)).join(" ")).refine(value=>{
 const scopes=value.split(" ");
 return scopes.every(s=>scopeOrder.includes(s))&&(scopes.includes(READ_SCOPE)||scopes.includes(CALENDAR_READ_SCOPE)||scopes.includes(APPS_READ_SCOPE))&&(!scopes.includes(ACTION_SCOPE)||scopes.includes(READ_SCOPE))&&(!scopes.includes(DELETE_SCOPE)||scopes.includes(ACTION_SCOPE));
},"Unsupported app scopes.");
export function canExecuteMail(scope: string) { return scope.split(" ").includes(ACTION_SCOPE); }
export function appReadPermissions(scope:string,shareConnectedApps?:boolean){
 const scopes=scope.split(" ");const all=shareConnectedApps??scopes.includes(APPS_READ_SCOPE);
 return {canReadMail:all||scopes.includes(READ_SCOPE),canReadCalendar:all||scopes.includes(CALENDAR_READ_SCOPE)};
}
export const ACCESS_SECONDS = 3600;
export const REFRESH_SECONDS = 30 * 24 * 3600;
export function digest(value: string) { return createHash("sha256").update(value).digest("hex"); }
export function pkceChallenge(value: string) { return createHash("sha256").update(value).digest("base64url"); }
export function newToken(prefix: string) { return `${prefix}_${randomBytes(32).toString("base64url")}`; }
export class OAuthError extends Error {
  error: string; status: number;
  constructor(error: string, message: string, status = 400) { super(message); this.error=error; this.status=status; }
}
export function validRedirect(value: string) {
  try {
    const url = new URL(value);
    return !url.hash && !url.username && !url.password && !value.includes("*") &&
      (url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)));
  } catch { return false; }
}
const redirectSchema = z.string().max(2048).refine(validRedirect);
export const registrationSchema = z.object({
  client_name: z.string().trim().min(1).max(100).default("AI client"),
  redirect_uris: z.array(redirectSchema).min(1).max(10),
  token_endpoint_auth_method: z.enum(["none", "client_secret_post", "client_secret_basic"]).default("none"),
  grant_types: z.array(z.enum(["authorization_code", "refresh_token"])).default(["authorization_code", "refresh_token"]),
  response_types: z.array(z.literal("code")).default(["code"]),
});
export const authorizationSchema = z.object({
  client_id: z.string().min(1).max(200), redirect_uri: redirectSchema, response_type: z.literal("code"),
  code_challenge: z.string().regex(/^[A-Za-z0-9_-]{43}$/), code_challenge_method: z.literal("S256"),
  state: z.string().max(2048).optional(), scope: scopeSchema.default(ALL_APP_SCOPE), resource: z.string().max(2048),
});
export type OAuthClient = { client_id: string; client_name: string; redirect_uris: string[]; token_endpoint_auth_method: string; secret_hash: string | null };
export type AuthRequest = z.infer<typeof authorizationSchema> & { id: string; expires_at: string; consumed_at: string | null };
export type AuthCode = { code_hash: string; client_id: string; user_id: string; redirect_uri: string; code_challenge: string; resource: string; scope: string; expires_at: string; consumed_at: string | null };
export type TokenPair = { access_hash: string; refresh_hash: string; access_expires: string; refresh_expires: string };
export type Identity = { user_id: string; client_id: string; resource: string; scope: string };
export interface OAuthRepository {
  putClient(client: OAuthClient): Promise<void>;
  getClient(id: string): Promise<OAuthClient | null>;
  putRequest(request: AuthRequest): Promise<void>;
  getRequest(id: string): Promise<AuthRequest | null>;
  approveRequest(id: string, userId: string, codeHash: string): Promise<AuthRequest | null>;
  getCode(hash: string): Promise<AuthCode | null>;
  exchangeCode(hash: string, clientId: string, pair: TokenPair): Promise<boolean>;
  rotateRefresh(hash: string, clientId: string, resource: string, pair: TokenPair): Promise<boolean>;
  refreshScope(hash: string, clientId: string, resource: string): Promise<string | null>;
  authenticate(hash: string, resource: string): Promise<Identity | null>;
  revoke(hash: string, clientId: string): Promise<void>;
}
export function oauthService(repo: OAuthRepository, issuer: string) {
  const resource = new URL("/api/mcp", issuer).toString();
  function callback(request: AuthRequest, code?: string) {
    const url = new URL(request.redirect_uri);
    if (code) url.searchParams.set("code", code); else url.searchParams.set("error", "access_denied");
    if (typeof request.state === "string") url.searchParams.set("state", request.state);
    url.searchParams.set("iss", issuer);
    return url.toString();
  }
  function pair() {
    const access_token = newToken("kaccess"); const refresh_token = newToken("krefresh");
    return { response: { access_token, refresh_token, token_type: "Bearer", expires_in: ACCESS_SECONDS, scope: READ_SCOPE }, stored: {
      access_hash: digest(access_token), refresh_hash: digest(refresh_token),
      access_expires: new Date(Date.now() + ACCESS_SECONDS * 1000).toISOString(), refresh_expires: new Date(Date.now() + REFRESH_SECONDS * 1000).toISOString(),
    } };
  }
  async function authenticatedClient(id: string, secret?: string, method = "none") {
    const client = await repo.getClient(id);
    if (!client) throw new OAuthError("invalid_client", "Unknown client.", 401);
    if (client.token_endpoint_auth_method !== method) throw new OAuthError("invalid_client", "Client authentication method does not match.", 401);
    if (method !== "none") {
      const actual = Buffer.from(digest(secret ?? "")); const expected = Buffer.from(client.secret_hash ?? "");
      if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new OAuthError("invalid_client", "Client authentication failed.", 401);
    }
    return client;
  }
  return {
    resource,
    async register(input: unknown) {
      const args = registrationSchema.parse(input);
      const secret = args.token_endpoint_auth_method === "none" ? undefined : newToken("ksecret");
      const client = { client_id: newToken("kclient"), client_name: args.client_name, redirect_uris: [...new Set(args.redirect_uris)], token_endpoint_auth_method: args.token_endpoint_auth_method, secret_hash: secret ? digest(secret) : null };
      await repo.putClient(client);
      return { ...args, client_id: client.client_id, client_id_issued_at: Math.floor(Date.now() / 1000), ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}) };
    },
    async start(input: unknown) {
      const args = authorizationSchema.parse(input);
      const client = await repo.getClient(args.client_id);
      if (!client || !client.redirect_uris.includes(args.redirect_uri)) throw new OAuthError("invalid_request", "The redirect URI must match a registered client.");
      if (args.resource !== resource) throw new OAuthError("invalid_target", "This server only authorizes its own MCP endpoint.");
      const request = { ...args, id: crypto.randomUUID(), expires_at: new Date(Date.now() + 15 * 60_000).toISOString(), consumed_at: null };
      await repo.putRequest(request);
      return request;
    },
    async request(id: string) {
      if (!z.uuid().safeParse(id).success) throw new OAuthError("invalid_request", "Invalid authorization request.");
      const request = await repo.getRequest(id);
      if (!request || request.consumed_at || Date.parse(request.expires_at) <= Date.now()) throw new OAuthError("invalid_request", "This connection request expired. Start again from your AI app.");
      const client = await repo.getClient(request.client_id);
      if (!client || !client.redirect_uris.includes(request.redirect_uri)) throw new OAuthError("invalid_request", "The client registration is no longer valid.");
      return { request, client };
    },
    async approve(id: string, userId: string) {
      const code = newToken("kcode");
      const request = await repo.approveRequest(id, userId, digest(code));
      if (!request) throw new OAuthError("invalid_request", "This connection request expired or was already completed.");
      return callback(request, code);
    },
    deny(request: AuthRequest) { return callback(request); },
    async token(form: Record<string, string>, method: string) {
      await authenticatedClient(form.client_id ?? "", form.client_secret, method);
      if (form.resource !== resource) throw new OAuthError("invalid_target", "The resource must be the Kanect MCP URL.");
      const tokens = pair();
      if (form.grant_type === "authorization_code") {
        const verifier = z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/).safeParse(form.code_verifier);
        const code = await repo.getCode(digest(form.code ?? ""));
        if (!verifier.success || !code || code.consumed_at || Date.parse(code.expires_at) <= Date.now() || code.client_id !== form.client_id || code.redirect_uri !== form.redirect_uri || code.resource !== resource || code.code_challenge !== pkceChallenge(verifier.data)) throw new OAuthError("invalid_grant", "Authorization code or PKCE verifier is invalid or expired.");
        if (!await repo.exchangeCode(code.code_hash, form.client_id, tokens.stored)) throw new OAuthError("invalid_grant", "Authorization code was already used.");
        tokens.response.scope = code.scope;
      } else if (form.grant_type === "refresh_token") {
        const existingScope = await repo.refreshScope(digest(form.refresh_token ?? ""), form.client_id, resource);
        if (!existingScope) throw new OAuthError("invalid_grant", "Reconnect your AI app.");
        if (form.scope && (!scopeSchema.safeParse(form.scope).success || form.scope.split(" ").some(s=>!existingScope.split(" ").includes(s)))) throw new OAuthError("invalid_scope", "Reconnect and approve app permissions; refresh cannot upgrade access.");
        if (!await repo.rotateRefresh(digest(form.refresh_token ?? ""), form.client_id, resource, tokens.stored)) throw new OAuthError("invalid_grant", "Refresh token is invalid, expired, or already used. Reconnect your AI app.");
        tokens.response.scope = existingScope;
      } else throw new OAuthError("unsupported_grant_type", "Use authorization_code or refresh_token.");
      return tokens.response;
    },
    async authenticate(token: string) { return repo.authenticate(digest(token), resource); },
    async revoke(form: Record<string, string>, method: string) {
      await authenticatedClient(form.client_id ?? "", form.client_secret, method);
      if (!form.token) throw new OAuthError("invalid_request", "Token is required.");
      await repo.revoke(digest(form.token), form.client_id);
    },
  };
}
