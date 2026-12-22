import {schemaFor,type WorkspaceService,WorkspaceError} from "./workspace-core.ts";
export type RequestFn=(service:WorkspaceService,path:string,method?:"GET"|"POST"|"PATCH"|"DELETE"|"PUT",data?:unknown,params?:Record<string,unknown>,etag?:string)=>Promise<Record<string,unknown>>;
const personFields="names,emailAddresses,phoneNumbers,organizations,metadata";
const enc=encodeURIComponent;
// User inputs are validated against service-specific schemas before reaching this adapter.
export async function workspaceReadApi(request:RequestFn,service:WorkspaceService,operation:string,value:unknown){
 const input=schemaFor(service,operation).parse(value) as Record<string,string|boolean>;
 if(service==="docs")return request(service,`/documents/${enc(String(input.document_id))}`,"GET",undefined,{includeTabsContent:true});
 if(service==="sheets")return input.range?request(service,`/spreadsheets/${enc(String(input.spreadsheet_id))}/values/${enc(String(input.range))}`):request(service,`/spreadsheets/${enc(String(input.spreadsheet_id))}`,"GET",undefined,{fields:"spreadsheetId,properties,sheets.properties"});
 if(service==="tasks"){
 if(operation==="lists")return request(service,"/users/@me/lists","GET",undefined,{maxResults:100,pageToken:input.page_token});
 if(operation==="read")return request(service,`/lists/${enc(String(input.list_id))}/tasks/${enc(String(input.task_id))}`);
 return request(service,`/lists/${enc(String(input.list_id))}/tasks`,"GET",undefined,{maxResults:100,pageToken:input.page_token,showCompleted:input.show_completed,showHidden:input.show_completed});
 }
 if(operation==="search"){
 await request(service,"/people:searchContacts","GET",undefined,{query:"",readMask:personFields,pageSize:1});
 return request(service,"/people:searchContacts","GET",undefined,{query:input.query,readMask:personFields,pageSize:30});
 }
 if(operation==="read")return request(service,`/${input.resource_name}`,"GET",undefined,{personFields});
 return request(service,"/people/me/connections","GET",undefined,{personFields,pageSize:100,pageToken:input.page_token});
}
export async function workspaceSnapshot(request:RequestFn,service:WorkspaceService,operation:string,value:unknown){
 const i=schemaFor(service,operation,true).parse(value) as Record<string,unknown>;
 if(operation==="create"||operation==="create_list")return null;
 if(service==="docs")return workspaceReadApi(request,service,"read",{document_id:i.document_id});
 if(service==="sheets")return i.range?workspaceReadApi(request,service,"read",{spreadsheet_id:i.spreadsheet_id,range:i.range}):workspaceReadApi(request,service,"read",{spreadsheet_id:i.spreadsheet_id});
 if(service==="contacts")return workspaceReadApi(request,service,"read",{resource_name:i.resource_name});
 if(operation==="rename_list"||operation==="delete_list")return request(service,`/users/@me/lists/${enc(String(i.list_id))}`);
 return workspaceReadApi(request,service,"read",{list_id:i.list_id,task_id:i.task_id});
}
function contactBody(i:Record<string,unknown>){return {
 ...(i.given_name!==undefined||i.family_name!==undefined?{names:[{givenName:i.given_name,familyName:i.family_name}]}:{}),
 ...(i.email!==undefined?{emailAddresses:[{value:i.email}]}:{}),...(i.phone!==undefined?{phoneNumbers:[{value:i.phone}]}:{}),...(i.organization!==undefined?{organizations:[{name:i.organization}]}:{})
};}
export async function workspaceApply(request:RequestFn,service:WorkspaceService,operation:string,value:unknown,current:Record<string,unknown>|null){
 const i=schemaFor(service,operation,true).parse(value) as Record<string,unknown>;
 if(service==="docs"){
 if(operation==="create"){
 const doc=await request(service,"/documents","POST",{title:i.title});if(i.text)await request(service,`/documents/${enc(String(doc.documentId))}:batchUpdate`,"POST",{requests:[{insertText:{endOfSegmentLocation:{},text:i.text}}]});return doc;
 }
 // Without tabId, Google applies writes to the first tab only. The preview states this.
 const tabs=current?.tabs as {documentTab?:unknown;tabProperties?:{tabId?:string}}[]|undefined;
 const tabId=tabs?.[0]?.tabProperties?.tabId;
 const req=operation==="append"?{insertText:{endOfSegmentLocation:{...(tabId?{tabId}:{})},text:i.text}}:operation==="replace_text"?{replaceAllText:{containsText:{text:i.find,matchCase:i.match_case},replaceText:i.replacement,...(tabId?{tabsCriteria:{tabIds:[tabId]}}:{})}}:{updateTextStyle:{range:{startIndex:i.start,endIndex:i.end,...(tabId?{tabId}:{})},textStyle:{...(i.bold!==undefined?{bold:i.bold}:{}),...(i.italic!==undefined?{italic:i.italic}:{})},fields:[i.bold!==undefined?"bold":null,i.italic!==undefined?"italic":null].filter(Boolean).join(",")}};
 if(!current?.revisionId)throw new WorkspaceError("Document revision unavailable. Read it again.");
 return request(service,`/documents/${enc(String(i.document_id))}:batchUpdate`,"POST",{writeControl:{requiredRevisionId:current.revisionId},requests:[req]});
 }
 if(service==="sheets"){
 if(operation==="create")return request(service,"/spreadsheets","POST",{properties:{title:i.title}});
 const root=`/spreadsheets/${enc(String(i.spreadsheet_id))}`;
 if(["write","append","clear"].includes(operation))return request(service,`${root}/values/${enc(String(i.range))}${operation==="append"?":append":operation==="clear"?":clear":""}`,operation==="write"?"PUT":"POST",operation==="clear"?{}:{values:i.values},operation==="clear"?undefined:{valueInputOption:"RAW",...(operation==="append"?{insertDataOption:"INSERT_ROWS"}:{})});
 const req=operation==="add_sheet"?{addSheet:{properties:{title:i.title}}}:operation==="delete_sheet"?{deleteSheet:{sheetId:i.sheet_id}}:{repeatCell:{range:{sheetId:i.sheet_id,startRowIndex:i.start_row,endRowIndex:i.end_row,startColumnIndex:i.start_column,endColumnIndex:i.end_column},cell:{userEnteredFormat:{textFormat:{bold:i.bold}}},fields:"userEnteredFormat.textFormat.bold"}};
 return request(service,`${root}:batchUpdate`,"POST",{requests:[req]});
 }
 if(service==="tasks"){
 const list=`/users/@me/lists${i.list_id?`/${enc(String(i.list_id))}`:""}`;
 if(operation.endsWith("_list"))return request(service,list,operation==="create_list"?"POST":operation==="delete_list"?"DELETE":"PATCH",operation==="delete_list"?undefined:{title:i.title},undefined,current?.etag as string|undefined);
 const root=`/lists/${enc(String(i.list_id))}/tasks${i.task_id?`/${enc(String(i.task_id))}`:""}`;
 if(operation==="delete")return request(service,root,"DELETE",undefined,undefined,current?.etag as string|undefined);
 if(operation==="move")return request(service,`${root}/move`,"POST",undefined,{parent:i.parent_id,previous:i.previous_id});
 return request(service,root,operation==="create"?"POST":"PATCH",{title:i.title,notes:i.notes,...(i.due!==undefined?{due:i.due?`${i.due}T00:00:00.000Z`:null}:{}),...(i.completed!==undefined?{status:i.completed?"completed":"needsAction"}:{})},operation==="create"?{parent:i.parent_id}:undefined,current?.etag as string|undefined);
 }
 if(operation==="create")return request(service,"/people:createContact","POST",contactBody(i));
 if(operation==="delete")return request(service,`/${i.resource_name}:deleteContact`,"DELETE");
 const fields=contactBody(i.fields as Record<string,unknown>);
 // Preserve unselected subfields in the name when editing only given/family name.
 if(fields.names&&Array.isArray(current?.names))fields.names=[{...Object.fromEntries(Object.entries(current.names[0]??{}).filter(([key])=>["middleName","honorificPrefix","honorificSuffix","phoneticGivenName","phoneticFamilyName","phoneticMiddleName","phoneticHonorificPrefix","phoneticHonorificSuffix"].includes(key))),givenName:current.names[0]?.givenName,familyName:current.names[0]?.familyName,...Object.fromEntries(Object.entries(fields.names[0]).filter(([,v])=>v!==undefined))}];
 return request(service,`/${i.resource_name}:updateContact`,"PATCH",{...fields,etag:current?.etag,metadata:current?.metadata},{updatePersonFields:Object.keys(fields).join(","),personFields});
}
