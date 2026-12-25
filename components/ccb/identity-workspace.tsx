'use client'

import { InstagramNavigation } from './instagram-context'
import { ProfileMediaProvider } from './profile-media'
import './professional-workspace.css'
import { AppearanceToggle, AppearancePicker } from './appearance'
import { useWorkspaceDialog } from './use-workspace-dialog'
import { memo, useCallback, useEffect, useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useInbox } from './canonical-notifications'
import { Download, LogOut, Plus, Search, ShieldCheck, Sparkles } from 'lucide-react'
import { WorkspaceSidebar } from './sidebar'
import { WorkspaceFrame } from './workspace-frame'
import { AccountEntryRow, AccountMenu } from './account-entry'
import { AuthenticatedWorkspacePages } from './authenticated-workspace-pages'
import { Button } from '@/components/ui/button'
import { signOut } from '@/app/login/actions'
import {endDirectorySession} from './internal-sharing'
import { authenticatedPages, workspaceHref } from '@/lib/foundation/workspace-navigation'
import type { AuthenticatedWorkspaceContext } from '@/lib/foundation/workspace-context'

// A header count or palette keystroke must not repeat page analytics.
const WorkspaceContent=memo(AuthenticatedWorkspacePages)
export function IdentityWorkspace({context,status,binding}:{binding:string;context:AuthenticatedWorkspaceContext;status?:string}){
  const router=useRouter()
  const [mobile,setMobile]=useState(false)
  const [search,setSearch]=useState(false)
  const [query,setQuery]=useState('')
  const {current,page}=context
  const [loading,transition]=useTransition()
  const dialog=useWorkspaceDialog(search,()=>{setQuery('');setSearch(false)},false)
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!document.querySelector('[aria-modal="true"],dialog[open]')){
        e.preventDefault();setSearch(true)
      }
    }
    document.addEventListener('keydown',key)
    return ()=>document.removeEventListener('keydown',key)
  },[])
  const pages=useMemo(()=>authenticatedPages(current.kind),[current.kind])
  const go=useCallback((next:string)=>{
    if(!search&&next===page&&location.pathname+location.search===workspaceHref(current.participant_id,next))return
    if(next!==page&&!window.dispatchEvent(new Event('ccb:leave-draft',{cancelable:true})))return
    // Replace the palette's transient history entry. Letting its cleanup call
    // history.back() here would race the asynchronous workspace navigation.
    const href=workspaceHref(current.participant_id,next)
    if(search&&next!==page&&history.state?.ccbDialog){
      const state={...history.state}
      delete state.ccbDialog
      history.replaceState(state,'',location.href)
      transition(()=>router.replace(href))
    }else if(!search||next!==page)transition(()=>router.push(href))
    setSearch(false)
    setQuery('')
  },[page,search,current.participant_id,router,transition])
  const notices=useInbox(current.participant_id,page,go,binding,current.kind!=='agent')
  // Login initially selects a role. Pin the authorized participant for reloads
  // even if membership ordering later changes.
  useEffect(()=>{
    if(notices.access)return
    const url=new URL(location.href)
    if(!url.searchParams.has('participant')&&url.searchParams.get('workspace')===current.kind){
      url.searchParams.set('participant',current.participant_id)
      history.replaceState(null,'',url)
    }
  },[current.participant_id,current.kind,notices.access])
  const role=current.kind==='agent'?'Agency':current.kind[0].toUpperCase()+current.kind.slice(1)
  if(notices.access){
    const login=current.kind==='creator'?'/login':'/'+current.kind+'-access'
    return <main className="creator-empty" role="alert">
      <h2>{notices.access==='changed'?'Account changed':notices.access==='expired'?'Session ended':'Workspace access changed'}</h2>
      <p>{notices.access==='changed'?'Another account signed in to this browser. Open the current account or sign in again to return to this workspace.':'Sign in again to check your current access.'}</p>
      {notices.access==='changed'&&<a className="small-button primary" href="/">Open current account</a>}
      <a className="small-button" href={login}>Sign in as {role}</a>
    </main>
  }
  const name=context.profile?.display_name??current.display_name
  const quick=current.kind==='creator'
    ? [['Overview','Overview'],['Audience Intelligence','Audience'],['Content Studio','Content'],['Brand Opportunities','Opportunities'],['Settings','Settings']] as const
    : [['Overview','Overview'],['Discover Creators','Discover'],['Campaigns','Campaigns'],['Applications','Applications'],['Settings','Settings']] as const
  const toolbar=<>
    <button className="global-search-trigger" type="button" aria-label="Search workspace pages" aria-expanded={search} onClick={()=>setSearch(open=>!open)}><Search aria-hidden="true"/><span>Find a page</span><kbd>Ctrl K</kbd></button>
    <Button variant="outline" size="sm" className="export-action" aria-label="Open reports" onClick={()=>go(current.kind==='creator'?'Reports':'Campaign reporting')} title="Open reports and authorized exports"><Download data-icon="inline-start"/><span className="top-action-label">Reports</span></Button>
    {current.kind!=='creator' && page!=='Campaigns' && <Button size="sm" className="header-primary-action" aria-label="Create campaign" disabled={current.member_role!=='owner'} onClick={()=>{router.push(workspaceHref(current.participant_id,'Campaigns')+'&create=1')}}><Plus data-icon="inline-start"/><span className="top-action-label">Create Campaign</span></Button>}
    {current.kind!=='agent'&&<AppearanceToggle/>}
    {notices.bell}
    <button className="icon-button topbar-copilot" aria-label="Open workspace guide" onClick={()=>go('Copilot')}><Sparkles size={17}/></button>
    <AccountMenu name={name} role={role}>{close=><>
      {context.choices.length>1 && <section><h2>Switch workspace</h2><div className="account-entry-rows">{context.choices.map(choice=><AccountEntryRow key={choice.participant_id} href={workspaceHref(choice.participant_id)} role={choice.kind} active={choice.participant_id===current.participant_id} title={choice.display_name} detail="Open an authorized workspace"/>)}</div></section>}
      <section><h2>Appearance</h2><AppearancePicker/></section>
      <section><h2>Account</h2><div className="account-entry-rows">
        <AccountEntryRow title={role+' profile'} detail="Edit your professional details" onClick={()=>{close();go('Settings')}}/>
        <AccountEntryRow title="Settings" detail="Profile and account access" onClick={()=>{close();go('Settings')}}/>
        {current.kind==='brand' && <AccountEntryRow href={'/brand-verification?organization='+current.participant_id} title="Brand verification" detail="Manage your organization access requests" icon={ShieldCheck}/>}
        <form action={signOut} onSubmit={endDirectorySession}><button type="submit" className="account-entry-row logout-option"><span className="account-entry-icon"><LogOut size={16}/></span><span className="account-entry-copy"><strong>Sign out</strong><small>End this browser session</small></span></button></form>
      </div></section>
    </>}</AccountMenu>
  </>
  return <ProfileMediaProvider key={binding} workspace={current.participant_id} editable={current.member_role==='owner'}><WorkspaceFrame side={current.kind} avatar={name.split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase()} name={name} label={role+' workspace'} page={page}
    open={mobile} toggle={()=>setMobile(open=>!open)} onNavigate={go} quick={quick} toolbar={toolbar}
    sidebar={<WorkspaceSidebar side={current.kind} activePage={page} brandName={name} agentDiscovery mobileOpen={mobile} onClose={()=>setMobile(false)} onNavigate={go}/>}>
    {loading&&<div className="studio-progress" role="status"><span className="sr-only">Opening page…</span></div>}
    {search && <div className="dialog-backdrop"><section ref={dialog.panel} role="dialog" aria-modal="true" className="panel studio-search" aria-label="Workspace page search">
      <div className="panel-head"><h2 className="panel-title">Find a page</h2><button className="small-button" onClick={dialog.dismiss}>Close</button></div>
      <label className="search-box"><Search size={16}/><input aria-label="Search pages" placeholder="Search workspace pages" value={query} onChange={event=>setQuery(event.target.value)}/></label>
      {!pages.some(item=>item.toLowerCase().includes(query.toLowerCase()))&&<p role="status">No matching pages. Try a shorter search.</p>}
      <div className="studio-results">{pages.filter(item=>item.toLowerCase().includes(query.toLowerCase())).map(item=><button key={item} onClick={()=>go(item)}>{item}</button>)}</div>
    </section></div>}
    {status && <div className="insight-callout authenticated-search" role="status">{status==='saved'?'Profile saved.':'The change could not be saved. Reload your profile and try again.'}</div>}
    {page==='Notifications'&&notices.panel}
    <InstagramNavigation key={current.participant_id} page={page}>
      <WorkspaceContent key={current.participant_id+':'+page} binding={binding} context={context} onNavigate={go}/>
    </InstagramNavigation>
  </WorkspaceFrame></ProfileMediaProvider>
}
