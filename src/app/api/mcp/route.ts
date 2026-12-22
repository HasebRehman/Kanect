import {zoomService} from "@/connectors/zoom/service";
import {workspaceService} from "@/connectors/google/workspace-service";
import {queryDrive} from "@/connectors/google/drive-transfer";
import {drive,driveReader} from "@/connectors/google/drive";
import {driveActions} from "@/connectors/google/drive-actions";
import {driveScope} from "@/connectors/google/drive-core";
import {getDriveClient} from "@/connectors/google/tokens";
import { linkedinService } from "@/connectors/linkedin/service";
import {calendarActions} from "@/connectors/google/calendar-actions";
import { calendar } from "googleapis/build/src/apis/calendar/index.js";
import { calendarReader } from "@/connectors/google/calendar";
import { connection } from "next/server";
import { gmail } from "googleapis/build/src/apis/gmail/index.js";
import { createClient } from "@/lib/supabase/server";
import { getAuthEnv } from "@/lib/supabase/env";
import { adminClient } from "@/lib/supabase/admin";
import { getGmailClient, getCalendarClient } from "@/connectors/google/tokens";
import { gmailTools } from "@/connectors/google/gmail";
import { handleMcpRequest, ToolError } from "@/lib/mcp/server";
import { issuer, oauth } from "@/lib/oauth/store";
import { ALL_APP_SCOPE, appReadPermissions, DELETE_SCOPE, canExecuteMail, scopeSchema } from "@/lib/oauth/core";
import { chatPreview, confirmChatAction } from "@/lib/mcp/chat-actions";
import { mailActions } from "@/connectors/google/mail-actions-store";

