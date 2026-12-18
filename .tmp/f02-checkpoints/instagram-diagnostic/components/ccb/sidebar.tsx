'use client'

import { isReleasedWorkspacePage } from '@/lib/release-scope'
import { usePlan } from './subscription'
import { useState, useEffect, useRef } from 'react'
import {
  Activity, Star, BarChart3, Bell, BookOpen, BriefcaseBusiness, CalendarDays, ChartNoAxesCombined,
  CheckSquare, ChevronDown, ChevronLeft, CircleDollarSign, Compass, FileBarChart, FileText,
  Gauge, HeartHandshake, Home, Lightbulb, ListChecks, Megaphone, MessageCircle, Search,
  Settings, ShieldCheck, Sparkles, Target, TrendingUp, UserRound, Users, Video, WalletCards, PanelsTopLeft,
} from 'lucide-react'
import type { Workspace } from '@/lib/entitlements/catalog'

type SidebarProps = {
  side: Workspace
  activePage: string
  agentDiscovery?:boolean
  allowedPages?: readonly string[]
  brandName: string
  mobileOpen: boolean
  onNavigate: (page: string) => void
  onClose: () => void
}

const creatorGroups = [
  { title: 'Home', items: [['Overview', Gauge], ['Connections', Users], ['Messages', MessageCircle], ['Reviews', Star]] },
  { title: 'Analytics', items: [['Growth Analytics', TrendingUp], ['Growth Forecast', ChartNoAxesCombined], ['Audience Intelligence', Users], ['Engagement Analytics', HeartHandshake], ['Content Analytics', BarChart3], ['Posting Intelligence', CalendarDays], ['Audience Quality', ShieldCheck], ['Potential Market Finder', Compass], ['Areas to Improve', Target]] },
  { title: 'Content', items: [['Content Studio', Video], ['Content Calendar', CalendarDays], ['Drafts', FileText], ['Published Content', CheckSquare]] },
  { title: 'Business', items: [['Brand Opportunities', Compass], ['My Applications', ListChecks], ['Collaborations', MessageCircle], ['Earnings', WalletCards], ['My Portfolio', PanelsTopLeft], ['Media Kit', UserRound], ['Reports', FileBarChart]] },
  { title: 'Account', items: [['Notifications', Bell], ['Safety reports', ShieldCheck], ['Subscription', WalletCards], ['Settings', Settings]] },
] as const

const brandGroups = [
  { title: 'Home', items: [['Overview', Gauge], ['Connections', Users], ['Messages', MessageCircle], ['Reviews', Star]] },
  { title: 'Discover', items: [['Discover Creators', Search], ['Recommended Creators', Sparkles], ['Creator Comparison', Activity], ['Creator Evaluation', Activity], ['Saved Creators', Users]] },
  { title: 'Campaigns', items: [['Campaigns', Megaphone], ['Applications', ListChecks], ['Collaborations', MessageCircle], ['Campaign Planner', ChartNoAxesCombined], ['Campaign Payments', WalletCards]] },
  { title: 'Content', items: [['Content Studio', Video], ['Content Calendar', CalendarDays], ['Drafts', FileText], ['Published Content', CheckSquare]] },
  { title: 'Manage', items: [['Creator CRM', BriefcaseBusiness], ['Content Approvals', CheckSquare], ['Affiliate & Attribution', Target], ['Campaign Analytics', FileBarChart], ['Reports & Finance', CircleDollarSign]] },
  { title: 'Account', items: [['Notifications', Bell], ['Safety reports', ShieldCheck], ['Subscription', WalletCards], ['Settings', Settings]] },
] as const

