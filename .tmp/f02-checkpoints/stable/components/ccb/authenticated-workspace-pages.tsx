import {commercialInstagramDisclosure} from '@/lib/release-scope'
import { useMemo,useEffect,useState } from 'react'
import {PublicationActivity,WorkspaceGuide} from './workspace-guide'
import {ContractInsights,insightPages} from './contract-insights'
import {ProfessionalNotes} from './professional-tools'
import {financialPages} from '@/lib/finance/model'
import {AuthenticatedFinance} from './authenticated-finance'
import { commercialOverview } from '@/app/commercial/actions'
import { AuthorizedConnections } from './authorized-connections'
import { AuthenticatedMessaging } from './authenticated-messaging'
import { AuthenticatedCampaigns } from './authenticated-campaigns'
import { AuthenticatedOpportunities } from './authenticated-opportunities'
import { AuthenticatedApplications } from './authenticated-applications'
import { AuthenticatedNegotiations } from './authenticated-negotiations'
import { AuthenticatedExecution } from './authenticated-execution'
import { AuthenticatedSafety } from './authenticated-safety'
import { AuthenticatedShortlists } from './authenticated-shortlists'
import { AuthenticatedPlanning } from './authenticated-planning'
import { AuthenticatedCalendar } from './authenticated-calendar'
import { AuthenticatedPortfolio } from './authenticated-portfolio'
import {CommercialAnalytics} from './instagram-commercial'
import {InstagramWorkspace,instagramViews} from './instagram-workspace'
import { BrandOverview, PageTitle } from './workspace-pages'
import { creatorBusinessTabs } from './creator-business-workspace'
import { UnavailablePanel } from './workspace-unavailable'
import { WorkspaceTabs } from './workspace-tabs'
import { Button } from '@/components/ui/button'
import { updateProfile } from '@/app/profile/actions'
import { commercialIntelligenceTab,commercialIntelligenceTabs } from '@/lib/participants/commercial-navigation'
import { isCommercialIntelligence, needsProfessionalDirectory } from '@/lib/foundation/workspace-navigation'
import { pendingSections } from '@/lib/foundation/workspace-modules'
import type { AuthenticatedWorkspaceContext } from '@/lib/foundation/workspace-context'

const missing='This workspace data source is awaiting integration.'
const businessAliases:Record<string,typeof creatorBusinessTabs[number]> = {
  'My Applications':'Opportunities','Brand Opportunities':'Opportunities','Collaborations':'Deals & availability',
  'Earnings':'Earnings & invoices','Pricing':'Pricing & quotes','Quotations':'Pricing & quotes','Reports':'Reports & portfolio',
  'Goal planner':'Growth & experiments','Weekly plan':'Growth & experiments','Experiment lab':'Growth & experiments','Capacity':'Deals & availability',
}
import {AppearancePicker} from './appearance'
import {purpose} from './studio'
const titles:Record<string,string>={Settings:'Account settings','Creator matching':'Creator matching','Access requests':'Brand access requests'}
const leadUpper=(value:string)=>value[0].toUpperCase()+value.slice(1)

