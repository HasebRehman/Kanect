import "server-only";
import { getAppOrigin } from "@/lib/supabase/env";
import { adminClient } from "@/lib/supabase/admin";
import { decryptToken } from "@/lib/token-crypto";
import { linkedinInput,linkedinExecute,linkedinList } from "./core";

export class LinkedInError extends Error { constructor(message:string){super(message);this.name="LinkedInError";} }
function check(error:unknown){if(error)throw new LinkedInError("LinkedIn storage unavailable. Apply the LinkedIn migration.");}
export function linkedinService(userId:string,clientId:string){
 const db=adminClient();
 async function get(id:string){const{data,error}=await db.from("linkedin_jobs").select("*").eq("id",id).eq("user_id",userId).eq("client_id",clientId).single();check(error);if(!data)throw new LinkedInError("Action not found.");return data;}
 return {
 async list(input:unknown){const args=linkedinList.parse(input);let query=db.from("linkedin_jobs").select("id,operation,text,link,run_at,timezone,status,post_urn,error_code,created_at").eq("user_id",userId).eq("client_id",clientId).order("created_at",{ascending:false}).limit(args.limit);if(args.before)query=query.lt("created_at",args.before);const{data,error}=await query;check(error);return {jobs:data,next_before:data?.length===args.limit?data.at(-1)?.created_at:null};},
 async prepare(input:unknown){
 const args=linkedinInput.parse(input);
 const{data:account,error:accountError}=await db.from("linkedin_connections").select("name,expires_at,subject").eq("user_id",userId).single();check(accountError);
 if(!account||Date.parse(account.expires_at)<=Date.now())throw new LinkedInError("Connect or reconnect LinkedIn in Kanect.");
 if(args.target_id){const target=await get(args.target_id);if(args.operation==="cancel"?target.status!=="scheduled":target.status!=="completed"||!target.post_urn||target.operation!=="publish")throw new LinkedInError("Choose a scheduled post to cancel, or a completed published post to edit/delete.");}
 const{data,error}=await db.from("linkedin_jobs").upsert({user_id:userId,client_id:clientId,request_id:args.request_id,subject:account.subject,operation:args.operation,text:args.text,link:args.link??null,target_id:args.target_id??null,run_at:args.scheduled_at??new Date().toISOString(),timezone:args.timezone},{onConflict:"user_id,client_id,request_id",ignoreDuplicates:true}).select("id");check(error);
 const id=data?.[0]?.id??(await db.from("linkedin_jobs").select("id").eq("user_id",userId).eq("client_id",clientId).eq("request_id",args.request_id).single()).data?.id;
 const job=await get(id);const target=job.target_id?await get(job.target_id):null;
 return {action_id:job.id,account:account.name,operation:job.operation,text:job.text,link:job.link,scheduled_at:job.run_at,timezone:job.timezone,status:job.status,target:target?{text:target.text,post_urn:target.post_urn}:null,instructions:"Show this exact preview including account, content, timezone and schedule (delete is permanent). STOP and wait for NEW user confirmation before execute_linkedin_action. No website review link."};
 },
 async execute(input:unknown){const args=linkedinExecute.parse(input);const job=await get(args.action_id);if(job.status!=="pending")return {action_id:job.id,status:job.status};if(Date.parse(job.expires_at)<=Date.now())throw new LinkedInError("Preview expired. Prepare again with a new request_id.");
 const {data,error}=await db.from("linkedin_jobs").update({started_at:new Date().toISOString(),status:job.operation==="publish"&&Date.parse(job.run_at)>Date.now()?"scheduled":"executing"}).eq("id",job.id).eq("status","pending").select("*").maybeSingle();check(error);if(!data)return {action_id:job.id,status:(await get(job.id)).status};
 if(data.status==="executing")await runLinkedInJob(data);return {action_id:job.id,status:(await get(job.id)).status};
 }
 };
}
type Job={subject:string;id:string;user_id:string;client_id:string;operation:string;text:string;link:string|null;target_id:string|null};
export async function runLinkedInJob(job:Job){
 const db=adminClient();let outcome="failed",code="connection_unavailable",urn:string|undefined;
 try{
 const{data:grant,error:grantError}=await db.from("mcp_grants").select("id").eq("user_id",job.user_id).eq("client_id",job.client_id).eq("resource",`${getAppOrigin()}/api/mcp`).is("revoked_at",null).gt("expires_at",new Date().toISOString()).limit(1);check(grantError);if(!grant?.length)throw new Error();
 if(job.operation==="cancel"){
 const{data,error}=await db.from("linkedin_jobs").update({status:"cancelled"}).eq("id",job.target_id!).eq("user_id",job.user_id).eq("client_id",job.client_id).eq("status","scheduled").select("id");check(error);outcome=data?.length?"completed":"failed";code="not_scheduled";
 }else{
 const{data:account,error}=await db.from("linkedin_connections").select("*").eq("user_id",job.user_id).single();check(error);if(!account||account.subject!==job.subject||Date.parse(account.expires_at)<=Date.now())throw new Error();
 let target:string|undefined;
 if(job.operation!=="publish"){const{data,error}=await db.from("linkedin_jobs").select("post_urn").eq("id",job.target_id!).eq("user_id",job.user_id).eq("client_id",job.client_id).eq("operation","publish").eq("subject",job.subject).eq("status","completed").single();check(error);target=data?.post_urn;if(!target)throw new Error();}
 const headers:Record<string,string>={Authorization:`Bearer ${decryptToken(account.token_enc,job.user_id)}`,"LinkedIn-Version":process.env.LINKEDIN_API_VERSION??"202611","X-Restli-Protocol-Version":"2.0.0","Content-Type":"application/json"};
 if(job.operation==="update")headers["X-RestLi-Method"]="PARTIAL_UPDATE";
 const body=job.operation==="publish"?{author:`urn:li:person:${account.subject}`,commentary:job.text,visibility:"PUBLIC",distribution:{feedDistribution:"MAIN_FEED",targetEntities:[],thirdPartyDistributionChannels:[]},lifecycleState:"PUBLISHED",...(job.link?{content:{article:{source:job.link}}}:{})}:job.operation==="update"?{patch:{$set:{commentary:job.text}}}:undefined;
 // Never replay a request after a timeout or ambiguous provider response.
 outcome="unknown";code="provider_outcome_unknown";
 const response=await fetch(`https://api.linkedin.com/rest/posts${target?`/${encodeURIComponent(target)}`:""}`,{method:job.operation==="delete"?"DELETE":"POST",headers,body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
 if(response.ok){urn=response.headers.get("x-restli-id")??undefined;outcome=job.operation==="publish"&&!urn?"unknown":"completed";}
 else{outcome=response.status>=500?"unknown":"failed";code=response.status===401||response.status===403?"reconnect_required":`provider_${response.status}`;}
 }
 }catch{/* Keep provider responses and credentials private. */}
 const{error}=await db.from("linkedin_jobs").update({status:outcome,error_code:outcome==="completed"?null:code,...(urn?{post_urn:urn}:{})}).eq("id",job.id).eq("status","executing");check(error);
}
export async function runDueLinkedIn(){
 const db=adminClient();
 // A crashed worker is not retried automatically, preventing duplicate posts.
 check((await db.from("linkedin_jobs").update({status:"unknown",error_code:"worker_interrupted"}).eq("status","executing").lt("started_at",new Date(Date.now()-15*60000).toISOString())).error);
 const{data,error}=await db.from("linkedin_jobs").select("*").eq("status","scheduled").lte("run_at",new Date().toISOString()).order("run_at").limit(10);check(error);let claimed=0;
 for(const job of data??[]){const{data:locked,error}=await db.from("linkedin_jobs").update({status:"executing",started_at:new Date().toISOString()}).eq("id",job.id).eq("status","scheduled").select("*").maybeSingle();check(error);if(locked){claimed++;await runLinkedInJob(locked);}}
 return {processed:claimed};
}
