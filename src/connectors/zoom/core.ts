import {z} from "zod";
export const zoomScopes=["user:read:user","meeting:read:list_meetings","meeting:read:meeting","meeting:write:meeting","meeting:update:meeting","meeting:delete:meeting"];
export const meetingId=z.string().regex(/^[0-9]{6,18}$/);
const timezone=z.string().max(100).refine(v=>{try{new Intl.DateTimeFormat("en",{timeZone:v});return true;}catch{return false;}},"Use an IANA timezone");
export const zoomRead=z.object({operation:z.enum(["profile","list","read"]),meeting_id:meetingId.optional(),page_token:z.string().max(2048).optional(),page_size:z.number().int().min(1).max(100).default(30)}).strict().superRefine((v,c)=>{if(v.operation==="read"&&!v.meeting_id)c.addIssue({code:"custom",message:"meeting_id required"});});
const fields=z.object({topic:z.string().trim().min(1).max(200).optional(),agenda:z.string().max(2000).optional(),start_time:z.iso.datetime({offset:true}).optional(),timezone:timezone.optional(),duration:z.number().int().min(1).max(1440).optional(),waiting_room:z.boolean().optional(),mute_upon_entry:z.boolean().optional()}).strict();
export const zoomWrite=z.object({request_id:z.uuid(),action:z.enum(["create","update","delete"]),meeting_id:meetingId.optional(),fields:fields.default({})}).strict().superRefine((v,c)=>{
 if(v.action!=="create"&&!v.meeting_id)c.addIssue({code:"custom",message:"meeting_id required"});
 if(v.action==="create"&&(!v.fields.topic||!v.fields.start_time||!v.fields.timezone))c.addIssue({code:"custom",message:"Topic, start time and timezone required"});
 if(v.action==="create"&&v.meeting_id)c.addIssue({code:"custom",message:"Create does not accept meeting_id"});
 if(v.fields.start_time&&Date.parse(v.fields.start_time)<=Date.now())c.addIssue({code:"custom",message:"Meeting time must be in the future"});
 if(v.action==="update"&&!Object.keys(v.fields).length)c.addIssue({code:"custom",message:"No changes"});
 if(v.action==="delete"&&Object.keys(v.fields).length)c.addIssue({code:"custom",message:"Delete accepts no fields"});
});
export const zoomConfirm=z.object({action_id:z.uuid(),confirmed:z.literal(true)}).strict();
export class ZoomError extends Error {constructor(message:string){super(message);this.name="ZoomError";}}
export function publicMeeting(m:Record<string,unknown>){if(!meetingId.safeParse(String(m.id)).success)throw new ZoomError("Zoom returned an invalid meeting ID.");return {id:String(m.id),host_id:m.host_id,topic:m.topic,agenda:m.agenda,type:m.type,start_time:m.start_time,timezone:m.timezone,duration:m.duration,join_url:m.join_url,settings:m.settings?{waiting_room:(m.settings as Record<string,unknown>).waiting_room,mute_upon_entry:(m.settings as Record<string,unknown>).mute_upon_entry}:undefined};}

export function meetingBody(i:z.infer<typeof zoomWrite>){
 const f=i.fields;return {topic:f.topic,agenda:f.agenda,start_time:f.start_time,timezone:f.timezone,duration:f.duration,...(i.action==="create"?{type:2}:{}),settings:{...(f.waiting_room!==undefined?{waiting_room:f.waiting_room}:i.action==="create"?{waiting_room:true}:{}),...(f.mute_upon_entry!==undefined?{mute_upon_entry:f.mute_upon_entry}:{})}};
}
