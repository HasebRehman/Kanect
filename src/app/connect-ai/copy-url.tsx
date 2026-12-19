"use client";
import { useState } from "react";
export function CopyUrl({url}:{url:string}) {
  const [copied,setCopied]=useState(false);
  const [error,setError]=useState(false);
  return <div><div className="flex flex-wrap gap-3"><input aria-label="Your AI connection URL" readOnly value={url} className="min-w-0 flex-1 rounded-lg border bg-slate-50 px-4 py-3 font-mono text-xs" onFocus={e=>e.target.select()} /><button onClick={async()=>{try{await navigator.clipboard.writeText(url);setCopied(true);setError(false);}catch{setError(true);}}} className="rounded-lg bg-emerald-700 px-5 py-3 text-sm font-medium text-white">{copied?"Copied":"Copy URL"}</button></div>{error&&<p role="status" className="mt-2 text-xs">Select the URL and copy it manually.</p>}</div>;
}
