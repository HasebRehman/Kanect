import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { BrandMark } from "./brand-mark";

export type WorkspaceProfile = {name:string;email:string;initials:string};
export function WorkspaceHeader({profile,signOutControl}:{profile?:WorkspaceProfile;signOutControl?:ReactNode}) {
  return <header className="workspace-header">
    <Link href="/dashboard" className="workspace-brand" aria-label="Kanect home"><BrandMark size={42}/>kanect<span>.</span></Link>
    {profile ? <div className="workspace-account">
      <button type="button" className="workspace-profile-trigger" aria-label={`${profile.name}, open profile menu`} popoverTarget="kanect-profile-menu" popoverTargetAction="toggle"><span className="workspace-avatar" aria-hidden="true">{profile.initials}</span><span className="workspace-profile-name">{profile.name}</span><ChevronDown size={15} className="workspace-profile-chevron"/></button>
      <div id="kanect-profile-menu" className="workspace-profile-menu" popover="auto" role="group" aria-label="Profile menu"><div className="workspace-profile-details"><span className="workspace-eyebrow">YOUR ACCOUNT</span><strong>{profile.name}</strong><p title={profile.email}>{profile.email}</p></div><div className="workspace-profile-signout">{signOutControl}</div></div>
    </div> : <Link href="/login" className="workspace-signin">Sign in</Link>}
  </header>;
}
