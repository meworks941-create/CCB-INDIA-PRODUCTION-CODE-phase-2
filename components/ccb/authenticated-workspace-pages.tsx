import dynamic from 'next/dynamic'
import {CreatorDiscovery,BrandPreview,CreatorPopup} from './creator-discovery'
import {SharingPreferences} from './sharing-preferences'
import './creator-showcase.css'
import { useActionState,useMemo,useEffect,useState } from 'react'
import {PublicationActivity,WorkspaceGuide} from './workspace-guide'
import {DeadlineCalendar,OverviewHistory} from './deadline-calendar'
import {ContractInsights,insightPages} from './contract-insights'
import {ProfessionalNotes} from './professional-tools'
import {financialPages} from '@/lib/finance/model'
import { commercialOverview } from '@/app/commercial/actions'
import { ProfileMediaEditor } from './profile-media'
import { AuthorizedConnections } from './authorized-connections'
import { AuthenticatedMessaging } from './authenticated-messaging'
import { AuthenticatedCampaigns } from './authenticated-campaigns'
import { AuthenticatedOpportunities } from './authenticated-opportunities'
import { AuthenticatedApplications } from './authenticated-applications'
import { AuthenticatedNegotiations } from './authenticated-negotiations'
import { AuthenticatedExecution } from './authenticated-execution'
import { PersonalReputation,WorkspaceReviews } from './workspace-reviews'
import { AuthenticatedSafety } from './authenticated-safety'
import { AuthenticatedShortlists } from './authenticated-shortlists'
import { AuthenticatedPortfolio } from './authenticated-portfolio'
import {InstagramWorkspace,instagramViews} from './instagram-workspace'
import { BrandOverview, PageTitle } from './workspace-pages'
import { creatorBusinessTabs } from './creator-business-workspace'
import { UnavailablePanel } from './workspace-unavailable'
import { WorkspaceTabs } from './workspace-tabs'
import { Button } from '@/components/ui/button'
import { updateProfile } from '@/app/profile/actions'
import { commercialIntelligenceTab,commercialIntelligenceTabs } from '@/lib/participants/commercial-navigation'
import { isCommercialIntelligence, needsProfessionalDirectory, workspaceHref } from '@/lib/foundation/workspace-navigation'
import { pendingSections } from '@/lib/foundation/workspace-modules'
import type { AuthenticatedWorkspaceContext } from '@/lib/foundation/workspace-context'

const AuthenticatedFinance=dynamic(()=>import('./authenticated-finance').then(m=>m.AuthenticatedFinance))
const AuthenticatedPlanning=dynamic(()=>import('./authenticated-planning').then(m=>m.AuthenticatedPlanning))
const AuthenticatedCalendar=dynamic(()=>import('./authenticated-calendar').then(m=>m.AuthenticatedCalendar))
const CommercialAnalytics=dynamic(()=>import('./instagram-commercial').then(m=>m.CommercialAnalytics))

const missing='This workspace data source is awaiting integration.'
const businessAliases:Record<string,typeof creatorBusinessTabs[number]> = {
  'My Applications':'Opportunities','Brand Opportunities':'Opportunities','Collaborations':'Deals & availability',
  'Earnings':'Earnings & invoices','Pricing':'Pricing & quotes','Quotations':'Pricing & quotes','Reports':'Reports & portfolio',
  'Goal planner':'Growth & experiments','Weekly plan':'Growth & experiments','Experiment lab':'Growth & experiments','Capacity':'Deals & availability',
}
import {AppearancePicker} from './appearance'
const titles:Record<string,string>={Settings:'Account settings',Sharing:'Manage Analytics','Creator matching':'Creator matching','Access requests':'Brand access requests'}

