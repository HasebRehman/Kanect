import {z} from "zod";
export const driveScope = "https://www.googleapis.com/auth/drive";
export const driveId = z.string().regex(/^[a-zA-Z0-9_-]{1,256}$/);
const name=z.string().trim().min(1).max(255);
const text=z.string().max(50000);
export const binary=z.string().max(350000).regex(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/).refine(v=>Buffer.byteLength(v,"base64")<=262144,"Upload limit is 256 KiB");
const mime=z.string().regex(/^[a-zA-Z0-9!#$&^_.+-]+\/[a-zA-Z0-9!#$&^_.+-]+$/).max(120).refine(v=>!v.startsWith("application/vnd.google-apps."),"Use create_document for native documents");
export const driveList=z.object({query:z.string().max(1000).default("trashed = false"),page_token:z.string().max(2048).optional(),page_size:z.number().int().min(1).max(100).default(30),drive_id:driveId.optional(),order_by:z.enum(["name","modifiedTime desc","createdTime desc","folder,name"]).default("modifiedTime desc")}).strict();
export const driveRead=z.object({file_id:driveId,content:z.boolean().default(false)}).strict();
const request={request_id:z.uuid()};
const target={...request,file_id:driveId};
const permission=z.object({type:z.enum(["user","group","domain","anyone"]),role:z.enum(["reader","commenter","writer"]),email:z.email().max(254).optional(),domain:z.string().regex(/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/).max(253).optional(),notify:z.boolean().default(true)}).strict().superRefine((v,c)=>{
 if(["user","group"].includes(v.type)&&!v.email)c.addIssue({code:"custom",message:"Recipient email required"});
 if(v.type==="domain"&&!v.domain)c.addIssue({code:"custom",message:"Domain required"});
 if(!["user","group"].includes(v.type)&&v.email)c.addIssue({code:"custom",message:"Email not valid for this sharing type"});
 if(v.type!=="domain"&&v.domain)c.addIssue({code:"custom",message:"Domain only valid for domain sharing"});
});
export const driveWrite=z.discriminatedUnion("action",[
 z.object({...request,action:z.literal("create_folder"),name,parent_id:driveId.optional()}).strict(),
 z.object({...request,action:z.literal("create_text"),name,parent_id:driveId.optional(),text}).strict(),
 z.object({...request,action:z.literal("create_document"),name,parent_id:driveId.optional(),text}).strict(),
 z.object({...request,action:z.literal("upload"),name,parent_id:driveId.optional(),mime_type:mime,data_base64:binary}).strict(),
 z.object({...request,action:z.literal("create_shortcut"),name,parent_id:driveId.optional(),target_id:driveId}).strict(),
 z.object({...target,action:z.literal("rename"),name}).strict(),
 z.object({...target,action:z.literal("move"),parent_id:driveId}).strict(),
 z.object({...target,action:z.literal("copy"),name:name.optional(),parent_id:driveId.optional()}).strict(),
 z.object({...target,action:z.enum(["trash","restore","permanent_delete"])}).strict(),
 z.object({...target,action:z.literal("update_text"),text}).strict(),
 z.object({...target,action:z.literal("replace_file"),mime_type:mime,data_base64:binary}).strict(),
 z.object({...target,action:z.literal("update_metadata"),name:name.optional(),description:z.string().max(5000).optional(),starred:z.boolean().optional()}).strict().refine(v=>v.name!==undefined||v.description!==undefined||v.starred!==undefined,"At least one metadata change is required"),
 z.object({...target,action:z.literal("share"),permission}).strict(),
 z.object({...target,action:z.literal("update_permission"),permission_id:driveId,role:z.enum(["reader","commenter","writer"])}).strict(),
 z.object({...target,action:z.literal("remove_permission"),permission_id:driveId}).strict(),
 z.object({...target,action:z.literal("create_comment"),text:z.string().min(1).max(10000)}).strict(),
 z.object({...target,action:z.literal("update_comment"),comment_id:driveId,text:z.string().min(1).max(10000)}).strict(),
 z.object({...target,action:z.literal("delete_comment"),comment_id:driveId}).strict(),
 z.object({...target,action:z.literal("reply_comment"),comment_id:driveId,text:z.string().min(1).max(10000)}).strict(),
 z.object({...target,action:z.literal("resolve_comment"),comment_id:driveId,resolved:z.boolean()}).strict(),
 z.object({...target,action:z.literal("update_reply"),comment_id:driveId,reply_id:driveId,text:z.string().min(1).max(10000)}).strict(),
 z.object({...target,action:z.literal("delete_reply"),comment_id:driveId,reply_id:driveId}).strict(),
 z.object({...target,action:z.literal("keep_revision"),revision_id:driveId,keep_forever:z.boolean()}).strict(),
 z.object({...target,action:z.literal("delete_revision"),revision_id:driveId}).strict(),
]);
export const driveConfirm=z.object({action_id:z.uuid(),confirmed:z.literal(true)}).strict();
const page={page_token:z.string().max(2048).optional(),page_size:z.number().int().min(1).max(100).default(30)};
export const driveQuery=z.discriminatedUnion("operation",[
 z.object({operation:z.literal("storage")}).strict(),
 z.object({operation:z.literal("shared_drives"),...page}).strict(),
 z.object({operation:z.enum(["permissions","comments","revisions"]),file_id:driveId,...page}).strict(),
 z.object({operation:z.literal("replies"),file_id:driveId,comment_id:driveId,...page}).strict(),
 z.object({operation:z.literal("download"),file_id:driveId,export_mime_type:z.enum(["application/pdf","text/plain","text/csv","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","application/vnd.openxmlformats-officedocument.presentationml.presentation","application/zip","image/png","image/jpeg","image/svg+xml"]).optional(),revision_id:driveId.optional()}).strict(),
]);
export class DriveError extends Error {constructor(message:string){super(message);this.name="DriveError";}}

// MCP tools require an object schema; service validation uses the discriminated union above.
export const driveQueryTool=z.object({operation:z.enum(["storage","shared_drives","permissions","comments","revisions","replies","download"]),file_id:driveId.optional(),comment_id:driveId.optional(),page_token:z.string().max(2048).optional(),page_size:z.number().int().min(1).max(100).optional(),revision_id:driveId.optional(),export_mime_type:z.string().max(160).optional()}).strict().superRefine((value,ctx)=>{const result=driveQuery.safeParse(value);if(!result.success)ctx.addIssue({code:"custom",message:"Provide file_id for file operations; comment_id for replies. Export formats must be supported."});});
