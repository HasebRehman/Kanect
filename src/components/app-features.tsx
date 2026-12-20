import type {LucideIcon} from "lucide-react";

export function AppFeatures({items}:{items:{icon:LucideIcon;title:string;description:string}[]}){
 return <ul className="dash-feature-list" aria-label="Available features">
  {items.map(({icon:Icon,title,description})=><li key={title}>
   <span className="dash-feature-icon" aria-hidden="true"><Icon size={17} strokeWidth={1.6}/></span>
   <div><strong>{title}</strong><p>{description}</p></div>
  </li>)}
 </ul>;
}