export function AuthenticatedWorkspacePages({context,onNavigate,binding}:{
 binding:string
 context:AuthenticatedWorkspaceContext;onNavigate:(page:string)=>void
}){
 const {current,page,profile}=context
 const [focusedCreator,focusCreator]=useState('')
 useEffect(()=>focusCreator(''),[page,current.participant_id])
 const name=profile?.display_name??current.display_name
 const now=useMemo(()=>new Date().toISOString(),[])
 const [attempt,retryOverview]=useState(0)
 const [overviewFailed,failed]=useState(false)
 const [overview,setOverview]=useState<Extract<Awaited<ReturnType<typeof commercialOverview>>,{ok:true}>['value']|null>(null)
 useEffect(()=>{
  setOverview(null)
  if(page!=='Overview'||current.kind==='creator')return
  let live=true,sequence=0,pending=false,last=0
  const load=()=>{
   if(!live||document.hidden||pending||Date.now()-last<15000)return
   pending=true
   const request=++sequence
   failed(false)
   commercialOverview(current.participant_id).then(r=>{if(live&&request===sequence){setOverview(r.ok?r.value:null);failed(!r.ok)}}).catch(()=>{if(live&&request===sequence){setOverview(null);failed(true)}})
    .finally(()=>{pending=false;last=Date.now()})
  }
  const timer=setTimeout(load,0)
  window.addEventListener('focus',load)
  document.addEventListener('visibilitychange',load)
  return ()=>{live=false;clearTimeout(timer);window.removeEventListener('focus',load);document.removeEventListener('visibilitychange',load)}
 },[current.participant_id,current.kind,page,attempt])
 const portfolio=['My Portfolio','Portfolio Builder','Media Kit','Sharing'].includes(page)
 const network=needsProfessionalDirectory(page)
 const campaigns=page==='Campaigns' && current.kind!=='creator'
 const opportunities=current.kind==='creator' && ['Campaigns','Opportunities','Brand Opportunities'].includes(page)
 const applications=page===(current.kind==='creator'?'My Applications':'Applications')
 const negotiations=page==='Collaborations'
 const calendar=current.kind==='creator'&&['Capacity','Deals & availability'].includes(page)
 const execution=['Collaborations','Content Approvals','Deliverable reviews','Reviews','Campaign execution','Content Studio','Deals & availability','Health monitor'].includes(page)
 const shortlists=page==='Saved Creators'&&current.kind!=='creator'
 const planning=current.kind!=='creator'&&(page==='Forecasts'||commercialIntelligenceTab(page)==='Budget optimizer')
 const analytics=current.kind==='creator'&&instagramViews.includes(page)
 const compare=current.kind!=='creator'&&['Creator Evaluation','Creator Comparison','Recommended Creators','Creator matching'].includes(page)
 const finance=financialPages.includes(page)
 const notes=current.kind==='creator'?
  page==='Templates'?'template':page==='Profitability'?'expense':['Pricing & quotes','Quotations','Pricing'].includes(page)?'quotation':null:
  ['Content Studio','Drafts'].includes(page)?'brief':null
 const integrated=page==='View as Brand'||page==='Portfolio activity'||page==='Copilot'||insightPages.includes(page)||notes||page==='Notifications'||finance||compare||analytics||portfolio||network||shortlists||planning||calendar||page==='Messages'||page==='Safety reports'||campaigns||opportunities||applications||negotiations||execution&&page!=='Content Studio'
 if(page==='Overview'){
  if(current.kind==='creator')return <>
   <InstagramWorkspace key={'InstagramWorkspace:'+current.participant_id} workspace={current.participant_id} page={page} onNavigate={onNavigate}/>
   <SharingPreferences key={binding} workspace={current.participant_id} binding={binding} compact/>
  </>
  if(!overview)return <>
   <section className="panel panel-spaced studio-load" aria-busy={!overviewFailed} role="status">
    {overviewFailed?<>Workspace overview unavailable. <button className="text-action" onClick={()=>retryOverview(n=>n+1)}>Retry</button></>:'Loading workspace overview…'}
   </section>
   {overviewFailed&&<section className="panel panel-spaced"><h2 className="panel-title">Recent activity</h2>
    <OverviewHistory workspace={current.participant_id} go={onNavigate}/></section>}
  </>
  return <><BrandOverview history={<OverviewHistory workspace={current.participant_id} go={onNavigate}/>} canonicalSide={current.kind} canonicalNegotiations={overview?.negotiations} brandName={name} dashboard={overview.view} campaigns={[]} applications={[]} negotiationRecords={[]} now={now} onNavigate={onNavigate}/>
   {overview.coverage&&<section className="panel panel-spaced"><div className="panel-head intelligence-panel-head"><div>
    <h2 className="panel-title">Creator discovery</h2>
    <p className="panel-description">{overview.coverage.profiles} eligible {overview.coverage.profiles===1?'creator':'creators'}</p></div>
    <button className="small-button" onClick={()=>onNavigate('Discover Creators')}>Discover Creators</button></div></section>}
   {current.kind==='agent' && <div className="b01-dashboard-grid b01-secondary-grid">
    <UnavailablePanel title="Brand discovery" detail="Discover Brands visible to this Agency workspace." action="Discover brands" onAction={()=>onNavigate('Discover Brands')}/>
    <UnavailablePanel title="Professional connections" detail="Browse authorized professional profiles." action="Open directory" onAction={()=>onNavigate('Connections')}/>
   </div>}
  </>
 }
 const commercial=isCommercialIntelligence(current.kind,page)?commercialIntelligenceTab(page):undefined
 const creatorTab=current.kind==='creator'?(creatorBusinessTabs.find(item=>item===page)??businessAliases[page]):undefined
 const executionPanel=page==='Reviews'&&current.kind!=='agent'
  ?<WorkspaceReviews key={current.participant_id} workspace={current.participant_id} binding={binding} side={current.kind}/>
  :execution&&<AuthenticatedExecution key={'AuthenticatedExecution:'+current.participant_id} workspace={current.participant_id} side={current.kind} page={page} onNavigate={onNavigate}/>
 const sections=pendingSections[page]??(commercial?pendingSections[commercial]:undefined)??[{title:page}]
 return <div data-workspace-page={page} className="studio-page" onClick={event=>{
  if(current.kind!=='brand'||event.defaultPrevented||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return
  const link=(event.target as Element).closest<HTMLAnchorElement>('a[href]')
  if(!link||link.target||link.origin!==location.origin||link.pathname!=='/')return
  const params=new URL(link.href).searchParams
  const creator=params.get('creator')
  if(creator&&params.get('participant')===current.participant_id&&params.get('page')==='Discover Creators'){
   event.preventDefault()
   focusCreator(creator)
  }
 }}>
  {focusedCreator&&current.kind==='brand'&&<CreatorPopup key={binding+focusedCreator} workspace={current.participant_id} binding={binding} target={focusedCreator} close={()=>focusCreator('')}/>}
  {page==='Connections'||(page==='Reviews'&&current.kind!=='agent')?null:page==='Messages'||page==='Notifications'?<h1 className="sr-only">{page}</h1>:<PageTitle title={titles[page]??page}/>}
  {commercial && <WorkspaceTabs label="Commercial intelligence" items={commercialIntelligenceTabs} active={commercial} currentLabel={page!==commercial?page:undefined} onSelect={tab=>onNavigate(tab==='Creator matching'?'Recommended Creators':tab)}/>}
  {creatorTab && <WorkspaceTabs label="Creator professional toolkit" items={creatorBusinessTabs} active={creatorTab} currentLabel={page!==creatorTab?page:undefined} onSelect={onNavigate}/>}
  {page==='Settings' && <ProfessionalSettings key={profile?.revision} context={context}/>}
  {page==='Portfolio activity'&&<PublicationActivity workspace={current.participant_id} go={onNavigate}/>}
  {page==='Copilot'&&<WorkspaceGuide kind={current.kind} go={onNavigate}/>}
  {current.kind!=='creator'&&page==='Content Calendar'&&<DeadlineCalendar workspace={current.participant_id}/>}
  {insightPages.includes(page)&&!['Content Calendar','Overview'].includes(page)&&<ContractInsights key={current.participant_id+page} page={page} workspace={current.participant_id} go={onNavigate}/>}
  {page==='Content Studio'&&<nav className="studio-context" aria-label="Content workflow">
   <button className="small-button" onClick={()=>onNavigate('Drafts')}>Drafts</button>
   <button className="small-button" onClick={()=>onNavigate('Content Calendar')}>Calendar</button>
   <button className="small-button" onClick={()=>onNavigate('Content Approvals')}>Content approvals</button>
  </nav>}
  {notes&&<ProfessionalNotes key={'ProfessionalNotes:'+current.participant_id+notes} workspace={current.participant_id} kind={notes}/>}
  {compare&&<CommercialAnalytics workspace={current.participant_id} page={page} key={current.participant_id+page} navigate={onNavigate}/>}
  {analytics&&<InstagramWorkspace key={'InstagramWorkspace:'+current.participant_id+page} workspace={current.participant_id} page={page} onNavigate={onNavigate}/>}
  {portfolio && <AuthenticatedPortfolio key={'AuthenticatedPortfolio:'+current.participant_id+page} workspace={current.participant_id} binding={binding} page={page}/>}
  {page==='Safety reports' && <AuthenticatedSafety creator={current.kind==='creator'} key={current.participant_id} workspace={current.participant_id}/>}
  {shortlists&&<AuthenticatedShortlists key={'AuthenticatedShortlists:'+current.participant_id} workspace={current.participant_id} editable={current.member_role==='owner'}/>}
  {planning&&<AuthenticatedPlanning key={'AuthenticatedPlanning:'+current.participant_id} workspace={current.participant_id} navigate={onNavigate}/>}
  {calendar&&<AuthenticatedCalendar key={'AuthenticatedCalendar:'+current.participant_id} workspace={current.participant_id}/>}
  {opportunities && <AuthenticatedOpportunities key={'AuthenticatedOpportunities:'+current.participant_id} workspace={current.participant_id} onNavigate={onNavigate}/>}
  {applications && <AuthenticatedApplications key={'AuthenticatedApplications:'+current.participant_id} workspace={current.participant_id} creator={current.kind==='creator'} editable={current.kind==='creator'||current.member_role==='owner'}/>}
  {negotiations && <AuthenticatedNegotiations key={'AuthenticatedNegotiations:'+current.participant_id} workspace={current.participant_id} creator={current.kind==='creator'} name={name}/>}
  {page==='Content Studio'?<details className="panel studio-review"><summary>Collaboration work and approvals</summary>{executionPanel}</details>:executionPanel}
  {campaigns && <AuthenticatedCampaigns key={'AuthenticatedCampaigns:'+current.participant_id} workspace={current.participant_id} name={name} side={current.kind as 'brand'|'agent'} canEdit={current.member_role==='owner'}/>}
  {page==='View as Brand'&&current.kind==='creator'&&<BrandPreview workspace={current.participant_id} binding={binding}/>}
  {page==='Discover Creators'&&current.kind!=='creator'&&<CreatorDiscovery workspace={current.participant_id} binding={binding}/>}
  {network && page!=='Discover Creators' && <AuthorizedConnections binding={binding} workspace={current.participant_id} side={current.kind} page={page}/>}
  {page==='Messages' && <AuthenticatedMessaging binding={binding} side={current.kind} workspace={current.participant_id}/>}
  {finance&&<AuthenticatedFinance key={'AuthenticatedFinance:'+current.participant_id+page} workspace={current.participant_id} page={page}/>} 
  {page==='Access requests' && <section className="panel">{current.kind==='brand'?<a className="text-action" href={'/brand-verification?organization='+current.participant_id}>Open your access requests</a>:<><p>Verification requests are available to Brand organizations. Manage professional invitations in Connections.</p><button className="small-button" onClick={()=>onNavigate('Connections')}>Open connections</button></>}</section>}
  {page!=='Settings' && page!=='Access requests' && !integrated && <div className="authenticated-panels">{sections.map(section=>
   <UnavailablePanel key={section.title} {...section} detail={missing}/>
  )}</div>}
 </div>
}

function ProfessionalSettings({context}:{context:AuthenticatedWorkspaceContext}){
 const {current,profile}=context
 const [message,submit,pending]=useActionState(updateProfile,'')
 const [fields,setFields]=useState({name:profile?.display_name??'',category:profile?.category??'',location:profile?.location??'',url:profile?.professional_url??'',description:profile?.description??''})
 const readOnly=current.member_role!=='owner'||pending
 return <div className="authenticated-panels">
  <section className="panel studio-settings">
   <h2 className="panel-title">Appearance</h2>
   <AppearancePicker/>
  </section>
  <div className="profile-layout"><section className="panel account-shortcuts"><h2 className="panel-title">Account</h2>
   <nav aria-label="Account settings" className="campaign-card-actions">
   <a className="small-button" href="/account-recovery">Password recovery</a>
   {['Subscription',...(current.kind==='brand'?['Access requests']:[])].map(x=><a key={x} className="small-button" href={'/?'+new URLSearchParams({participant:current.participant_id,page:x})}>{x}</a>)}</nav>
   <section className="ig-privacy"><h2 className="panel-title">Privacy & permissions</h2>
    <div className="campaign-card-actions">
     {['Connections','Messages','Notifications',...(current.kind==='creator'?['Sharing','My Portfolio','View as Brand']:[])].map(page=>
      <a key={page} className="small-button" href={workspaceHref(current.participant_id,page)}>{page==='Sharing'?'Manage Analytics':page==='My Portfolio'?'Portfolio visibility':page==='Connections'?'Connections & blocking':page==='Messages'?'Chat preferences':page}</a>)}
    </div>
   </section>
  </section>
  <section id="professional-profile" className="panel authenticated-profile"><div className="panel-head"><h2 className="panel-title">{current.kind==='creator'?'Professional':current.kind==='brand'?'Brand':'Agency'} profile</h2></div>
   {profile&&current.kind!=='agent'&&<ProfileMediaEditor owner={current.member_role==='owner'} name={fields.name||current.display_name} brand={current.kind==='brand'}/>}
   {current.kind!=='agent'&&<PersonalReputation key={current.participant_id} workspace={current.participant_id}/>}
   {profile?<form className="demo-login-form" action={submit} aria-busy={pending}>
    <input type="hidden" name="participant" value={current.participant_id}/><input type="hidden" name="revision" value={profile.revision}/>
    {([['name','Display name',140],['category','Professional category',100],['location','Location',200],['url','Professional link',512]] as const).map(([name,label,max])=>
     <label key={name} className="form-field">{label}<input className="form-control" name={name} type={name==='url'?'url':'text'} placeholder={name==='url'?'https://':undefined} value={fields[name]} onChange={e=>setFields({...fields,[name]:e.target.value})} required={name==='name'} maxLength={max} readOnly={readOnly}/></label>)}
    <label className="form-field">Description<textarea className="form-control" name="description" value={fields.description} onChange={e=>setFields({...fields,description:e.target.value})} maxLength={4000} readOnly={readOnly}/></label>
    {message&&<p role="alert">{message}</p>}
    {current.member_role==='owner' && <Button disabled={pending} type="submit">{pending?'Saving…':'Save profile'}</Button>}
   </form>:<p>A professional profile is unavailable for this workspace.</p>}
  </section></div>
 </div>
}

