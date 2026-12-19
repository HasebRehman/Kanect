import { createHash } from "node:crypto";
import { z } from "zod";
import { MailActionError, type MailActionPreview } from "../../connectors/google/mail-actions-core.ts";

export const chatConfirmInput = z.object({action_id:z.uuid(),preview_hash:z.string().regex(/^[a-f0-9]{64}$/),confirmed:z.literal(true).describe("True only after the user approves the exact prepared action. For sending first show recipient, subject and full body, then wait for a new user confirmation. For permanent deletion identify the exact trashed email, explain it cannot be restored, and wait for a new user confirmation.")}).strict();
export function previewHash(preview:MailActionPreview){return createHash("sha256").update(JSON.stringify(preview.action)).digest("hex");}
export function chatPreview(preview:MailActionPreview,canExecute:boolean,canPermanent=false){return {action_id:preview.id,status:preview.status,expires_at:preview.expires_at,preview:preview.action,preview_hash:previewHash(preview),can_execute:canExecute&&(preview.action.kind!=="permanent_delete"||canPermanent),confirmation_required:["send","reply","send_draft","permanent_delete"].includes(preview.action.kind),note:canExecute?(preview.action.kind==="permanent_delete"&&!canPermanent?"Reconnect this AI and explicitly approve permanent Trash deletion before proceeding.":"Show this exact preview in chat. For send/reply/send_draft or permanent_delete, wait for a new user confirmation before execute_email_action. Do not provide a website review link."):"This AI connection has read-only permission. Reconnect Kanect with email action access to execute in chat."};}
export async function confirmChatAction(input:z.infer<typeof chatConfirmInput>,allowed:boolean,service:{get:(id:string)=>Promise<MailActionPreview>;confirm:(id:string)=>Promise<MailActionPreview>},allowPermanent=false){
  const args=chatConfirmInput.parse(input);
  if(!allowed)throw new MailActionError("This AI connection is read-only. Reconnect Kanect and allow email actions before executing in chat.");
  const preview=await service.get(args.action_id);
  if(preview.action.kind==="permanent_delete"&&!allowPermanent)throw new MailActionError("This AI is not authorized for permanent deletion. Reconnect and explicitly approve permanent Trash deletion before continuing.");
  if(previewHash(preview)!==args.preview_hash)throw new MailActionError("The preview does not match this request. Prepare and review the exact action again.");
  const result=await service.confirm(args.action_id);
  return {action_id:result.id,status:result.status,kind:result.action.kind,note:result.status==="completed"?"Action completed successfully.":"Action has not been confirmed complete. Do not retry as a new send."};
}