export function Sidebar(props:SidebarProps) {
  const access=usePlan()
  return <WorkspaceSidebar {...props} locked={page=>!access.page(page).allowed}/>
}
export function WorkspaceSidebar({ side, activePage, allowedPages, brandName, mobileOpen, onNavigate, onClose, locked, agentDiscovery }: SidebarProps & {locked?:(page:string)=>boolean}) {
  const isVisible = (label: string) => isReleasedWorkspacePage(label) && (!allowedPages || allowedPages.includes(label))
  const groups = side === 'creator' ? creatorGroups : side==='agent' && agentDiscovery ? brandGroups.map(group=>group.title==='Discover'?{...group,items:[...group.items,['Discover Brands',BriefcaseBusiness] as const]}:group) : brandGroups
  const defaultOpen = side === 'creator' ? ['Home', 'Analytics'] : ['Home', 'Discover', 'Campaigns', 'Content']
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [collapsed, setCollapsed] = useState(false)
  const rail=useRef<HTMLElement>(null)
  useEffect(()=>{
    if(!mobileOpen)return
    const previous=document.activeElement
    const links=()=>Array.from(rail.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')??[]).filter(el=>el.getClientRects().length)
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){e.preventDefault();rail.current?.querySelector<HTMLButtonElement>('.studio-dismiss')?.click()}
      if(e.key==='Tab'){
        const items=links(),at=items.indexOf(document.activeElement as HTMLButtonElement)
        if(at<0||at===(e.shiftKey?0:items.length-1)){e.preventDefault();items.at(e.shiftKey?-1:0)?.focus()}
      }
    }
    links()[0]?.focus()
    document.addEventListener('keydown',key)
    return ()=>{document.removeEventListener('keydown',key);if(previous instanceof HTMLElement)previous.focus()}
  },[mobileOpen])

  return (
    <>
      {mobileOpen && <button className="mobile-shade" aria-label="Close navigation" onClick={onClose} />}
      <aside ref={rail} role={mobileOpen?'dialog':undefined} aria-modal={mobileOpen||undefined} className={`sidebar ${mobileOpen ? 'mobile-open' : ''} ${collapsed ? 'collapsed' : ''}`} aria-label={`${side} workspace navigation`}>
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true" />
          <div><div className="brand-title">CCB India<sup>™</sup></div><div className="brand-subtitle">Creator · Brand · Business</div></div>
          {mobileOpen&&<button className="studio-dismiss" aria-label="Close menu" onClick={onClose}>×</button>}
          <button className="sidebar-collapse" title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-pressed={collapsed} onClick={() => setCollapsed((value) => !value)}><ChevronLeft aria-hidden="true" /></button>
        </div>
        <div className="side-workspace"><div className="side-workspace-label">Active workspace</div><div className="side-workspace-name"><span className="workspace-dot" />{side === 'creator' ? 'Creator workspace' : brandName}</div></div>
        <nav className="nav-groups" aria-label="Workspace pages">
          {groups.filter(group => group.items.some(([label]) => isVisible(label))).map((group) => {
            const isOpen = expanded[group.title] ?? (defaultOpen.includes(group.title)||group.items.some(([name])=>name===activePage))
            return <section className="nav-group" key={group.title}>
              <button className="nav-group-toggle" aria-expanded={isOpen} onClick={() => setExpanded((current) => ({ ...current, [group.title]: !isOpen }))}>
                <span>{group.title}</span><ChevronDown size={13} className={isOpen ? '' : 'collapsed-chevron'} />
              </button>
              {isOpen && <div className="nav-items">{group.items.filter(([label]) => isVisible(label)).map(([label, Icon]) => <button key={label} className={`nav-item ${activePage === label ? 'active' : ''}`} title={collapsed ? label : undefined} aria-label={label} aria-current={activePage === label ? 'page' : undefined} onClick={() => { onNavigate(label); onClose() }}><Icon aria-hidden="true" /><span>{label}{locked?.(label) && <small> &middot; Locked</small>}</span></button>)}</div>}
            </section>
          })}
        </nav>
        {locked && <div className="sidebar-footer"><div className="demo-note"><BookOpen aria-hidden="true" /><span><strong>Owner demo workspace</strong><br />All insights and transactions are simulated unless marked as verified test data.</span></div></div>}
      </aside>
    </>
  )
}
