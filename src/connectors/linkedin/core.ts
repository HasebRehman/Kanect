import { z } from "zod";
export const linkedinInput = z.object({
 request_id:z.uuid(), operation:z.enum(["publish","update","delete","cancel"]),
 text:z.string().max(3000).default(""), link:z.url().refine(v=>new URL(v).protocol==="https:").optional(),
 target_id:z.uuid().optional(), scheduled_at:z.iso.datetime({offset:true}).optional(), timezone:z.string().min(1).max(100),
}).strict().superRefine((v,ctx)=>{
 try{new Intl.DateTimeFormat("en",{timeZone:v.timezone});}catch{ctx.addIssue({code:"custom",message:"Use a valid IANA timezone."});}
 if((v.operation==="publish"||v.operation==="update")&&!v.text.trim())ctx.addIssue({code:"custom",message:"Post text is required."});
 if(v.operation!=="publish"&&!v.target_id)ctx.addIssue({code:"custom",message:"target_id is required."});
 if(v.scheduled_at&&(v.operation!=="publish"||Date.parse(v.scheduled_at)<=Date.now()))ctx.addIssue({code:"custom",message:"Schedule must be a future publish time."});
 if(v.operation!=="publish"&&v.link)ctx.addIssue({code:"custom",message:"Only new posts support link attachments."});
});
export const linkedinExecute=z.object({action_id:z.uuid(),confirmed:z.literal(true)}).strict();
export const linkedinList=z.object({limit:z.number().int().min(1).max(50).default(20),before:z.iso.datetime({offset:true}).optional()}).strict();
