import { CalendarCard } from "../../connectors/google/calendar-card";
import { WorkspaceHeader } from "../../components/workspace-header";
import { GmailMark } from "../../components/gmail-mark";
import { BrandMark } from "../../components/brand-mark";
import type { ReactNode } from "react";
import { ArrowUpRight, Check, CircleHelp, LayoutGrid, ShieldCheck, Sparkles } from "lucide-react";
import { GmailCard, type GmailConnectionStatus } from "../../connectors/google/card";

export type DashboardProps = {
  sharingControl?:ReactNode;
  calendarStatus?:GmailConnectionStatus; calendarDisconnectControl?:ReactNode;
  canPermanentDelete?:boolean; canManage?: boolean; email: string; firstName: string; initials: string;
  gmailStatus: GmailConnectionStatus; aiConnections: number | null; profileReady: boolean;
  notice?: { message: string; success: boolean };
  signOutControl: ReactNode; disconnectControl: ReactNode;
};
export function DashboardView({sharingControl,calendarStatus="missing",calendarDisconnectControl,canPermanentDelete=false,canManage=false,email,firstName,initials,gmailStatus,aiConnections,profileReady,notice,signOutControl,disconnectControl}: DashboardProps) {
  const connectedCount = Number(gmailStatus === "connected") + Number(calendarStatus === "connected");
  return <div className="dashboard-app"><main className="dash-main">
    <WorkspaceHeader profile={{name:firstName,email,initials}} signOutControl={signOutControl}/>
    <section className="dash-welcome" aria-label="Welcome">
      <div><span className="dash-eyebrow">YOUR PERSONAL WORKSPACE</span><h1>Hello, {firstName}<span>.</span></h1><p>Your apps and AI, together in one place.</p></div>
      <div className="dash-welcome-art" aria-hidden="true"><span className="dash-art-orbit"/><span className="dash-art-center"><BrandMark size={66}/></span><span className="dash-art-app gmail"><GmailMark size={28}/></span><span className="dash-art-app ai"><Sparkles size={22}/></span><span className="dash-art-check"><Check size={13}/></span></div>
    </section>
    {notice&&<div className={`dash-notice ${notice.success?"is-success":""}`} role="status"><ShieldCheck size={17}/><p>{notice.message}</p></div>}
    {!profileReady&&<div className="dash-notice" role="alert"><CircleHelp size={17}/><p>We could not load your account profile. Please refresh and try again.</p></div>}
    <section className="dash-overview-strip" aria-label="Workspace summary">
      <div className="dash-summary-item"><span className="dash-summary-icon"><LayoutGrid size={22}/></span><div><strong>{(gmailStatus==="unavailable"||calendarStatus==="unavailable")?"—":connectedCount}</strong><span>Connected apps</span></div></div>
      <div className="dash-summary-item"><span className="dash-summary-icon"><Sparkles size={22}/></span><div><strong>{aiConnections??"—"}</strong><span>AI connections</span></div><a href="/connect-ai" className="dash-ai-link">{aiConnections?"Manage your AI":"Connect your AI"}<ArrowUpRight size={15}/></a></div>
    </section>
    {sharingControl&&<section className="dash-sharing" aria-label="AI app sharing"><h2>One AI connection, all your apps.</h2>{sharingControl}</section>}
    <section className="dash-app-section" aria-labelledby="apps-heading"><div className="dash-section-heading"><div><span className="dash-eyebrow">YOUR APPS</span><h2 id="apps-heading">A little more connected.</h2></div><span className="dash-app-count">2 available apps</span></div>
      <div className="dash-app-grid"><GmailCard canPermanentDelete={canPermanentDelete} canManage={canManage} status={gmailStatus} disconnectControl={disconnectControl}/><CalendarCard status={calendarStatus} disconnectControl={calendarDisconnectControl}/></div>
    </section>
  </main></div>;
}
export function DashboardSkeleton(){return <div className="dashboard-app dash-loading" role="status" aria-live="polite"><div className="dash-loading-content"><div className="dash-loading-orbit" aria-hidden="true"><span className="dash-loading-ring"/><div className="dash-loading-logo"><BrandMark size={64}/></div></div><p className="dash-loading-title">Getting your workspace ready<span>.</span></p><p className="dash-loading-caption">Your apps, all in one place.</p><div className="dash-loading-dots" aria-hidden="true"><span/><span/><span/></div></div></div>;}
