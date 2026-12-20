"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
type Attachment = {part_id:string;name:string;mime_type:string;size:number;url:string};
type RichMessage = {html_document:string|null;attachments:Attachment[]};
function PlainText({text}:{text:string}) {
  return <div className="mail-email-body">{text.split(/(https?:\/\/[^\s<>]+|mailto:[^\s<>]+)/g).map((part,index)=>/^(https?:\/\/|mailto:)/.test(part)?<a key={index} href={part} target="_blank" rel="noopener noreferrer">{part}</a>:part)}</div>;
}
export function EmailContent({id,text,draft=false}:{id:string;text:string;draft?:boolean}) {
  const [rich,setRich]=useState<RichMessage|null>(null);
  const [failed,setFailed]=useState(false);
  const [retry,setRetry]=useState(0);
  const [frameReady,setFrameReady]=useState(false);
  useEffect(()=>{
    if(draft)return;
    const controller=new AbortController();const blobs:string[]=[];
    void (async()=>{
      try {
        const response=await fetch(`/api/gmail/message?message_id=${encodeURIComponent(id)}`,{credentials:"same-origin",cache:"no-store",signal:controller.signal});
        if(!response.ok)throw Error("Email view unavailable");
        const data:RichMessage=await response.json();
        if(data.html_document){
          for(const file of data.attachments){
            const inlineUrl=`${file.url}&inline=1`;
            // Only resolve inline images actually referenced by this email.
            if(!/^image\/(png|jpeg|gif|webp|avif)$/i.test(file.mime_type)||!data.html_document.includes(inlineUrl.replaceAll("&","&amp;")))continue;
            const image=await fetch(inlineUrl,{credentials:"same-origin",signal:controller.signal});
            if(!image.ok)continue;
            const blob=URL.createObjectURL(await image.blob());blobs.push(blob);
            data.html_document=data.html_document.replaceAll(inlineUrl.replaceAll("&","&amp;"),blob);
          }
        }
        if(!controller.signal.aborted)setRich(data);
      }catch{if(!controller.signal.aborted)setFailed(true);}
    })();
    return()=>{controller.abort();blobs.forEach(url=>URL.revokeObjectURL(url));};
  },[id,draft,retry]);
  return <div className="mail-rich-content">
    {!draft&&!failed&&(!rich||(rich.html_document&&!frameReady))&&<div className="mail-reading" role="status">Loading original email…</div>}
    {rich?.html_document?<iframe title="Original email" className="mail-html-frame" style={!frameReady?{visibility:"hidden",height:0,minHeight:0}:undefined} onLoad={()=>setFrameReady(true)} srcDoc={rich.html_document} sandbox="allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer"/>:(draft||rich)&&<PlainText text={text}/>}
    {failed&&<p className="mail-body-note" role="alert">The email could not load. <button onClick={()=>{setFailed(false);setRetry(value=>value+1);}}>Try again</button></p>}
    {!!rich?.attachments.length&&(!rich.html_document||frameReady)&&<section className="mail-attachments" aria-label="Attachments"><h3>Attachments</h3>{rich.attachments.map(file=><a key={file.part_id} href={file.url} target="_blank" rel="noopener noreferrer">{/^image\/(png|jpeg|gif|webp|avif)$/i.test(file.mime_type)&&<Image className="mail-attachment-image" src={`${file.url}&inline=1`} alt={file.name} width={240} height={140} unoptimized/>}<span>{file.name}</span><small>{file.size<1024?`${file.size} B`:`${Math.ceil(file.size/1024)} KB`} · Download</small></a>)}</section>}
  </div>;
}
