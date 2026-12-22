import {z} from "zod";
export const workspaceServices=["docs","sheets","tasks","contacts"] as const;
export type WorkspaceService=typeof workspaceServices[number];
export const workspaceScopes={tasks:"https://www.googleapis.com/auth/tasks",contacts:"https://www.googleapis.com/auth/contacts"};
const id=z.string().regex(/^[a-zA-Z0-9_-]{1,256}$/), str=z.string().min(1).max(200),text=z.string().max(30000);
const contact=z.object({given_name:str.optional(),family_name:str.optional(),email:z.email().optional(),phone:z.string().max(50).optional(),organization:str.optional()}).strict().refine(v=>Object.values(v).some(Boolean),"At least one contact field required");
const cells=z.array(z.array(z.union([z.string().max(5000),z.number(),z.boolean()])).max(50)).max(200);
export const readSchemas={
 docs:{read:z.object({document_id:id}).strict()},
 sheets:{read:z.object({spreadsheet_id:id,range:z.string().min(1).max(200).optional()}).strict()},
 tasks:{lists:z.object({page_token:z.string().max(2048).optional()}).strict(),list:z.object({list_id:str.default("@default"),page_token:z.string().max(2048).optional(),show_completed:z.boolean().default(true)}).strict(),read:z.object({list_id:str,task_id:str}).strict()},
 contacts:{list:z.object({page_token:z.string().max(2048).optional()}).strict(),search:z.object({query:str}).strict(),read:z.object({resource_name:z.string().regex(/^people\/[a-zA-Z0-9_-]+$/)}).strict()}
};
export const writeSchemas={
 docs:{create:z.object({title:str,text:text.default("")}).strict(),append:z.object({document_id:id,text:text.min(1)}).strict(),replace_text:z.object({document_id:id,find:str,replacement:text,match_case:z.boolean().default(true)}).strict(),format_text:z.object({document_id:id,start:z.number().int().min(1),end:z.number().int().min(2),bold:z.boolean().optional(),italic:z.boolean().optional()}).strict().refine(v=>v.end>v.start&&(v.bold!==undefined||v.italic!==undefined),"Specify a valid range and bold/italic change")},
 sheets:{create:z.object({title:str}).strict(),write:z.object({spreadsheet_id:id,range:z.string().min(1).max(200),values:cells}).strict(),append:z.object({spreadsheet_id:id,range:z.string().min(1).max(200),values:cells}).strict(),clear:z.object({spreadsheet_id:id,range:z.string().min(1).max(200)}).strict(),add_sheet:z.object({spreadsheet_id:id,title:str}).strict(),delete_sheet:z.object({spreadsheet_id:id,sheet_id:z.number().int().min(0)}).strict(),format_cells:z.object({spreadsheet_id:id,sheet_id:z.number().int().min(0),start_row:z.number().int().min(0),end_row:z.number().int().min(1),start_column:z.number().int().min(0),end_column:z.number().int().min(1),bold:z.boolean()}).strict().refine(v=>v.end_row>v.start_row&&v.end_column>v.start_column,"Invalid cell range")},
 tasks:{create_list:z.object({title:str}).strict(),rename_list:z.object({list_id:str,title:str}).strict(),delete_list:z.object({list_id:str}).strict(),create:z.object({list_id:str.default("@default"),title:str,notes:text.optional(),due:z.iso.date().optional(),parent_id:str.optional()}).strict(),update:z.object({list_id:str,task_id:str,title:str.optional(),notes:text.optional(),due:z.iso.date().nullable().optional(),completed:z.boolean().optional()}).strict().refine(v=>v.title!==undefined||v.notes!==undefined||v.due!==undefined||v.completed!==undefined,"No changes"),delete:z.object({list_id:str,task_id:str}).strict(),move:z.object({list_id:str,task_id:str,parent_id:str.optional(),previous_id:str.optional()}).strict()},
 contacts:{create:contact,update:z.object({resource_name:z.string().regex(/^people\/[a-zA-Z0-9_-]+$/),fields:contact}).strict(),delete:z.object({resource_name:z.string().regex(/^people\/[a-zA-Z0-9_-]+$/)}).strict()}
};
export function schemaFor(service:WorkspaceService,operation:string,write=false):z.ZodType{
 const group=(write?writeSchemas:readSchemas)[service] as Record<string,z.ZodType>;const schema=Object.hasOwn(group,operation)?group[operation]:undefined;if(!schema)throw new WorkspaceError("Unsupported operation. Call kanect_discover for supported schemas.");return schema;
}
export const workspaceRead=z.object({service:z.enum(workspaceServices),operation:z.string().max(50),input:z.record(z.string(),z.unknown()).default({})}).strict();
export const workspaceWrite=workspaceRead.extend({request_id:z.uuid()}).strict();
export const workspaceConfirm=z.object({action_id:z.uuid(),confirmed:z.literal(true)}).strict();
export class WorkspaceError extends Error {constructor(message:string){super(message);this.name="WorkspaceError";}}