export function AuthenticatedWorkspacePages({context,onNavigate}:{
 context:AuthenticatedWorkspaceContext;onNavigate:(page:string)=>void
}){
 const {current,page,profile}=context
 const name=profile?.display_name??current.display_name
 const now=useMemo(()=>new Date().toISOString(),[])
 const [overviewFailed,failed]=useState(false)
 const [overview,setOverview]=useState<Extract<Awaited<ReturnType<typeof commercialOverview>>,{ok:true}>['value']|null>(null)
 useEffect(()=>{
  setOverview(null)
  if(page!=='Overview'||current.kind==='creator')return
  let live=true,sequence=0
  const load=()=>{
   const request=++sequence
   failed(false)
   commercialOverview(current.participant_id).then(r=>{if(live&&request===sequence){setOverview(r.ok?r.value:null);failed(!r.ok)}}).catch(()=>{if(live&&request===sequence){setOverview(null);failed(true)}})
  }
  load()
  window.addEventListener('focus',load)
  return ()=>{live=false;window.removeEventListener('focus',load)}
 },[current.participant_id,current.kind,page])
 const portfolio=['My Portfolio','Portfolio Builder','Media Kit','View as Brand','Sharing'].includes(page)
 const network=needsProfessionalDirectory(page)
 const campaigns=page==='Campaigns' && current.kind!=='creator'
 const opportunities=current.kind==='creator' && ['Campaigns','Opportunities','Brand Opportunities'].includes(page)
 const applications=page===(current.kind==='creator'?'My Applications':'Applications')
 const negotiations=page==='Collaborations'
 const calendar=current.kind==='creator'&&['Capacity','Deals & availability'].includes(page)
 const execution=['Collaborations','Content Approvals','Deliverable reviews','Reviews','Campaign execution','Content Studio','Deals & availability','Campaign Analytics','Health monitor'].includes(page)
 const shortlists=page==='Saved Creators'&&current.kind!=='creator'
 const planning=current.kind!=='creator'&&(page==='Forecasts'||commercialIntelligenceTab(page)==='Budget optimizer')
 const analytics=current.kind==='creator'&&instagramViews.includes(page)
 const compare=current.kind!=='creator'&&['Creator Evaluation','Creator Comparison','Recommended Creators','Creator matching'].includes(page)
 const finance=financialPages.includes(page)
 const notes=current.kind==='creator'?
  page==='Templates'?'template':page==='Profitability'?'expense':['Pricing & quotes','Quotations','Pricing'].includes(page)?'quotation':null:
  ['Content Studio','Drafts','Content Calendar'].includes(page)?'brief':null
 const integrated=page==='Portfolio activity'||page==='Copilot'||insightPages.includes(page)||notes||page==='Notifications'||finance||compare||analytics||portfolio||network||shortlists||planning||calendar||page==='Messages'||page==='Safety reports'||campaigns||opportunities||applications||negotiations||execution&&page!=='Content Studio'
 if(page==='Overview'){
  if(current.kind==='creator')return <InstagramWorkspace key={current.participant_id} workspace={current.participant_id} page={page} onNavigate={onNavigate}/>
  if(!overview)return <section className="panel panel-spaced studio-load" aria-busy={!overviewFailed} role="status">{overviewFailed?'Workspace overview unavailable. Refresh to try again.':'Loading workspace overview…'}</section>
  return <><BrandOverview canonicalSide={current.kind} canonicalNegotiations={overview?.negotiations} brandName={name} dashboard={overview.view} campaigns={[]} applications={[]} negotiationRecords={[]} now={now} onNavigate={onNavigate}/>
   {overview?.coverage&&<section className="panel panel-spaced"><div className="panel-head intelligence-panel-head"><div>
    <h2 className="panel-title">Creator discovery</h2>
    <p className="panel-description">{overview.coverage.profiles} profiles in view · {commercialInstagramDisclosure?overview.coverage.measured+' with current shared follower counts':'Instagram sharing paused for provider review'}</p></div>
    <button className="small-button" onClick={()=>onNavigate('Discover Creators')}>Discover Creators</button></div></section>}
   {current.kind==='agent' && <div className="b01-dashboard-grid b01-secondary-grid">
    <UnavailablePanel title="Brand discovery" detail="Discover Brands visible to this Agent workspace." action="Discover brands" onAction={()=>onNavigate('Discover Brands')}/>
    <UnavailablePanel title="Professional connections" detail="Browse authorized professional profiles." action="Open directory" onAction={()=>onNavigate('Connections')}/>
   </div>}
  </>
 }
 const commercial=isCommercialIntelligence(current.kind,page)?commercialIntelligenceTab(page):undefined
 const creatorTab=current.kind==='creator'?(creatorBusinessTabs.find(item=>item===page)??businessAliases[page]):undefined
 const sections=pendingSections[page]??(commercial?pendingSections[commercial]:undefined)??[{title:page}]
 return <div data-workspace-page={page} className="studio-page">
  {page==='Messages'||page==='Notifications'?<h1 className="sr-only">{page}</h1>:<PageTitle eyebrow={leadUpper(current.kind)+' workspace / '+page} title={titles[page]??page} description={purpose(page)}/>}
  {commercial && <WorkspaceTabs label="Commercial intelligence" items={commercialIntelligenceTabs} active={commercial} currentLabel={page!==commercial?page:undefined} onSelect={tab=>onNavigate(tab==='Creator matching'?'Recommended Creators':tab)}/>}
  {creatorTab && <WorkspaceTabs label="Creator professional toolkit" items={creatorBusinessTabs} active={creatorTab} currentLabel={page!==creatorTab?page:undefined} onSelect={onNavigate}/>}
  {page==='Settings' && <ProfessionalSettings context={context}/>} 
  {page==='Portfolio activity'&&<PublicationActivity workspace={current.participant_id} go={onNavigate}/>}
  {page==='Copilot'&&<WorkspaceGuide kind={current.kind} go={onNavigate}/>}
  {insightPages.includes(page)&&<ContractInsights page={page} workspace={current.participant_id} go={onNavigate}/>}
  {notes&&<ProfessionalNotes key={current.participant_id+notes} workspace={current.participant_id} kind={notes}/>}
  {compare&&<CommercialAnalytics workspace={current.participant_id} page={page} key={current.participant_id+page} navigate={onNavigate}/>}
  {analytics&&<InstagramWorkspace key={current.participant_id+page} workspace={current.participant_id} page={page} onNavigate={onNavigate}/>}
  {portfolio && <AuthenticatedPortfolio workspace={current.participant_id} page={page}/>}
  {page==='Safety reports' && <AuthenticatedSafety creator={current.kind==='creator'} key={current.participant_id} workspace={current.participant_id}/>}
  {shortlists&&<AuthenticatedShortlists key={current.participant_id} workspace={current.participant_id} editable={current.member_role==='owner'}/>}
  {planning&&<AuthenticatedPlanning key={current.participant_id} workspace={current.participant_id} navigate={onNavigate}/>}
  {calendar&&<AuthenticatedCalendar key={current.participant_id} workspace={current.participant_id}/>}
  {opportunities && <AuthenticatedOpportunities key={current.participant_id} workspace={current.participant_id} onNavigate={onNavigate}/>}
  {applications && <AuthenticatedApplications key={current.participant_id} workspace={current.participant_id} creator={current.kind==='creator'} editable={current.kind==='creator'||current.member_role==='owner'}/>}
  {negotiations && <AuthenticatedNegotiations key={current.participant_id} workspace={current.participant_id} creator={current.kind==='creator'} name={name}/>}
  {execution && <AuthenticatedExecution key={current.participant_id} workspace={current.participant_id} side={current.kind} page={page} onNavigate={onNavigate}/>}
  {campaigns && <AuthenticatedCampaigns key={current.participant_id} workspace={current.participant_id} name={name} side={current.kind as 'brand'|'agent'} canEdit={current.member_role==='owner'}/>}
  {network && <AuthorizedConnections workspace={current.participant_id} side={current.kind} page={page}/>}
  {page==='Messages' && <AuthenticatedMessaging workspace={current.participant_id}/>}
  {finance&&<AuthenticatedFinance key={current.participant_id+page} workspace={current.participant_id} page={page}/>} 
  {page==='Access requests' && <section className="panel">{current.kind==='brand'?<a className="text-action" href={'/brand-verification?organization='+current.participant_id}>Open your access requests</a>:<><p>Verification requests are available to Brand organizations. Manage professional invitations in Connections.</p><button className="small-button" onClick={()=>onNavigate('Connections')}>Open connections</button></>}</section>}
  {page!=='Settings' && page!=='Access requests' && !integrated && <div className="authenticated-panels">{sections.map(section=>
   <UnavailablePanel key={section.title} {...section} detail={missing}/>
  )}</div>}
 </div>
}