function allowedOrigin(origin: string | null) {
  const allowed=[new URL(getAuthEnv().NEXT_PUBLIC_APP_URL).origin,"https://chatgpt.com","https://claude.ai","https://gemini.google.com",...(process.env.MCP_ALLOWED_ORIGINS ?? "").split(",").map(s=>s.trim()).filter(Boolean)];
  return !origin || allowed.includes(origin);
}
function headersFor(request: Request) {
  return {"Cache-Control":"private, no-store","Access-Control-Allow-Origin":request.headers.get("origin") ?? "*",Vary:"Origin","Access-Control-Expose-Headers":"WWW-Authenticate, MCP-Session-Id"};
}
function unauthorized(request: Request) {
  return Response.json({error:"Sign in to Kanect or authorize this AI app through OAuth."},{status:401,headers:{...headersFor(request),"WWW-Authenticate":`Bearer resource_metadata="${issuer()}/.well-known/oauth-protected-resource", scope="${ALL_APP_SCOPE}"`}});
}
async function identity(request: Request) {
  const authorization=request.headers.get("authorization");
  if(authorization) {
    if(!authorization.startsWith("Bearer kaccess_") || authorization.length>512) return undefined;
    const identity=await oauth().authenticate(authorization.slice(7));
    if(!identity||!scopeSchema.safeParse(identity.scope).success)return undefined;
    return {userId:identity.user_id,clientId:identity.client_id,canExecute:canExecuteMail(identity.scope),canDelete:identity.scope.split(" ").includes(DELETE_SCOPE),...appReadPermissions(identity.scope,true)};
  }
  const auth=await createClient(); const {data,error}=await auth.auth.getUser();
  return error||!data.user?undefined:{userId:data.user.id,clientId:undefined,canExecute:false,canDelete:false,canReadMail:true,canReadCalendar:true};
}
async function handle(request: Request) {
  await connection();
  if(!allowedOrigin(request.headers.get("origin"))) return new Response("Origin not allowed",{status:403});
  let userId;
  try { userId=await identity(request); } catch { return Response.json({error:"AI authorization is unavailable. Please try again."},{status:503,headers:headersFor(request)}); }
  if(!userId) return unauthorized(request);
  if(request.method!=="POST") return new Response(null,{status:405,headers:{...headersFor(request),Allow:"POST, OPTIONS"}});
  const actor=userId;
  const id=actor.userId;
  const actions=mailActions(id,actor.clientId);
  const requireMail=()=>{if(!actor.canReadMail)throw new ToolError("Approve Gmail access on this Kanect connection first.");};
  const response=await handleMcpRequest(request,{
    zoom:actor.clientId?zoomService(id,actor.clientId):undefined,
    workspace:actor.clientId?workspaceService(id,actor.clientId):undefined,
    drive:actor.clientId?{
      ...driveActions(id,actor.clientId),
      query:input=>queryDrive(id,actor.clientId!,input),
      list:async input=>driveReader(drive({version:"v3",auth:await getDriveClient(id)})).list(input),
      read:async input=>driveReader(drive({version:"v3",auth:await getDriveClient(id)})).read(input),
    }:undefined,
    linkedin:actor.clientId?linkedinService(id,actor.clientId):undefined,
    calendarActions:calendarActions(id,actor.clientId),
    connectedApps:async()=>{
      const {data,error}=await adminClient().from("connections").select("service,status,scopes").eq("user_id",id);
      if(error)throw new ToolError("App status is unavailable.");
      const access = new Map([["gmail",actor.canReadMail],["calendar",actor.canReadCalendar],["drive",!!actor.clientId],["tasks",!!actor.clientId],["contacts",!!actor.clientId]]);
      const {data:linked}=await adminClient().from("linkedin_connections").select("expires_at").eq("user_id",id).maybeSingle();
      const{data:zoom}=await adminClient().from("zoom_connections").select("status").eq("user_id",id).maybeSingle();
      return [...(zoom?[{service:"zoom",status:zoom.status,ai_access:!!actor.clientId&&zoom.status==="connected"}]:[]),...(data??[]).filter(a=>a.service==="drive").flatMap(a=>["docs","sheets"].map(service=>({service,status:a.status,ai_access:!!actor.clientId&&a.status==="connected"&&a.scopes.includes(driveScope)}))),...(linked?[{service:"linkedin",status:Date.parse(linked.expires_at)>Date.now()?"connected":"reconnect_needed",ai_access:!!actor.clientId&&Date.parse(linked.expires_at)>Date.now()}]:[]),...(data??[]).map(app=>({
        ...app, ai_access:app.status==="connected" && access.get(app.service)===true && (app.service!=="drive"||app.scopes.includes(driveScope)),
      }))];
    },
    actions:{prepare:async input=>{
      requireMail();
      const pending=await actions.prepare(input);
      return chatPreview(pending,actor.canExecute,actor.canDelete);
    },execute:input=>{requireMail();return confirmChatAction(input,actor.canExecute,actions,actor.canDelete);},cancel:async actionId=>{requireMail();const action=await actions.reject(actionId);return{action_id:action.id,status:action.status};},status:async actionId=>{requireMail();const action=await actions.get(actionId);return{action_id:action.id,status:action.status,expires_at:action.expires_at};}},
    calendar:async()=>{
      if(!actor.canReadCalendar)throw new ToolError("Connect Calendar in your Kanect dashboard, then use this same AI connection.");
      try{return calendarReader(calendar({version:"v3",auth:await getCalendarClient(id)}));}
      catch{throw new ToolError("Connect or reconnect Google Calendar from your Kanect dashboard, then try again.");}
    },
    tools:async()=>{
      requireMail();
      let client;
      try {client=await getGmailClient(id);} catch {throw new ToolError("Connect or reconnect Gmail from your Kanect dashboard, then try again.");}
      return gmailTools(gmail({version:"v1",auth:client}));
    },
    audit:async tool=>{
      const {error}=await adminClient().from("audit_log").insert({user_id:id,tool_name:tool});
      if(error) throw new ToolError("Activity tracking is not ready. Apply the latest database migrations, including Calendar tools.");
    },
  });
  for(const [key,value] of Object.entries(headersFor(request))) response.headers.set(key,value);
  return response;
}
export const POST=handle;
export const GET=handle;
export const DELETE=handle;
export function OPTIONS(request: Request) {
  if(!allowedOrigin(request.headers.get("origin"))) return new Response(null,{status:403});
  return new Response(null,{status:204,headers:{...headersFor(request),"Access-Control-Allow-Methods":"GET, POST, DELETE, OPTIONS","Access-Control-Allow-Headers":"Content-Type, Authorization, Accept, MCP-Protocol-Version, MCP-Session-Id, Last-Event-ID"}});
}
