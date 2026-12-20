"use client";
import type {ReactNode} from "react";
import "@/components/workspace-header.css";

import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, CheckCircle2, ChevronDown, Copy, ExternalLink, Globe, HelpCircle, LoaderCircle, LockKeyhole, Mail, RefreshCw, ShieldCheck, Sparkles, X } from "lucide-react";
import { providers, providerIds, type ProviderId, type SetupStatus } from "@/lib/ai-setup/providers";
import "./setup.css";

export function SetupWizard({connectionUrl,header}:{connectionUrl:string;header:ReactNode}){
  const params=useSearchParams();
  const requested=params.get("ai");
  const initial=requested&&providerIds.includes(requested as ProviderId)?requested as ProviderId:null;
  const [selected,setSelected]=useState<ProviderId|null>(initial);
  const [step,setStep]=useState(initial?1:0);
  const [status,setStatus]=useState<SetupStatus|null>(null);
  const [statusError,setStatusError]=useState(false);
  const [checking,setChecking]=useState(true);
  const [opened,setOpened]=useState(false);
  const [copied,setCopied]=useState("");
  const [copyError,setCopyError]=useState("");
  const [manualCopy,setManualCopy]=useState<{text:string;label:string}|null>(null);
  const [appCheck,setAppCheck]=useState<"idle"|"checking"|"ok"|"error">("idle");
  const [appError,setAppError]=useState("");
  const [noticeDismissed,setNoticeDismissed]=useState(false);
  const notice=noticeDismissed?"":params.has("revoked")?"AI access removed. Your Gmail connection is unchanged.":params.get("connection")==="connected"?"Gmail connected. You can continue your AI setup.":params.has("error")||params.has("connection")?"That connection did not finish. Check the steps below and try again.":"";
  const heading=useRef<HTMLHeadingElement>(null);
  const statusRequest=useRef(0);
  const current=selected?providers[selected]:null;
  const approved=!!selected&&!!status?.connections.some(item=>item.provider===selected);
  const connectedAIs=[...new Map((status?.connections??[]).map(item=>[
    item.provider??item.name,
    {key:item.provider??item.name,name:item.provider?providers[item.provider].name:item.name},
  ])).values()];
  const aiStatusUnavailable=statusError||status?.available===false;
  const ready=!!status?.signedIn&&(status.gmail==="connected"||status.calendar==="connected")&&!statusError;
  const setupReturn=selected?`/connect-ai?ai=${selected}`:"/connect-ai";
  const publicUrl=new URL(connectionUrl).protocol==="https:"&&!["localhost","127.0.0.1","[::1]"].includes(new URL(connectionUrl).hostname);
  const gmailConnected = status?.gmail==="connected";
  const calendarConnected = status?.calendar==="connected";
  const prompt = calendarConnected
    ? "Use Kanect's kanect_discover and kanect_read to show my Google Calendar meetings for the next 30 days. Ask for my timezone if needed." + (gmailConnected?" Also summarize my latest 5 unread emails.":"")
    : "Use Kanect to summarize my latest 5 unread emails. Include the sender, subject, and anything I need to do.";

  function refreshStatus(signal?:AbortSignal){
    const request=++statusRequest.current;
    return fetch("/api/ai-connections/status",{cache:"no-store",credentials:"same-origin",signal})
      .then(async response=>{if(!response.ok)throw new Error("Status unavailable");return response.json() as Promise<SetupStatus>;})
      .then(value=>{if(!signal?.aborted&&request===statusRequest.current){setStatus(value);setStatusError(false);}})
      .catch(()=>{if(!signal?.aborted&&request===statusRequest.current)setStatusError(true);})
      .finally(()=>{if(!signal?.aborted&&request===statusRequest.current)setChecking(false);});
  }
  useEffect(()=>{
    const controller=new AbortController();void refreshStatus(controller.signal);
    return()=>controller.abort();
  },[params]);
  useEffect(()=>{
    const controller=new AbortController();
    const check=()=>{if(document.visibilityState==="visible")void refreshStatus(controller.signal);};
    window.addEventListener("focus",check);document.addEventListener("visibilitychange",check);
    const timer=opened&&!approved?window.setInterval(check,8000):undefined;
    return()=>{controller.abort();window.removeEventListener("focus",check);document.removeEventListener("visibilitychange",check);if(timer)window.clearInterval(timer);};
  },[opened,approved]);
  function go(value:number){setStep(value);setCopyError("");setManualCopy(null);requestAnimationFrame(()=>heading.current?.focus());}
  function choose(value:ProviderId){setSelected(value);setOpened(false);setCopied("");setAppCheck("idle");}
  async function copy(text:string,label:string){try{await navigator.clipboard.writeText(text);setCopied(label);setCopyError("");setManualCopy(null);}catch{setCopyError("Copy is unavailable in this browser. Select the text below and copy it manually.");setManualCopy({text,label});}}
  async function checkApps(){
    setAppCheck("checking");
    setAppError("");
    async function verify(operation:string, field:string, label:string){
      const response=await fetch("/api/mcp",{
        method:"POST",credentials:"same-origin",cache:"no-store",
        headers:{"Content-Type":"application/json",Accept:"application/json, text/event-stream"},
        body:JSON.stringify({jsonrpc:"2.0",id:crypto.randomUUID(),method:"tools/call",params:{
          name:"kanect_read",arguments:{operation,input:{}}
        }})
      });
      if(!response.ok) throw new Error("Could not reach Kanect. Please try again.");
      const data=await response.json();
      if(data.error||data.result?.isError||!Array.isArray(JSON.parse(data.result?.content?.[0]?.text??"{}")[field]))
        throw new Error(label+" needs attention. Check its connection in Kanect.");
    }
    try{
      if(gmailConnected) await verify("list_labels","labels","Gmail");
      if(calendarConnected) await verify("list_calendars","calendars","Google Calendar");
      setAppCheck("ok");
    }catch(error){
      setAppCheck("error");
      setAppError(error instanceof Error?error.message:"Could not check your apps.");
    }
  }
  return <div className="ai-setup"><div className="ai-workspace-header">{header}</div><div className="ai-shell">

    <div className="ai-intro"><span className="ai-eyebrow"><Sparkles size={13}/>YOUR APPS, A LITTLE MORE HELPFUL</span><h1>Connect your favorite AI<span>.</span></h1><p>Choose your AI once, allow access, and use Gmail and Calendar together.</p></div>
    {notice&&<div className="ai-notice" role="status"><span>{notice}</span><button onClick={()=>setNoticeDismissed(true)} aria-label="Dismiss message"><X size={15}/></button></div>}
    {approved&&<p className="ai-choice-note">Keep your existing Kanect connection. New supported apps are available through automatic sharing. If ChatGPT only shows Gmail, open Plugins → Kanect → Settings, refresh tools once and start a new chat.</p>}
    <ol className="ai-stepper" aria-label="Setup progress">{["Choose your AI","Connect Kanect","Try your first message"].map((label,index)=><li key={label} aria-current={step===index?"step":undefined} className={step>index?"is-complete":step===index?"is-current":""}><span>{step>index?<Check size={14}/>:index+1}</span><strong>{label}</strong></li>)}</ol>
    <div className="ai-layout"><main className="ai-panel">
      <div className="ai-panel-heading"><span className="ai-step-label">STEP {step+1} OF 3</span><h2 ref={heading} tabIndex={-1}>{step===0?"Which AI do you use?":step===1?`Let’s connect ${current?.name??"your AI"}.`:"Give it a little test."}</h2><p>{step===0?"Pick one to get started. You can connect the others later.":step===1?"Keep this tab open. We’ll check your connection when you come back.":"Your first question is ready. Just copy, select Kanect, and send."}</p></div>
      {step===0&&<><div className="ai-provider-grid" role="group" aria-label="Choose your AI">{providerIds.map(id=><button key={id} className={`ai-provider ${selected===id?"is-selected":""}`} aria-pressed={selected===id} onClick={()=>choose(id)}><span className={`ai-provider-mark ${id}`}><Image src={providers[id].icon} alt="" width={28} height={28} unoptimized loading="eager"/></span><span className="ai-provider-check">{selected===id?<Check size={13}/>:null}</span><strong>{providers[id].name}</strong><span>{providers[id].tagline}</span>{status?.connections.some(item=>item.provider===id)&&<small><CheckCircle2 size={11}/>Already connected</small>}</button>)}</div><div className="ai-choice-note"><LockKeyhole size={14}/><span>Your choice doesn’t share any mail. You’ll approve access yourself.</span></div><div className="ai-bottom-actions"><span>One choice. No API keys.</span><button className="ai-primary" disabled={!selected} onClick={()=>go(approved&&ready?2:1)}>Continue{current?` with ${current.name}`:""}<ArrowRight size={15}/></button></div></>}
      {step===1&&current&&<>
        {!checking&&!ready&&!statusError&&<div className="ai-prerequisite"><Mail size={20}/><div><h3>{!status?.signedIn?"First, sign in to Kanect.":"Connect an app first."}</h3><p>{!status?.signedIn?"This keeps your email and AI connection together.":"Choose Gmail or Google Calendar on your dashboard."}</p><a href={!status?.signedIn?`/login?return_to=${encodeURIComponent(setupReturn)}`:"/dashboard"} className="ai-small-button">{!status?.signedIn?"Sign in with Google":"Choose an app"}<ArrowUpRight size={13}/></a></div></div>}
        {!publicUrl&&<div className="ai-local-note" role="status"><Globe size={16}/><p>This is a local preview. Use your live Kanect website to connect an AI app.</p></div>}
        {approved?<div className="ai-approved" role="status"><span><Check size={24}/></span><h3>{current.name} access is approved.</h3><p>{ready?"Your connection is ready for a first message.":"Connect an app on your dashboard first."}</p><button className="ai-primary" disabled={!ready} onClick={()=>go(2)}>Try your first message<ArrowRight size={15}/></button></div>:<div className="ai-instructions">
          <div className="ai-instruction"><span className="ai-instruction-number">1</span><div><h3>Copy your connection link</h3><p>You’ll paste this once in {current.name}.</p><div className="ai-url-box"><input aria-label="Your AI connection URL" readOnly value={connectionUrl} onFocus={e=>e.target.select()}/><button disabled={!ready||!publicUrl} onClick={()=>copy(connectionUrl,"link")}><Copy size={14}/>{copied==="link"?"Copied!":"Copy link"}</button></div></div></div>
          <div className="ai-instruction"><span className="ai-instruction-number">2</span><div><h3>{current.addTitle}</h3><p>{current.addText}</p><div className="ai-form-preview"><div><span>Name</span><strong>Kanect</strong><button onClick={()=>copy("Kanect","name")} aria-label="Copy app name">{copied==="name"?<Check size={13}/>:<Copy size={13}/>}</button></div><div><span>Server URL</span><strong>Your copied connection link</strong></div></div><p className="ai-inline-hint">If asked how to sign in, choose <strong>OAuth</strong>. The connection details are discovered automatically.</p><a className={`ai-primary ${!ready||!publicUrl?"is-disabled":""}`} aria-disabled={!ready||!publicUrl} href={ready&&publicUrl?current.openUrl:undefined} target="_blank" rel="noreferrer" onClick={()=>{if(ready&&publicUrl)setOpened(true);}}>Open {current.name}<ExternalLink size={14}/></a><p className="ai-tab-hint">Opens the official {current.name} website in a new tab. It won’t install automatically.</p></div></div>
          <div className="ai-instruction"><span className="ai-instruction-number">3</span><div><h3>Approve access to your apps</h3><p>{current.finishText}</p><div className={`ai-waiting ${opened?"is-waiting":""}`} role="status">{opened?<LoaderCircle size={15} className="ai-spin"/>:<ShieldCheck size={15}/>}<span>{opened?"Waiting for you to finish the permission screen…":"You decide when to allow access."}</span></div><button className="ai-text-button" onClick={()=>{setChecking(true);void refreshStatus();}} disabled={checking}><RefreshCw size={13}/>{checking?"Checking…":"I’ve allowed access — check again"}</button></div></div>
        </div>}
        {statusError&&<p className="ai-error" role="alert">We couldn’t check your connection. Please try Check again.</p>}
        <details className="ai-help"><summary><HelpCircle size={15}/>Need a little help?<ChevronDown size={14}/></summary><div><p>{current.help}</p><p>If no permission window opens, check your browser’s blocked-popup icon and try connecting again inside {current.name}. If you see no setup option, your AI account may not support custom connections.</p><a href={current.docsUrl} target="_blank" rel="noreferrer">Official {current.name} setup guide<ArrowUpRight size={12}/></a><p>Do not paste a Google secret, Supabase key, or encryption key into your AI app.</p></div></details><div className="ai-bottom-actions"><button className="ai-text-button" onClick={()=>go(0)}><ArrowLeft size={14}/>Choose a different AI</button>{approved&&<button className="ai-text-button" disabled={!ready} onClick={()=>go(2)}>Next<ArrowRight size={14}/></button>}</div>
      </>}
      {step===2&&current&&<>
        {!approved||!ready?<div className="ai-prerequisite"><ShieldCheck size={21}/><div><h3>Finish your connection first.</h3><p>We’ll confirm access before you try a question.</p><button className="ai-small-button" onClick={()=>go(1)}>Back to connection</button></div></div>:<>
          <div className="ai-ready-badge"><CheckCircle2 size={15}/>{current.name} access approved</div><div className="ai-prompt"><span>YOUR FIRST MESSAGE</span><p>{prompt}</p><button className="ai-primary" onClick={()=>copy(prompt,"prompt")}>{copied==="prompt"?<Check size={15}/>:<Copy size={15}/>} {copied==="prompt"?"Message copied":"Copy first message"}</button></div>
          <div className="ai-chat-reminder"><span className={`ai-provider-mark small ${selected}`}><Image src={current.icon} alt="" width={24} height={24} unoptimized loading="eager"/></span><div><strong>Select Kanect in your chat</strong><p>{current.chatText}</p><a href={selected==="chatgpt"?"https://chatgpt.com/":selected==="gemini"?"https://gemini.google.com/":"https://claude.ai/"} target="_blank" rel="noreferrer">Open {current.name}<ArrowUpRight size={13}/></a></div></div>
          <div className="ai-gmail-test"><div><strong>Check your connected apps</strong><p>This tests Kanect directly. Send the message above to verify your AI can use the same tools.</p></div><button className="ai-small-button" disabled={appCheck==="checking"||!ready} onClick={checkApps}>{appCheck==="checking"?<LoaderCircle size={14} className="ai-spin"/>:<RefreshCw size={14}/>}Test connected apps</button></div>{appCheck==="ok"&&<p className="ai-test-ok" role="status"><CheckCircle2 size={15}/>Your connected apps are responding. Now try your message in {current.name}.</p>}{appCheck==="error"&&<p className="ai-error" role="alert">{appError} <Link href="/dashboard">Open account</Link></p>}
          <div className="ai-more-prompts"><strong>Then try something like…</strong><span>“Find the latest email from GitHub.”</span><span>“Check my spam folder for important mail.”</span><span>“Show today’s emails in my timezone.”</span></div>
        </>}<div className="ai-bottom-actions"><button className="ai-text-button" onClick={()=>go(1)}><ArrowLeft size={14}/>Back to connection</button><Link href="/gmail" className="ai-text-button">Open your inbox<ArrowUpRight size={14}/></Link></div>
      </>}
      {copyError&&<div className="ai-copy-fallback" role="status"><p>{copyError}</p>{manualCopy&&<textarea aria-label={`Copy ${manualCopy.label} manually`} readOnly value={manualCopy.text} onFocus={e=>e.target.select()}/>}</div>}
    </main><aside className="ai-sidebar">{approved&&status?.calendar==="connected"&&!status.connections.some(item=>item.provider===selected&&item.canCalendar)&&<p className="ai-muted">Your connected apps are shared automatically. Refresh your AI app tools if Calendar is missing, and keep the same Kanect connection.</p>}<div className="ai-status-card"><span className="ai-sidebar-caption">YOUR CONNECTION</span><h3>Your connections</h3>{checking&&!status?<p className="ai-muted"><LoaderCircle size={14} className="ai-spin"/>Checking your account…</p>:<>
      <div className="ai-status-row"><span className={status?.signedIn?"ai-check-dot":"ai-neutral-dot"}>{status?.signedIn?<Check size={11}/>:"1"}</span><div><strong>Kanect account</strong><p>{status?.signedIn?status.email:"Sign in to get started"}</p></div></div>
      <div className="ai-status-row"><span className={gmailConnected?"ai-check-dot":"ai-neutral-dot"}>{gmailConnected?<Check size={11}/>:"2"}</span><div><strong>Gmail</strong><p>{gmailConnected?"Connected":status?.gmail==="reconnect"?"Reconnect needed":"Not connected yet"}</p></div></div>
      {status?.calendar&&<div className="ai-status-row"><span className={status.calendar==="connected"?"ai-check-dot":"ai-neutral-dot"}>{status.calendar==="connected"?<Check size={11}/>:"4"}</span><div><strong>Google Calendar</strong><p>{status.calendar==="connected"?"Connected":"Not connected yet"}</p></div></div>}
      {connectedAIs.map(ai=><div key={ai.key} className="ai-status-row" aria-label={ai.name+" connection"}><span className="ai-check-dot"><Check size={11}/></span><div><strong>{ai.name}</strong><p>{aiStatusUnavailable?"Last known connected":"Connected"}</p></div></div>)}
      {((selected&&!approved)||!connectedAIs.length)&&<div className="ai-status-row" aria-label={(current?.name??"AI")+" connection"}><span className="ai-neutral-dot"><Sparkles size={11}/></span><div><strong>{current?.name??"Your AI"}</strong><p>{aiStatusUnavailable?"Status unavailable":opened?"Permission pending":selected?"Not connected yet":"No AI connected yet"}</p></div></div>}
    </>}{statusError&&<p className="ai-error" role="alert">Status unavailable. <button onClick={()=>void refreshStatus()}>Try again</button></p>}{status&&!status.available&&<p className="ai-muted">AI status is temporarily unavailable. Try again shortly.</p>}<button className="ai-text-button" disabled={checking} onClick={()=>{setChecking(true);void refreshStatus();}}><RefreshCw size={12}/>Refresh status</button></div>{approved&&gmailConnected&&!status?.connections.some(item=>item.provider===selected&&item.canAct)&&<p className="ai-muted">To send or change mail directly in chat, reconnect this AI and choose Allow email actions. If scopes are entered manually, use gmail:read gmail:actions gmail:delete calendar:read apps:read.</p>}</aside></div>

  </div></div>;
}