function ProfessionalSettings({context}:{context:AuthenticatedWorkspaceContext}){
 const {current,profile}=context
 return <div className="authenticated-panels">
  <section className="panel studio-settings">
   <div><h2 className="panel-title">Appearance</h2><p className="panel-description">Saved in this browser. System follows your device settings.</p></div>
   <AppearancePicker/>
  </section>
  <section className="panel authenticated-profile">
   <nav aria-label="Account settings" className="campaign-card-actions">
   <a className="small-button" href="/account-recovery">Password recovery</a>
   {['Notifications','Subscription',...(current.kind==='creator'?['Sharing','View as Brand']:current.kind==='brand'?['Access requests']:[])].map(x=><a key={x} className="small-button" href={'/?'+new URLSearchParams({participant:current.participant_id,page:x})}>{x}</a>)}</nav>
   <div className="panel-head"><h2 className="panel-title">Professional profile</h2></div>
   {profile?<form className="demo-login-form" action={updateProfile}>
    <input type="hidden" name="participant" value={current.participant_id}/><input type="hidden" name="revision" value={profile.revision}/>
    {([['name','Display name',profile.display_name,140],['category','Professional category',profile.category,100],['location','Location',profile.location,200],['url','Professional link',profile.professional_url,512]] as const).map(([name,label,value,max])=>
     <label key={name} className="form-field">{label}<input className="form-control" name={name} defaultValue={value??''} required={name==='name'} maxLength={max} readOnly={current.member_role!=='owner'}/></label>)}
    <label className="form-field">Description<textarea className="form-control" name="description" defaultValue={profile.description} maxLength={4000} readOnly={current.member_role!=='owner'}/></label>
    {current.member_role==='owner' && <Button type="submit">Save profile</Button>}
   </form>:<p>A professional profile is unavailable for this workspace.</p>}
  </section>
 </div>
}

