import {BrandLogo} from './brand'
import type {ReactNode} from 'react'
import {House, CalendarDays, Search, Sparkles, Bell, Menu, X, Settings, Megaphone, ListChecks} from 'lucide-react'
import type {Workspace} from '@/lib/entitlements/catalog'

export function WorkspaceFrame({side,sidebar,avatar,name,label,crumb='Workspace',page,activePage=page,open,toggle,toolbar,children,footer,quick,onNavigate,onCopilot,guard}:{
 side:Workspace;sidebar:ReactNode;avatar:string;name:string;label:ReactNode;crumb?:string;page:string;activePage?:string
 open:boolean;toggle:()=>void;toolbar:ReactNode;children:ReactNode;footer?:ReactNode
 quick:readonly (readonly [string,string])[];onNavigate:(page:string)=>void;onCopilot?:()=>void
 guard?:React.MouseEventHandler<HTMLElement>
}) {
 const icons=[House,Search,Sparkles,Bell,Sparkles]
 return <div className="app-shell" data-workspace={side} data-creator-overview={side==='creator'&&page==='Overview'?'':undefined}>
  <a className="skip-work" href="#workspace-main">Skip to content</a>
  {sidebar}
  <div className="main-area">
   <header className="topbar">
    <div className="topbar-left">
     <button className="mobile-menu-button" aria-label="Open navigation" aria-expanded={open} onClick={toggle}>{open?<X size={17}/>:<Menu size={18}/>}</button>
     <BrandLogo emblem/>
     <div className="profile-avatar">{avatar}</div>
     <div className="profile-meta"><div className="profile-handle">{name}</div><div className="profile-sub">{label}</div></div>
     <div className="topbar-breadcrumb" aria-label="Breadcrumb"><span>{crumb}</span><span aria-hidden="true">/</span><strong>{page}</strong></div>
    </div>
    <div className="topbar-right">{toolbar}</div>
   </header>
   <main id="workspace-main" tabIndex={-1} className="page-wrap" onClickCapture={guard}>
    {children}
    <div className="mobile-page-label sr-only">{page}</div>
   </main>
  </div>
  <nav className="mobile-nav" aria-label="Quick navigation">{quick.map(([target,label],index)=>{
   const Icon=target==='Settings'?Settings:target==='Campaigns'?Megaphone:target==='Applications'?ListChecks:icons[index]??CalendarDays
   return <button key={target} className={activePage===target?'active':''} onClick={()=>target==='Copilot' && onCopilot ? onCopilot() : onNavigate(target)} aria-current={activePage===target?'page':undefined}><Icon aria-hidden="true"/><span>{label}</span></button>
  })}</nav>
  {footer}
 </div>
}
