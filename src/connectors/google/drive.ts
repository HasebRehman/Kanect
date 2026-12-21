import {drive, type drive_v3} from "googleapis/build/src/apis/drive/index.js";
import {driveList,driveRead,driveWrite,driveQuery,DriveError} from "./drive-core.ts";
import {Readable} from "node:stream";
import type {z} from "zod";
export const driveFields="id,name,description,starred,mimeType,parents,trashed,version,size,modifiedTime,webViewLink,capabilities,shortcutDetails,owners(displayName,emailAddress),driveId";
export const permissionFields="id,type,role,emailAddress,domain,displayName,allowFileDiscovery,permissionDetails";
export const commentFields="id,content,resolved,modifiedTime,author(displayName,me),deleted";
const native=(mime?:string|null)=>mime?.startsWith("application/vnd.google-apps.");
export async function readStream(stream:Readable,maxBytes=200000){
 const chunks:Buffer[]=[];let size=0;
 for await(const chunk of stream){const data=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);size+=data.length;if(size>maxBytes){stream.destroy();throw new DriveError("File exceeds the supported chat size.");}chunks.push(data);}
 return Buffer.concat(chunks);
}
export function driveReader(api:drive_v3.Drive){return {
 async list(value:unknown){const i=driveList.parse(value);const{data}=await api.files.list({q:i.query,pageToken:i.page_token,pageSize:i.page_size,orderBy:i.order_by,fields:`nextPageToken,incompleteSearch,files(${driveFields})`,supportsAllDrives:true,includeItemsFromAllDrives:true,...(i.drive_id?{corpora:"drive",driveId:i.drive_id}:{})});return {files:data.files??[],next_page_token:data.nextPageToken??null,incomplete_search:data.incompleteSearch??false,fetched_at:new Date().toISOString()};},
 async read(value:unknown){const i=driveRead.parse(value);const{data:file}=await api.files.get({fileId:i.file_id,fields:driveFields,supportsAllDrives:true});if(!i.content)return file;
 const exportMime=file.mimeType==="application/vnd.google-apps.document"?"text/plain":file.mimeType==="application/vnd.google-apps.spreadsheet"?"text/csv":file.mimeType==="application/vnd.google-apps.presentation"?"text/plain":undefined;
 if(!exportMime&&!file.mimeType?.startsWith("text/")&&!["application/json","application/xml"].includes(file.mimeType??""))return {file,content_available:false,reason:"Use download to retrieve the original binary file. PDF/image extraction is not implemented."};
 if(Number(file.size??0)>200000)throw new DriveError("File too large for chat text. Use download instead.");
 if(file.capabilities?.canDownload===false)throw new DriveError("The file owner does not allow downloads.");
 const response=exportMime?await api.files.export({fileId:i.file_id,mimeType:exportMime},{responseType:"stream",timeout:20000}):await api.files.get({fileId:i.file_id,alt:"media",supportsAllDrives:true},{responseType:"stream",timeout:20000});
 const body=(await readStream(response.data)).toString("utf8");return {file,text:body.slice(0,50000),truncated:body.length>50000,...(exportMime==="text/csv"?{note:"CSV export contains the first sheet only. This is not the entire workbook."}:{})};
 }
};}
export async function driveQueryRead(api:drive_v3.Drive,value:unknown){
 const i=driveQuery.parse(value);
 switch(i.operation){
 case "storage":return (await api.about.get({fields:"user(displayName,emailAddress),storageQuota,exportFormats,importFormats,maxUploadSize"})).data;
 case "shared_drives":{const{data}=await api.drives.list({pageSize:i.page_size,pageToken:i.page_token,fields:"nextPageToken,drives(id,name,capabilities,restrictions)"});return {...data,next_page_token:data.nextPageToken??null};}
 case "permissions":{const{data}=await api.permissions.list({fileId:i.file_id,pageSize:i.page_size,pageToken:i.page_token,supportsAllDrives:true,fields:`nextPageToken,permissions(${permissionFields})`});return {permissions:data.permissions??[],next_page_token:data.nextPageToken??null};}
 case "comments":{const{data}=await api.comments.list({fileId:i.file_id,pageSize:i.page_size,pageToken:i.page_token,fields:`nextPageToken,comments(${commentFields})`});return {comments:data.comments??[],next_page_token:data.nextPageToken??null};}
 case "replies":{const{data}=await api.replies.list({fileId:i.file_id,commentId:i.comment_id,pageSize:i.page_size,pageToken:i.page_token,fields:"nextPageToken,replies(id,content,action,author(displayName,me),modifiedTime,deleted)"});return {replies:data.replies??[],next_page_token:data.nextPageToken??null};}
 case "revisions":{const{data}=await api.revisions.list({fileId:i.file_id,pageSize:i.page_size,pageToken:i.page_token,fields:"nextPageToken,revisions(id,mimeType,modifiedTime,keepForever,size,lastModifyingUser(displayName))"});return {revisions:data.revisions??[],next_page_token:data.nextPageToken??null,note:"Google may omit older revisions. Native Google Docs/Sheets/Slides revisions cannot be deleted through Drive API."};}
 default:throw new DriveError("Download requires the authenticated transfer service.");
 }
}
export async function driveSnapshot(api:drive_v3.Drive,i:z.infer<typeof driveWrite>){
 if("permission_id" in i){const{data}=await api.permissions.get({fileId:i.file_id,permissionId:i.permission_id,supportsAllDrives:true,fields:permissionFields});if(data.role==="owner")throw new DriveError("Ownership changes are not supported.");if(data.permissionDetails?.some(d=>d.inherited))throw new DriveError("Inherited access must be managed on its parent.");return data;}
 if("reply_id" in i){const{data}=await api.replies.get({fileId:i.file_id,commentId:i.comment_id,replyId:i.reply_id,fields:"id,content,modifiedTime,author(me)"});if(!data.author?.me)throw new DriveError("You can only modify your own replies.");return data;}
 if("comment_id" in i){const{data}=await api.comments.get({fileId:i.file_id,commentId:i.comment_id,fields:commentFields});if(["update_comment","delete_comment"].includes(i.action)&&!data.author?.me)throw new DriveError("You can only edit or delete your own comments.");return data;}
 if("revision_id" in i)return (await api.revisions.get({fileId:i.file_id,revisionId:i.revision_id,fields:"id,mimeType,modifiedTime,keepForever,size"})).data;
 return null;
}
export async function applyDriveWrite(api:drive_v3.Drive,value:unknown,current?:drive_v3.Schema$File){
 const i=driveWrite.parse(value);const common={supportsAllDrives:true,fields:driveFields};
 const parents="parent_id" in i&&i.parent_id?[i.parent_id]:undefined;
 switch(i.action){
 case "create_folder":case "create_text":case "create_document":return (await api.files.create({...common,requestBody:{name:i.name,mimeType:i.action==="create_folder"?"application/vnd.google-apps.folder":i.action==="create_document"?"application/vnd.google-apps.document":"text/plain",parents},...("text" in i?{media:{mimeType:"text/plain",body:Readable.from([i.text])}}:{})})).data;
 case "upload":return(await api.files.create({...common,requestBody:{name:i.name,mimeType:i.mime_type,parents},media:{mimeType:i.mime_type,body:Readable.from([Buffer.from(i.data_base64,"base64")])}})).data;
 case "create_shortcut":return(await api.files.create({...common,requestBody:{name:i.name,mimeType:"application/vnd.google-apps.shortcut",parents,shortcutDetails:{targetId:i.target_id}}})).data;
 case "copy":return(await api.files.copy({...common,fileId:i.file_id,requestBody:{name:i.name,parents}})).data;
 case "permanent_delete":if(!current?.trashed||current.mimeType==="application/vnd.google-apps.folder")throw new DriveError("Permanent deletion requires one already trashed file, not a folder.");await api.files.delete({fileId:i.file_id,supportsAllDrives:true});return {deleted:true};
 case "update_text":case "replace_file":if(native(current?.mimeType))throw new DriveError("Native document content editing needs the Docs/Sheets/Slides APIs. Create a new document instead.");if(i.action==="update_text"&&!current?.mimeType?.startsWith("text/")&&!["application/json","application/xml"].includes(current?.mimeType??""))throw new DriveError("Use replace_file for binary content.");return(await api.files.update({...common,fileId:i.file_id,media:{mimeType:i.action==="update_text"?current?.mimeType??"text/plain":i.mime_type,body:Readable.from([i.action==="update_text"?Buffer.from(i.text):Buffer.from(i.data_base64,"base64")])}})).data;
 case "update_metadata":return(await api.files.update({...common,fileId:i.file_id,requestBody:{name:i.name,description:i.description,starred:i.starred}})).data;
 case "share":{const p=i.permission;return(await api.permissions.create({fileId:i.file_id,supportsAllDrives:true,fields:permissionFields,...(["user","group"].includes(p.type)?{sendNotificationEmail:p.notify}:{}),requestBody:{type:p.type,role:p.role,emailAddress:p.email,domain:p.domain,...(["anyone","domain"].includes(p.type)?{allowFileDiscovery:false}:{})}})).data;}
 case "update_permission":return(await api.permissions.update({fileId:i.file_id,permissionId:i.permission_id,supportsAllDrives:true,fields:permissionFields,requestBody:{role:i.role}})).data;
 case "remove_permission":await api.permissions.delete({fileId:i.file_id,permissionId:i.permission_id,supportsAllDrives:true});return {removed:true};
 case "create_comment":return(await api.comments.create({fileId:i.file_id,fields:commentFields,requestBody:{content:i.text}})).data;
 case "update_comment":return(await api.comments.update({fileId:i.file_id,commentId:i.comment_id,fields:commentFields,requestBody:{content:i.text}})).data;
 case "delete_comment":await api.comments.delete({fileId:i.file_id,commentId:i.comment_id});return {deleted:true};
 case "reply_comment":case "resolve_comment":return(await api.replies.create({fileId:i.file_id,commentId:i.comment_id,fields:"id,content,action",requestBody:i.action==="reply_comment"?{content:i.text}:{action:i.resolved?"resolve":"reopen",content:i.resolved?"Resolved":"Reopened"}})).data;
 case "update_reply":return(await api.replies.update({fileId:i.file_id,commentId:i.comment_id,replyId:i.reply_id,fields:"id,content",requestBody:{content:i.text}})).data;
 case "delete_reply":await api.replies.delete({fileId:i.file_id,commentId:i.comment_id,replyId:i.reply_id});return {deleted:true};
 case "keep_revision":case "delete_revision":if(native(current?.mimeType))throw new DriveError("Only binary file revisions support these actions.");if(i.action==="keep_revision")return(await api.revisions.update({fileId:i.file_id,revisionId:i.revision_id,fields:"id,keepForever",requestBody:{keepForever:i.keep_forever}})).data;await api.revisions.delete({fileId:i.file_id,revisionId:i.revision_id});return {deleted:true};
 default:return(await api.files.update({...common,fileId:i.file_id,requestBody:i.action==="rename"?{name:i.name}:i.action==="trash"?{trashed:true}:i.action==="restore"?{trashed:false}:{},...(i.action==="move"?{addParents:i.parent_id,removeParents:current?.parents?.filter(id=>id!==i.parent_id).join(",")}:{} )})).data;
 }
}
export {drive};
