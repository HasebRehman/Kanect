"use client";
import { useEffect, useRef, type ReactNode } from "react";

export function EmailModal({children,onClose}:{children:ReactNode;onClose:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current;
    const previous=document.body.style.overflow;
    document.body.style.overflow="hidden";
    dialog?.showModal();
    return()=>{dialog?.close();document.body.style.overflow=previous;};
  },[]);
  return <dialog ref={ref} className="mail-email-modal" aria-label="Email" onCancel={event=>{event.preventDefault();onClose();}} onClick={event=>{
    if(event.target!==event.currentTarget)return;
    const rect=event.currentTarget.getBoundingClientRect();
    if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)onClose();
  }}>{children}</dialog>;
}
