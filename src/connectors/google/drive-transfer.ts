import {adminClient} from "@/lib/supabase/admin";
import "server-only";
import {encryptToken,decryptToken} from "@/lib/token-crypto";
import {getAppOrigin} from "@/lib/supabase/env";
import {driveQuery,DriveError} from "./drive-core";
import {getDriveClient} from "./tokens";
import {drive,driveFields,driveQueryRead,readStream} from "./drive";
import {z} from "zod";
const ticketSchema=z.object({file_id:z.string(),export_mime_type:z.string().optional(),revision_id:z.string().optional(),expires:z.number(),client_id:z.string()});
export async function queryDrive(userId:string,clientId:string,value:unknown){
 const i=driveQuery.parse(value);const api=drive({version:"v3",auth:await getDriveClient(userId)});
 if(i.operation!=="download")return driveQueryRead(api,i);
 const {data:file}=await api.files.get({fileId:i.file_id,fields:driveFields,supportsAllDrives:true});
 if(file.capabilities?.canDownload===false)throw new DriveError("The file owner disallows downloads.");
 if(file.mimeType==="application/vnd.google-apps.folder")throw new DriveError("Download individual files. Folder archives are not supported.");
 const isNative=file.mimeType?.startsWith("application/vnd.google-apps.");
 if(isNative&&!i.export_mime_type)throw new DriveError("Choose an export MIME type for Google documents.");
 if(i.revision_id&&(isNative||i.export_mime_type))throw new DriveError("Revision downloads support retained binary revisions only.");
 if(i.export_mime_type){const {data}=await api.about.get({fields:"exportFormats"});if(!data.exportFormats?.[file.mimeType??""]?.includes(i.export_mime_type))throw new DriveError("This export format is not available for this document type.");}
 if(!i.export_mime_type&&Number(file.size??0)>4*1024*1024&&!i.revision_id)throw new DriveError("Download limit is 4 MiB. Open this file in Drive for larger transfers.");
 const expires=Date.now()+5*60000;
 const ticket=encryptToken(JSON.stringify({file_id:i.file_id,export_mime_type:i.export_mime_type,revision_id:i.revision_id,expires,client_id:clientId}),userId);
 const url=new URL("/api/drive/download",getAppOrigin());url.searchParams.set("user",userId);url.searchParams.set("ticket",ticket);
 return {name:file.name,mime_type:i.export_mime_type??file.mimeType,download_url:url.toString(),expires_at:new Date(expires).toISOString(),note:"Private five-minute download link. Anyone receiving this link can download this file until expiry. Client support for downloadable attachments varies."};
}
export async function downloadDrive(userId:string,ticket:string){
 const i=ticketSchema.parse(JSON.parse(decryptToken(ticket,userId)));if(i.expires<Date.now())throw new DriveError("Download link expired.");
 const{data:grants,error}=await adminClient().from("mcp_grants").select("id").eq("user_id",userId).eq("client_id",i.client_id).eq("resource",`${getAppOrigin()}/api/mcp`).is("revoked_at",null).gt("expires_at",new Date().toISOString()).limit(1);if(error||!grants?.length)throw new DriveError("Authorization expired.");
 const api=drive({version:"v3",auth:await getDriveClient(userId)});
 const {data:file}=await api.files.get({fileId:i.file_id,fields:driveFields,supportsAllDrives:true});if(file.capabilities?.canDownload===false)throw new DriveError("Download unavailable.");
 const response=i.export_mime_type?await api.files.export({fileId:i.file_id,mimeType:i.export_mime_type},{responseType:"stream",timeout:20000}):i.revision_id?await api.revisions.get({fileId:i.file_id,revisionId:i.revision_id,alt:"media"},{responseType:"stream",timeout:20000}):await api.files.get({fileId:i.file_id,alt:"media",supportsAllDrives:true},{responseType:"stream",timeout:20000});
 const bytes=await readStream(response.data,4*1024*1024);
 const extensions:Record<string,string>={"application/pdf":".pdf","text/plain":".txt","text/csv":".csv","application/zip":".zip","image/png":".png","image/jpeg":".jpg","image/svg+xml":".svg","application/vnd.openxmlformats-officedocument.wordprocessingml.document":".docx","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":".xlsx","application/vnd.openxmlformats-officedocument.presentationml.presentation":".pptx"};
 return {bytes,name:(file.name??"file")+(i.export_mime_type?extensions[i.export_mime_type]??"":""),mime:i.export_mime_type??file.mimeType??"application/octet-stream"};
}
