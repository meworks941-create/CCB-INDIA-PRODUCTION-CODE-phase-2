'use client'
import {displayDate} from '@/lib/foundation/display-date'

import { releaseScope, isReleasedWorkspacePage } from '@/lib/release-scope'
import { commercialIntelligenceTab } from '@/lib/participants/commercial-navigation'
import {commercialWorkspaceLabel} from '@/lib/campaigns/identity'
import { PublishedCreatorProfile } from './published-creator-profile'
import { ReportButton } from './reporting'
import { ReputationSection } from './reputation'
import { useVisibleCreators, ConnectionActions } from './connections'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { ArrowRight, ArrowUpRight, Bookmark, Check, CircleHelp, Download, Eye, Filter, MapPin, MessageSquareText, Plus, Search, ShieldCheck, Sparkles, Users, WandSparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatINR, followerDemographics, initialContent, reachedDemographics, simulatedAffiliateRecords, verifiedCreatorProfile, type Application, type ApplicationStatus, type Campaign, type ContentItem, type CreatorProfile, type WorkspaceRole } from '@/lib/ccb-data'
import { campaignOwnerMatches } from '@/lib/campaigns/identity'
import { formatCampaignBudget, formatCampaignMoney, sumMoneyByCurrency, totalBudgetMoney } from '@/lib/campaigns/money'
import { projectCreatorOpportunity } from '@/lib/campaigns/projections'
import { campaignIsEditable, allowedCampaignTransitions } from '@/lib/campaigns/lifecycle'
import { plannedDeliverableTotals } from '@/lib/campaigns/requirements'
import { summarizeCampaigns } from '@/lib/campaigns/summary'
import { InteractionBars, PerformanceChart, type ChartMetric } from './charts'
import { brandPortfolioSearch, portfolioOwner } from '@/lib/portfolio-consumers'
import { type PortfolioProjection } from '@/lib/portfolio-projection'
import { BrandMatching } from './brand-matching'
import { CreatorEvaluation } from './creator-evaluation'
import type { Outcomes } from '@/lib/creator-evaluation/delivery'
import { CreatorComparison } from './creator-comparison'
import type { ComparisonProfile } from '@/lib/creator-comparison/model'
import { compareCurrentBrief } from '@/lib/creator-comparison/matching'
import { buildIndex } from '@/lib/discovery/search'
import { candidates, engagementCohort } from '@/lib/brand-matching/features'
import type { Rule } from '@/lib/brand-matching/brief'
import { CreatorSearch } from './creator-search'
import { CreatorPortfolio } from './creator-portfolio'
import { IntelligenceWorkspace } from './intelligence-workspace'
import { CreatorBusinessWorkspace } from './creator-business-workspace'
import { isValidDateOnly } from '@/lib/opportunity-intelligence'
import { niceDate } from './insight-kit'
import { ApplicationReview } from './application-review'
import { enabled as sharedNotificationsEnabled } from '@/lib/notifications/policy'
import { allowedApplicationTransitions } from '@/lib/opportunity-applications'
import type { DecisionRequest, PlanReference, validateDecision } from '@/lib/application-review'
import { CampaignPlanning } from './campaign-planning'
import { BrandIntelligenceWorkspace } from './brand-intelligence-workspace'
import {actorFeature} from '@/lib/entitlements/local'
import {usePlan} from './subscription'
import { ContentStudio, studioPages } from './content-studio'
import { ownProfile } from './content-intelligence'
import { kolkataToday, Section } from './insight-kit'
import { analyzeContent, prepareContent } from '@/lib/content-intelligence/engine'
import type { Activity } from '@/lib/content-studio/publisher'
import type { StudioState } from '@/lib/content-studio/storage'
import type { CollaborationRecord, ProfessionalDemoState } from '@/lib/professional-data'
import { collaborationCalendarEntries, type CollaborationCalendarEntry } from '@/lib/collaborations/calendar'
import { portfolioPath, type PortfolioProfile } from '@/lib/portfolio-data'
import type { ActionOperation } from '@/lib/action-center/engine'
import type { ActionPreferences, ActionState, ActionSummaryCounts, PrioritizedAction } from '@/lib/action-center/contracts'
import type { PreferencePatch } from '@/lib/action-center/settings'
import { CreatorAccountSettingsPage, CreatorActionCenterPage } from './action-center-pages'
import { MarketFinder } from './market-finder'
import { AreasToImprove } from './areas-to-improve'
import { NegotiationWorkspace } from './negotiation-workspace'
import { summarizeNegotiations } from '@/lib/collaborations/negotiation'
import { projectNegotiationCampaign } from '@/lib/collaborations/negotiation'
import type { BrandDashboardProjection, DashboardMetric } from '@/lib/brand-dashboard'
import { createShortlist, maxShortlistBulkCreators, resolveMemberships, shortlistSummary, shortlistView, withinAvailableRange, type CreatorShortlist } from '@/lib/creator-shortlists/model'

type WorkspacePagesProps = {
  applicationPool?:ReturnType<typeof import('@/lib/planning/prepare').prepareDirectory>
  planningReference:PlanReference|null
  onPlanningReference:(reference:PlanReference)=>void
  onDecideApplications:(request:DecisionRequest,confirmed?:boolean)=>ReturnType<typeof validateDecision>
  role: WorkspaceRole
  brandPortfolio: PortfolioProjection | null
  brandDashboard: BrandDashboardProjection | null
  portfolio?: PortfolioProfile
  onPortfolioChange: (portfolio: PortfolioProfile) => void
  onNavigate: (page: string, searchQuery?: string) => void
  onReset: () => void
  page: string
  brandName: string
  dateRange: string
  onDateRangeChange: (range: string) => void
  searchQuery: string
  onSearchHandled: () => void
  campaigns: Campaign[]
  applications: Application[]
  content: ContentItem[]
  savedCreatorIds: string[]
  shortlists: CreatorShortlist[]
  comparedCreatorIds: string[]
  comparisonDirectory: ReadonlyMap<string,ComparisonProfile>
  evaluationDeliveries: ReadonlyMap<string,Outcomes>
  comparisonDate: string
  onToggleCompare: (creatorId: string) => void
  onCompareSelected: (creatorIds:string[], keepExisting?:boolean) => boolean
  onCreateShortlist: (name:string,campaignId:string|null)=>boolean
  onUpdateShortlist: (id:string,creatorIds:string[],operation:'add'|'remove')=>boolean|number
  onDeleteShortlist: (id:string)=>boolean
  onCreatePost: (date?: string, post?: ContentItem) => void
  onUpdateContent: (id: string, updates: Partial<ContentItem>) => void
  onDuplicateContent: (item: ContentItem) => void
  onCreateCampaign: () => void
  onEditCampaign: (campaign: Campaign) => void
  onSaveCreator: (creatorId: string) => void
  onRemoveSavedCreators: (creatorIds: string[]) => boolean
  onApplyCampaign: (campaignId: string, proposedFee: number, creatorId?: string) => boolean
  onCampaignStatus: (campaignId: string, status: Campaign['status']) => void
  onApplicationStatus: (applicationId: string, status: ApplicationStatus) => void
  onInvitationResponse: (applicationId: string, decision: 'accept' | 'decline') => void
  onInvitationWithdraw: (applicationId: string) => void
  onSubmitOffer: (applicationId: string, terms: unknown, expectedRevision: number) => boolean
  onAcceptOffer: (applicationId: string, expectedRevision: number, availabilityConfirmed: boolean, requirementsConfirmed: boolean) => void
  onDeclineNegotiation: (applicationId: string, expectedRevision: number) => void
  negotiationRecords: CollaborationRecord[]
  onInviteCreator: (creator: Pick<CreatorProfile, 'id' | 'name' | 'rate'>, campaignId?: string) => void
  onExport: () => void
  onToast: (message: string) => void
  professional: ProfessionalDemoState
  onProfessionalChange: (update: (current: ProfessionalDemoState) => ProfessionalDemoState) => void
  studio: StudioState
  studioStart: number
  onStudioChange: (change: (current: StudioState) => StudioState) => void
  onStudioRecord: (record: Activity) => void
  actionState: ActionState
  actionItems: readonly PrioritizedAction[]
  actionCounts: ActionSummaryCounts
  actionNow: string
  actionPreferences: ActionPreferences
  onActionOperation: (id: string, operation: ActionOperation) => void
  onSaveActionPreferences: (patch: PreferencePatch) => boolean
  onSaveCreatorTimezone: (timezone: string) => boolean
}

const discoveryStopWords = new Set(['find', 'creator', 'creators', 'in', 'from', 'with', 'the', 'for', 'under', 'below', 'within', 'near', 'and', 'primarily', 'audience', 'audiences', 'reached', 'reach', 'indian', 'india', 'followers', 'follower', 'budget'])

export function PageTitle({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: ReactNode }) {
  return <div className="page-title-row"><div>{eyebrow&&<div className="breadcrumb">{eyebrow}</div>}<h1 className="page-title">{title}</h1>{description&&<p className="page-subtitle">{description}</p>}</div>{action && <div className="title-actions">{action}</div>}</div>
}

function Kpi({ label, value, note }: { label: string; value: string; note: string }) {
  return <article className="kpi-card"><div className="kpi-label">{label}</div><div className="kpi-value no-indent">{value}</div><div className="kpi-change"><ArrowUpRight size={13} />{note}</div></article>
}

function Avatar({ creator }: { creator: CreatorProfile }) {
  return <div className={`creator-avatar ${creator.source === 'verified-demo' ? 'creator-avatar-photo' : ''}`} aria-hidden="true">{creator.source === 'verified-demo' ? <img src="/images/wealthcrafter-portrait.png" alt="" loading="lazy" /> : creator.name.split(' ').map((part) => part[0]).join('')}</div>
}

function CreatorCard({ creator, saved, onSaveCreator, onToast, brandName, onViewProfile, compareSelected = false, onCompare }: { creator: CreatorProfile; saved: boolean; onSaveCreator: () => void; onToast: (message: string) => void; brandName?: string; onViewProfile?: () => void; compareSelected?: boolean; onCompare?: () => void }) {
  return <article className="creator-card">
    <div className="creator-card-top"><Avatar creator={creator} /><div className="creator-main"><h3>{creator.name}</h3><p>{creator.handle}</p></div><button className={`bookmark-button ${saved ? 'saved' : ''}`} aria-label={saved ? `${creator.name} is saved` : `Save ${creator.name}`} aria-pressed={saved} disabled={saved} onClick={onSaveCreator}><Bookmark size={15} fill={saved ? 'currentColor' : 'none'} /></button></div>
    <div className="creator-tags"><span className="creator-tag">{creator.category}</span><span className="creator-tag">{creator.language}</span><span className="creator-tag"><MapPin size={10} /> {creator.city}</span></div>
    <div className="creator-stats"><div className="creator-stat"><strong>{new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(creator.followers)}</strong><span>Followers</span></div><div className="creator-stat"><strong>{creator.engagement}%</strong><span>Engagement</span></div><div className="creator-stat"><strong>{formatINR(creator.rate)}</strong><span>Indicative rate</span></div></div>
    <div className="creator-card-actions"><span className="availability"><span className="availability-dot" />{creator.availability}</span><div className="creator-card-actions-buttons">{onCompare && <button type="button" className={`small-button ${compareSelected ? 'primary' : ''}`} aria-pressed={compareSelected} onClick={onCompare}>{compareSelected ? 'In comparison' : 'Compare'}</button>}<button className="small-button primary" onClick={() => onViewProfile ? onViewProfile() : onToast(`Demo profile opened for ${creator.name}`)}>View profile</button></div></div>
  </article>
}

function SavedCreatorCard({ creator, saved, compared, onSave, onRemoveSaved, onCompare, onViewProfile }: { creator: CreatorProfile; saved: boolean; compared: boolean; onSave: () => void; onRemoveSaved: () => void; onCompare: () => void; onViewProfile: () => void }) {
  return <article className="creator-card b06-saved-card">
    <div className="creator-card-top"><Avatar creator={creator} /><div className="creator-main"><h3>{creator.name}</h3><p>{creator.handle}</p></div>
      <button className={`bookmark-button ${saved ? 'saved' : ''}`} title={saved ? 'Remove from the general Saved Creators list' : 'Add to the general Saved Creators list'} aria-label={saved ? `Remove ${creator.name} from saved creators` : `Save ${creator.name}`} aria-pressed={saved} onClick={saved?onRemoveSaved:onSave}><Bookmark size={15} fill={saved ? 'currentColor' : 'none'} /></button></div>
    <div className="creator-tags"><span className="creator-tag">{creator.category}</span><span className="creator-tag">{creator.language}</span><span className="creator-tag"><MapPin size={10} /> {creator.city}</span></div>
    <p className="field-hint">Fictional marketplace demo listing. This profile has no shared analytics.</p>
    <div className="creator-card-actions"><span className="availability">Saved creator</span><div className="creator-card-actions-buttons">
      <button type="button" className="small-button" aria-pressed={compared} onClick={onCompare}>{compared ? 'In comparison' : 'Compare'}</button>
      <button type="button" className="small-button primary" onClick={onViewProfile}>View profile</button>
    </div></div>
  </article>
}

function CreatorProfilePreview({ onEvaluate, creator, compared, onCompare, saved, onClose, onSave, onRemoveSaved, onInvite, onToast }: { onEvaluate?:()=>void; creator: CreatorProfile; compared:boolean; onCompare:()=>void; saved: boolean; onClose: () => void; onSave: () => void; onRemoveSaved: () => void; onInvite: () => void; onToast: (message: string) => void }) {
  return <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><aside className="drawer creator-profile-drawer" role="dialog" aria-modal="true" aria-labelledby="creator-profile-title"><div className="drawer-head"><div className="creator-profile-heading"><Avatar creator={creator} /><div><h2 id="creator-profile-title">{creator.name}</h2><p className="panel-description">{creator.handle} Ãƒâ€šÃ‚Â· {creator.source === 'verified-demo' ? 'verified demo creator profile' : 'fictional marketplace demo'}</p></div></div><button className="drawer-close" onClick={onClose} aria-label="Close creator profile">ÃƒÆ’Ã¢â‚¬â€</button></div><div className="creator-profile-tags"><span>{creator.category}</span><span>{creator.language}</span><span>{creator.city}, {creator.state}</span></div><div className="creator-profile-kpis"><div><strong>{new Intl.NumberFormat('en-IN').format(creator.followers)}</strong><span>{creator.source === 'verified-demo' ? 'Verified followers' : 'Declared followers'}</span></div><div><strong>{creator.engagement}%</strong><span>{creator.source === 'verified-demo' ? 'Calculated Ãƒâ€šÃ‚Â· verified sample' : 'Modeled engagement'}</span></div><div><strong>{new Intl.NumberFormat('en-IN').format(creator.medianViews)}</strong><span>{creator.source === 'verified-demo' ? 'Verified sample median' : 'Modeled median views'}</span></div><div><strong>{formatINR(creator.rate)}</strong><span>Indicative rate</span></div></div><section className="profile-intel-section"><h3>Audience relevance</h3><p>{creator.city} location, {creator.category.toLowerCase()} category and {creator.language} language are profile-declared matching signals. Private demographics and exact campaign audience overlap are not available.</p></section><section className="profile-intel-section"><h3>Content & growth intelligence</h3><p>Median views and engagement are simulated profile indicators. Historical growth, per-post watch time, reach quality and collaboration reliability are unavailable for this {creator.source === 'verified-demo' ? 'demo account' : 'fictional profile'}.</p></section><div className="creator-profile-actions">{onEvaluate&&<button className="small-button" onClick={onEvaluate}>Evaluate creator</button>}<button className="small-button" aria-pressed={compared} onClick={onCompare}>{compared ? 'Compared' : 'Compare'}</button><button className="small-button" aria-pressed={saved} onClick={()=>{if(saved){onRemoveSaved();onToast('Creator removed from the general Saved Creators list.')}else onSave()}}>{saved ? 'Remove from saved' : 'Save creator'}</button>{creator.source === 'verified-demo' ? <a className="small-button" href={portfolioPath(creator.handle)} target="_blank" rel="noreferrer">Public portfolio</a> : <button className="small-button" onClick={() => onToast('This fictional profile has no public portfolio URL attached.')}>Portfolio unavailable</button>}<button className="small-button primary" onClick={onInvite}>Invite to campaign</button></div><ReputationSection key={creator.id} party={{ side: 'creator', id: creator.id }} /><ReportButton target={{ kind:'profile',party:{side:'creator',id:creator.id} }} label="Report profile"/><ConnectionActions id={creator.id}/></aside></div>
}

function ApplicationStepControls({ role, application, onStatusChange }: { role: WorkspaceRole; application: Application; onStatusChange: (id: string, status: ApplicationStatus) => void }) {
  const primaryStep: Partial<Record<ApplicationStatus, { label: string; next: ApplicationStatus }>> = role === 'brand'
    ? { 'Under review': { label: 'Shortlist', next: 'Shortlisted' }, Submitted: { label: 'Approve deliverable', next: 'Approved' }, Published: { label: 'Complete collaboration', next: 'Completed' } }
    : { Invited: { label: 'Accept invitation', next: 'Accepted' }, Accepted: { label: 'Start negotiation', next: 'Negotiating' }, 'Agreement sent': { label: 'Confirm agreement', next: 'In progress' }, 'In progress': { label: 'Submit deliverable', next: 'Submitted' }, 'Revision requested': { label: 'Resubmit deliverable', next: 'Submitted' }, Approved: { label: 'Simulate publication', next: 'Published' } }
  const candidate = primaryStep[application.status]
  const step = candidate?.next === 'Published' && !releaseScope.instagramPublishing ? undefined : candidate
  const history = application.stageHistory ?? []
  return <div className="application-step-controls">{role === 'brand' && application.status === 'Shortlisted' ? <><button className="small-button primary" onClick={() => onStatusChange(application.id, 'Accepted')}>Accept creator</button><button className="small-button" onClick={() => onStatusChange(application.id, 'Rejected')}>Decline</button></> : role === 'brand' && application.status === 'Submitted' ? <><button className="small-button primary" onClick={() => onStatusChange(application.id, 'Approved')}>Approve</button><button className="small-button" onClick={() => onStatusChange(application.id, 'Revision requested')}>Request revision</button></> : step ? <button className="small-button primary" onClick={() => onStatusChange(application.id, step.next)}>{step.label}</button> : <span className="field-hint">{application.status === 'Completed' ? 'Collaboration complete' : application.status === 'Published' ? role === 'brand' ? 'Confirm final completion' : 'Simulated publication complete' : application.status === 'Rejected' ? 'Application closed' : application.status === 'Shortlisted' ? 'Awaiting brand decision' : application.status === 'Under review' ? 'Waiting for brand review' : 'Waiting for the next workspace action'}</span>}
    <details className="application-history"><summary>Stage history</summary>{history.length ? <ol>{history.map((event, index) => <li key={`${event.at}-${event.status}-${index}`}><strong>{event.status}</strong><span>{event.note}</span><time dateTime={event.at}>{new Date(event.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</time></li>)}</ol> : <p className="field-hint">This seeded record has no earlier stage timestamps. New changes will be recorded here.</p>}</details>
  </div>
}

function CollaborationBoard({ applications, role, onStatusChange }: { applications: Application[]; role: WorkspaceRole; onStatusChange: (id: string, status: ApplicationStatus) => void }) {
  const columns: { title: string; statuses: ApplicationStatus[] }[] = [
    { title: 'Review', statuses: ['Invited', 'Under review'] },
    { title: 'Selected & agreement', statuses: ['Shortlisted', 'Accepted', 'Negotiating', 'Agreement sent'] },
    { title: 'Production', statuses: ['In progress', 'Submitted', 'Revision requested'] },
    { title: 'Complete', statuses: ['Approved', 'Published', 'Completed', 'Rejected'] },
  ]
  return <div className="collab-board">{columns.map((column) => { const rows = applications.filter((application) => column.statuses.includes(application.status)); return <section className="collab-stage-column" key={column.title}><div className="collab-stage-heading"><h3>{column.title}</h3><span>{rows.length}</span></div>{rows.length ? rows.map((application) => <article className="collab-stage-card" key={application.id}><span className={`status-pill ${application.status.toLowerCase().replaceAll(' ', '-')}`}>{application.status}</span><strong>{role === 'creator' ? application.brand : application.creator}</strong><span>{application.campaign}</span><span className="collab-card-rate">{formatINR(application.rate)}</span><ApplicationStepControls role={role} application={application} onStatusChange={onStatusChange} /></article>) : <div className="collab-stage-empty">No records</div>}</section> })}</div>
}

function metricText(metric: DashboardMetric): string {
  return metric.availability === 'available' && metric.value !== null ? String(metric.value) : 'Unavailable'
}

function formatCommitted(minor:string) {
  const amount=BigInt(minor)
  return '₹'+(amount/BigInt(100)).toLocaleString('en-IN')+'.'+String(amount%BigInt(100)).padStart(2,'0')
}
import {StudioLead} from './studio'
export function BrandOverview({ history,brandName, dashboard, campaigns, applications, negotiationRecords, now, onNavigate, canonicalNegotiations, canonicalSide }: {
  canonicalNegotiations?: {pendingInvitations:number;offersAwaitingResponse:number;agreementsAwaitingConfirmation:number;confirmedCollaborations:number;upcomingDeadlines:number;committed:string}
  history?: import('react').ReactNode
  canonicalSide?: 'brand' | 'agent'
  brandName: string
  dashboard: BrandDashboardProjection | null
  campaigns: Campaign[]
  applications: Application[]
  negotiationRecords: CollaborationRecord[]
  now: string
  onNavigate: (page: string, context?:string) => void
}) {
  const workspaceLabel = canonicalSide==='agent'?'Agency workspace':canonicalSide==='brand'?'Brand workspace':commercialWorkspaceLabel(brandName)
  const agent = workspaceLabel === 'Agency workspace'
  const negotiationSummary = useMemo(() => summarizeNegotiations({ role: 'brand', accountId: brandName, applications, campaigns, records: negotiationRecords, now }), [applications, brandName, campaigns, negotiationRecords, now])
  if (!dashboard) return <section className="panel"><strong>{commercialWorkspaceLabel(brandName)} overview unavailable</strong><p className="panel-description">The current workspace could not be resolved.</p></section>
  const metrics: [string, DashboardMetric, string][] = [
    ['Active campaigns', dashboard.summary.activeCampaigns, 'Open or active campaign records'],
    ['Shortlisted creators', dashboard.summary.shortlistedCreators, 'Saved creators and shortlisted applications, deduplicated'],
    ['Applications received', dashboard.summary.receivedApplications, 'Creator applications; invitations excluded'],
    ['Applications awaiting decision', dashboard.summary.applicationsAwaitingDecision, 'Review and shortlist decisions'],
    ['Ongoing collaborations', dashboard.summary.ongoingCollaborations, 'From the shared application lifecycle'],
    ['Upcoming deadlines', dashboard.summary.upcomingDeadlines, 'Active campaign and scoped deliverable dates'],
    ['Overdue commitments', dashboard.summary.overdueCommitments, 'Open campaign and scoped deliverable dates'],
  ]
  const allBusinessRecordsEmpty = dashboard.sources.campaigns === 'available' && dashboard.sources.applications === 'available'
    && dashboard.campaigns.length === 0 && dashboard.summary.receivedApplications.value === 0
  const campaignRows = dashboard.campaigns.slice(0, 5)
  const activityState = dashboard.sources.activity
  const tasks = [
    {label:'Applications',page:'Applications',metric:dashboard.summary.applicationsAwaitingDecision},
    {label:'Content approvals',page:'Content Approvals',metric:dashboard.summary.awaitingContentReview},
  ]
  const actionsList=[
    ...tasks.map(t=>({label:t.label,page:t.page,count:t.metric.availability==='available'?t.metric.value:null})),
    {label:'Offers awaiting response',page:'Collaborations',count:canonicalNegotiations?.offersAwaitingResponse},
    {label:'Agreements to confirm',page:'Collaborations',count:canonicalNegotiations?.agreementsAwaitingConfirmation},
    {label:'Upcoming deadlines',page:'Content Calendar',count:canonicalNegotiations?.upcomingDeadlines},
  ]
  const actionable=actionsList.filter(item=>item.count!=null&&item.count>0)
  const incomplete=actionsList.some(item=>item.count==null||!Number.isSafeInteger(item.count)||item.count<0)
  const actions=<div className="b01-action-list">
   {actionable.map(item=><button key={item.label} type="button" className="text-action" onClick={()=>onNavigate(item.page)}>{item.label} · {item.count}</button>)}
   {incomplete?'Some action records are unavailable.':!actionable.length?'Nothing needs action.':null}
  </div>
  return <>
    {canonicalSide?<StudioLead side={canonicalSide} go={onNavigate} queue={dashboard.summary.applicationsAwaitingDecision.value}/>:<PageTitle eyebrow={workspaceLabel+" / Overview"} title={brandName} description="Campaigns, creator activity and decisions that need your attention." action={<Button variant="outline" size="sm" onClick={() => onNavigate('Campaigns')}>View campaigns <ArrowRight data-icon="inline-end" /></Button>} />}
    <div className="b01-demo-notice" hidden={!!canonicalSide}><span>{canonicalSide ? 'Authenticated workspace' : 'Local demo workspace'}</span>{canonicalSide ? <span>Campaigns and agreements reflect current workspace records.</span> : <span>Summaries use shared campaign and application records. {agent ? 'No live provider account is connected.' : 'No live Brand provider account is connected.'}</span>}</div>
    <section className="b01-metric-grid" aria-label="Business overview">
      {metrics.map(([label, value, note]) => <article className={`b01-metric ${label === 'Overdue commitments' && value.value ? 'is-attention' : ''}`} key={label}>
        <span className="b01-metric-label">{label}</span><strong>{metricText(value)}</strong><span className="b01-metric-note">{value.availability === 'available' ? note : 'This source is not available in the current workspace.'}</span>
      </article>)}
    </section>
    {allBusinessRecordsEmpty && <section className="b01-empty-banner"><div><strong>Your {commercialWorkspaceLabel(brandName)} is ready</strong><span>Campaigns and creator applications will appear here when they are added.</span></div><button className="small-button primary" onClick={() => onNavigate('Discover Creators')}>Explore creators <ArrowRight size={13} /></button></section>}
    <div className="b01-dashboard-grid">
      <section className="panel b01-panel">
        <div className="panel-head"><div><h2 className="panel-title">Campaigns</h2><p className="panel-description">Status, creator participation and available delivery progress.</p></div><button className="text-action" onClick={() => onNavigate('Campaigns')}>All campaigns <ArrowRight size={13} /></button></div>
        {dashboard.sources.campaigns === 'unavailable' ? <div className="b01-compact-empty">Campaign records are unavailable.</div>
          : campaignRows.length ? <div className="b01-campaign-list">{campaignRows.map((campaign) => <div className="b01-campaign-row" key={campaign.id}>
            <button type="button" className="b01-campaign-main" onClick={() => onNavigate('Campaigns')}><strong>{campaign.title}</strong><span>{campaign.creatorCount === null ? 'Creator participation unavailable' : `${campaign.creatorCount} creator${campaign.creatorCount === 1 ? '' : 's'} in the pipeline`}{campaign.awaitingDecisionCount ? ` · ${campaign.awaitingDecisionCount} awaiting a decision` : ''}</span>
              {canonicalSide&&campaign.deliveryProgress&&campaign.deliveryProgress.total>0&&<progress aria-label="Deliverables completed" value={campaign.deliveryProgress.completed} max={campaign.deliveryProgress.total}/>}
              <small>{campaign.deliveryProgress ? `${campaign.deliveryProgress.completed} of ${campaign.deliveryProgress.total} agreed deliverables complete` : campaign.ongoingCollaborationCount === null ? 'Progress unavailable' : campaign.ongoingCollaborationCount ? `${campaign.ongoingCollaborationCount} ongoing collaboration${campaign.ongoingCollaborationCount === 1 ? '' : 's'} · delivery progress unavailable` : 'Delivery progress unavailable'}</small></button>
            <span className="b01-campaign-state"><span className={`status-pill ${campaign.status.toLowerCase()}`}>{campaign.status}</span>{['Open', 'Active'].includes(campaign.status) && <button className="small-button" onClick={() => onNavigate('Saved Creators')}>Manage shortlist</button>}<small>{campaign.deadline ? campaign.deadlineState === 'overdue' ? `Overdue · ${displayDate(campaign.deadline)}` : campaign.deadlineState === 'terminal' ? `Closed · ${displayDate(campaign.deadline)}` : `Due · ${displayDate(campaign.deadline)}` : 'Deadline unavailable'}</small></span>
          </div>)}</div> : <div className="b01-compact-empty">No campaign records are available for this Brand yet.</div>}
      </section>
      <section className="panel b01-panel">
        <div className="panel-head"><div><h2 className="panel-title">Attention & actions</h2><p className="panel-description">Deadlines first, followed by outstanding {agent ? 'Agency' : 'Brand'} decisions.</p></div><button className="text-action" onClick={() => onNavigate('Applications')}>Applications <ArrowRight size={13} /></button></div>
        {dashboard.actions.length ? <div className="b01-action-list">{dashboard.actions.slice(0, 6).map((action) => <button type="button" className={`b01-action urgency-${action.urgency}`} key={action.id} onClick={() => onNavigate(action.destination)}>
          <span className="b01-action-marker" aria-hidden="true" /><span className="b01-action-copy"><strong>{action.title}</strong><small>{action.detail}</small></span><span className="b01-action-date">{action.deadline ?? 'Review'}</span><ArrowRight size={14} aria-hidden="true" />
        </button>)}</div> : <div className="b01-compact-empty">{canonicalSide?actions:'No outstanding actions in the available records.'}</div>}
      </section>
    </div>
    <section className="panel b01-panel" aria-label="Invitation and agreement summary" data-testid="b10-summary">
      <div className="panel-head"><div><h2 className="panel-title">Invitations & agreements</h2><p className="panel-description">{agent ? 'Agency' : 'Brand'} invitations, offers and signed agreements.</p></div><button className="text-action" onClick={() => onNavigate('Collaborations')}>Open collaborations <ArrowRight size={13} /></button></div>
      <div className="b01-recruitment-grid">
        <div><span>Pending invitations</span><strong>{canonicalSide ? canonicalNegotiations?.pendingInvitations ?? 'Unavailable' : negotiationSummary.pendingInvitations}</strong></div>
        <div><span>Offers awaiting response</span><strong>{canonicalSide ? canonicalNegotiations?.offersAwaitingResponse ?? 'Unavailable' : negotiationSummary.offersAwaitingResponse}</strong></div>
        <div><span>Awaiting confirmation</span><strong>{canonicalSide ? canonicalNegotiations?.agreementsAwaitingConfirmation ?? 'Unavailable' : negotiationSummary.agreementsAwaitingConfirmation}</strong></div>
        <div><span>{canonicalSide?'Agreed collaborations':'Agreed demo collaborations'}</span><strong>{canonicalSide ? canonicalNegotiations?.confirmedCollaborations ?? 'Unavailable' : negotiationSummary.confirmedCollaborations}</strong></div>
        <div><span>Next 7 days</span><strong>{canonicalSide ? canonicalNegotiations?.upcomingDeadlines ?? 'Unavailable' : negotiationSummary.upcomingDeadlines}</strong><small>Invitation or offer expiries</small></div>
        <div><span>Committed amounts</span><strong>{canonicalSide ? canonicalNegotiations ? formatCommitted(canonicalNegotiations.committed) : 'Unavailable' : negotiationSummary.commitmentsUnavailable ? 'Partially unavailable' : negotiationSummary.committedByCurrency.length ? negotiationSummary.committedByCurrency.map((amount) => formatCampaignMoney(amount)).join(' · ') : 'None recorded'}</strong><small>Agreed terms only · not payment</small></div>
      </div>
    </section>
    <section className="panel b01-panel b01-campaign-planning" aria-label="Campaign planning summary">
      <div className="panel-head"><div><h2 className="panel-title">Campaign planning</h2><p className="panel-description">Planned amounts and work remain separate from commitments and completed outcomes.</p></div><button className="text-action" onClick={() => onNavigate('Campaigns')}>Manage campaigns <ArrowRight size={13} /></button></div>
      <div className="b01-recruitment-grid">
        <div><span>Draft campaigns</span><strong>{metricText(dashboard.summary.draftCampaigns)}</strong></div>
        <div><span>Published opportunities</span><strong>{metricText(dashboard.summary.publishedOpportunities)}</strong></div>
        <div><span>Planned deliverables</span><strong>{metricText(dashboard.summary.plannedDeliverables)}</strong></div>
        <div><span>Specified campaign budget</span><strong>{dashboard.specifiedCampaignBudgets.availability === 'available' && dashboard.specifiedCampaignBudgets.totals.length
          ? dashboard.specifiedCampaignBudgets.totals.map((money) => formatCampaignMoney(money)).join(' · ')
          : dashboard.specifiedCampaignBudgets.availability === 'unavailable' ? 'Unavailable' : 'No budget specified'}</strong><small>By currency · not spending</small></div>
      </div>
    </section>
    <div className="b01-dashboard-grid b01-secondary-grid">
      <section className="panel b01-panel">
        <div className="panel-head"><div><h2 className="panel-title">Creator recruitment</h2><p className="panel-description">Application stages from the shared lifecycle.</p></div><button className="text-action" onClick={() => onNavigate('Applications')}>Open applications <ArrowRight size={13} /></button></div>
        <div className="b01-recruitment-grid">
          {[
            ['Received', dashboard.summary.receivedApplications], ['Awaiting decision', dashboard.summary.applicationsAwaitingDecision],
            ['Accepted', dashboard.summary.acceptedApplications], ['Rejected', dashboard.summary.rejectedApplications],
            ['Awaiting content review', dashboard.summary.awaitingContentReview],
          ].map(([label, value]) => <div key={label as string}><span>{label as string}</span><strong>{metricText(value as DashboardMetric)}</strong></div>)}
        </div>
      </section>
      <section className="panel b01-panel">
        <div className="panel-head"><div><h2 className="panel-title">Recent activity</h2><p className="panel-description">{canonicalSide?'Accepted agreements and current completion status.':'Timestamped application and collaboration events.'}</p></div></div>
        {history??(dashboard.activity.length ? <ol className="b01-activity-list">{dashboard.activity.slice(0, 5).map((event) => <li key={event.id}><span><strong>{event.title}</strong><small>{event.detail}</small></span><time dateTime={event.at}>{new Date(event.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })}</time></li>)}</ol>
          : <div className="b01-compact-empty">{activityState === 'available' ? 'No timestamped activity has been recorded yet.' : activityState === 'partial' ? 'Some activity sources are unavailable.' : 'Activity records are unavailable.'}</div>)}
      </section>
    </div>
  </>
}

function PublishedCreatorCard({ profile, saved, compared, onSave, onCompare, onOpen }: {
  profile: PortfolioProjection; saved?: boolean; compared?: boolean; onSave?: () => void; onCompare?: () => void; onOpen?: () => void
}) {
  return <article className="creator-card">
    <div className="creator-card-top"><div className="creator-avatar" aria-hidden="true">{profile.name.slice(0, 2)}</div>
      <div className="creator-main"><h3>{profile.name}</h3><p>{profile.handle}</p></div></div>
    <p>{profile.headline}</p>
    <div className="creator-tags">{profile.categories.map(category => <span key={category} className="creator-tag">{category}</span>)}</div>
    <div className="creator-card-actions"><div className="creator-card-actions-buttons">
      {onSave && <button className="small-button" aria-pressed={saved} disabled={saved} onClick={onSave}>{saved ? 'Saved' : 'Save'}</button>}
      {onCompare && <button className="small-button" aria-pressed={compared} onClick={onCompare}>{compared ? 'Compared' : 'Compare'}</button>}
      {onOpen ? <button className="small-button primary" onClick={onOpen}>View portfolio</button>
        : <a className="small-button primary" href={portfolioPath(profile.handle)}>View portfolio</a>}
    </div></div>
  </article>
}

function CreatorDiscovery({ evaluationDeliveries, comparisonDirectory, comparisonDate, brandPortfolio, page, brandName, campaigns, savedCreatorIds, shortlists, comparedCreatorIds, onSaveCreator, onRemoveSavedCreators, onToggleCompare, onCompareSelected, onCreateShortlist, onUpdateShortlist, onDeleteShortlist, onInviteCreator, onNavigate, onToast, initialSearch, onSearchHandled }: { evaluationDeliveries:ReadonlyMap<string,Outcomes>; comparisonDirectory:ReadonlyMap<string,ComparisonProfile>; comparisonDate:string; brandPortfolio: PortfolioProjection | null; page: string; brandName: string; campaigns: Campaign[]; savedCreatorIds: string[]; shortlists:CreatorShortlist[]; comparedCreatorIds: string[]; onSaveCreator: (id: string) => void; onRemoveSavedCreators: (ids: string[]) => boolean; onToggleCompare: (id: string, replace?:string) => void; onCompareSelected:(ids:string[],keepExisting?:boolean)=>boolean; onCreateShortlist:(name:string,campaignId:string|null)=>boolean; onUpdateShortlist:(id:string,ids:string[],operation:'add'|'remove')=>boolean|number; onDeleteShortlist:(id:string)=>boolean; onInviteCreator: (creator: Pick<CreatorProfile, 'id' | 'name' | 'rate'>, campaignId: string) => void; onNavigate: (page: string, context?:string) => void; onToast: (message: string) => void; initialSearch: string; onSearchHandled: () => void }) {
  const creators = useVisibleCreators()
  const [query, setQuery] = useState('')
  useEffect(() => { if (initialSearch) { setQuery(initialSearch); onSearchHandled() } }, [initialSearch, onSearchHandled])
  const [category, setCategory] = useState('All categories')
  const [language, setLanguage] = useState('All languages')
  const [city, setCity] = useState('All cities')
  const [minimumFollowers, setMinimumFollowers] = useState('')
  const [maximumFollowers, setMaximumFollowers] = useState('')
  const [maximumRate, setMaximumRate] = useState('')
  const [minimumEngagement,setMinimumEngagement] = useState('')
  const [availability, setAvailability] = useState('Any availability')
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false)
  const [sortBy, setSortBy] = useState('recommended')
  const access=usePlan()
  const [viewMode, setViewMode] = useState<'Grid' | 'Table'>('Grid')
  const [shortlistFilter,setShortlistFilter] = useState('saved')
  const [shortlistName,setShortlistName] = useState('')
  const [shortlistCampaign,setShortlistCampaign] = useState('')
  const [shortlistTarget,setShortlistTarget] = useState('')
  const [selectedShortlistCreators,setSelectedShortlistCreators] = useState<string[]>([])
  const shortlistMemberships = useMemo(()=>{
    const current=new Map<string,readonly string[]>()
    current.set('saved',resolveMemberships(savedCreatorIds,comparisonDirectory))
    for(const list of shortlists) current.set(list.id,resolveMemberships(list.creatorIds,comparisonDirectory))
    return current
  },[savedCreatorIds,shortlists,comparisonDirectory])
  const allShortlistIds=useMemo(()=>[...new Set([...shortlistMemberships.values()].flat())],[shortlistMemberships])
  const activeShortlistIds=useMemo(()=>shortlistFilter==='all' ? allShortlistIds : shortlistMemberships.get(shortlistFilter) ?? [],[shortlistFilter,allShortlistIds,shortlistMemberships])
  const resolvedSelected=selectedShortlistCreators.filter(id=>activeShortlistIds.includes(id))
  useEffect(()=>setSelectedShortlistCreators(current=>current.filter(id=>activeShortlistIds.includes(id))),[activeShortlistIds])
  const shortlistCounts=shortlistSummary(shortlistMemberships,comparisonDirectory)
  const [showPublished, setShowPublished] = useState(false)
  useEffect(() => { if (!brandPortfolio) setShowPublished(false) }, [brandPortfolio])
  const [selectedCreator, setSelectedCreator] = useState<CreatorProfile | null>(null)
  const selectionKey = 'ccb:b05:creator:'+brandName
  const [evaluationId,setEvaluationId] = useState(() => {
    try { return page==='Creator Evaluation' && comparisonDirectory.has(initialSearch) ? initialSearch : sessionStorage.getItem(selectionKey) ?? '' } catch { return '' }
  })
  const selectEvaluation = (id:string) => {
    const current = comparisonDirectory.has(id) ? id : ''
    setEvaluationId(current)
    try { if (current) sessionStorage.setItem(selectionKey,current); else sessionStorage.removeItem(selectionKey) } catch { /* In-memory selection remains usable. */ }
  }
  useEffect(()=>{
    if (evaluationId && !comparisonDirectory.has(evaluationId)) {
      setEvaluationId('')
      try { sessionStorage.removeItem(selectionKey) } catch { /* Storage can be unavailable. */ }
    }
  },[comparisonDirectory,evaluationId,selectionKey])
  const evaluate = (id:string) => {
    selectEvaluation(id)
    setShowPublished(false)
    setSelectedCreator(null)
    onNavigate('Creator Evaluation')
  }
  const discoveryDialogOpen = (!!selectedCreator || showPublished && !!brandPortfolio)
  useEffect(() => {
    if (!discoveryDialogOpen) return
    const drawer = document.querySelector<HTMLElement>('.creator-profile-drawer')
    if (!drawer) return
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const controls = () => Array.from(drawer.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled)'))
    controls()[0]?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowPublished(false)
        setSelectedCreator(null)
      } else if (event.key === 'Tab') {
        const items = controls()
        const first = items[0], last = items.at(-1)
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
      }
    }
    drawer.addEventListener('keydown', onKey)
    return () => { drawer.removeEventListener('keydown', onKey); if (trigger?.isConnected) trigger.focus() }
  }, [discoveryDialogOpen])
  const activeBrandCampaigns = campaigns.filter((campaign) => campaignOwnerMatches(campaign, brandName) && ['Open', 'Active'].includes(campaign.status))
  const [inviteCampaignId, setInviteCampaignId] = useState(() => activeBrandCampaigns[0]?.id ?? '')
  const isSavedPage = page === 'Saved Creators'
  const isComparePage = page === 'Creator Comparison'
  const creatorById = useMemo(() => new Map(creators.map(creator => [creator.id, creator])), [creators])
  const shortlistDirectory = useMemo(() => new Map([...comparisonDirectory].map(([id, profile]) => [id, profile.row])), [comparisonDirectory])
  const filteredCreators = useMemo(() => {
    if (page !== 'Saved Creators') return []
    const normalized = query.toLowerCase().trim()
    const budgetPattern = /(?:under|below|within|budget(?:\s+of)?)\s*ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¹?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?/i
    const budgetMatch = normalized.match(budgetPattern)
    const queryRateLimit = budgetMatch ? Number(budgetMatch[1].replaceAll(',', '')) * (budgetMatch[2] ? 1000 : 1) : Number.POSITIVE_INFINITY
    const terms = normalized.replace(budgetPattern, ' ').split(/[\s,]+/).filter((term) => term && !discoveryStopWords.has(term))
    const wantsIndianReachedAudience = /\b(audience|reached|reach)\b/.test(normalized) && /\b(india|indian)\b/.test(normalized)
    const followerMin = minimumFollowers === '' ? undefined : Number(minimumFollowers)
    const followerMax = maximumFollowers === '' ? undefined : Number(maximumFollowers)
    const rateMax = maximumRate ? Number(maximumRate) : undefined
    if (wantsIndianReachedAudience) return []
    const memberships = new Map<string, readonly string[]>([['active', activeShortlistIds]])
    const sort = sortBy === 'name' ? 'name' : sortBy === 'followers' || sortBy === 'engagement' ? sortBy : 'saved'
    return shortlistView({ brand: brandName, memberships, directory: shortlistDirectory, query: terms.join(' '),
      category: category === 'All categories' ? undefined : category,
      language: language === 'All languages' ? undefined : language,
      city: city === 'All cities' ? undefined : city, sort, savedOrder: activeShortlistIds })
      .flatMap(row => {
        const creator = creatorById.get(row.id)
        if (!creator) return []
        const followers = row.values.followers
        if (!withinAvailableRange(followers, followerMin, followerMax)) return []
        if (!withinAvailableRange(creator.rate, undefined, rateMax) || creator.rate > queryRateLimit) return []
        const engagement = row.values.engagement
        if (!withinAvailableRange(engagement, minimumEngagement ? Number(minimumEngagement) : undefined)) return []
        if (availability !== 'Any availability' && creator.availability !== availability) return []
        return [creator]
      })
  }, [activeShortlistIds, availability, brandName, category, city, creatorById, language, maximumFollowers, maximumRate, minimumEngagement, minimumFollowers, page, query, shortlistDirectory, sortBy])
  const compareIds = comparedCreatorIds
  const openCreator = (id:string) => id === portfolioOwner.id ? setShowPublished(Boolean(brandPortfolio)) : setSelectedCreator(creators.find(c=>c.id===id) ?? null)
  const [brief,setBrief] = useState<Rule[]|null>(null)
  const hasBrief = brief !== null
  const matchingInputs = useMemo(() => {
    if (!hasBrief || !access.feature('FUN-024').allowed) return null
    const prepared = candidates(buildIndex([...comparisonDirectory.values()].map(profile=>profile.row)),brandPortfolio,comparisonDate)
    return { rows:prepared, byId:new Map(prepared.map(c=>[c.row.id,c])), cohort:engagementCohort(prepared) }
  },[access,hasBrief,comparisonDirectory,brandPortfolio,comparisonDate])
  const currentMatches = useMemo(() => isComparePage && brief && matchingInputs
    ? compareCurrentBrief(compareIds,matchingInputs.byId,matchingInputs.cohort,brief,comparisonDate) : undefined,
  [isComparePage,brief,compareIds,matchingInputs,comparisonDate])
  const followerValue = brandPortfolio?.metrics.find(metric => metric.id === 'followers')?.value
  const privateFilter = /\\b(audience|reached|reach|budget|under|below|within)\\b/i.test(query) || maximumRate || availability !== 'Any availability'
  const publicTerms = query.toLowerCase().trim().split(/[\\s,]+/).filter(term => term && !discoveryStopWords.has(term))
  const showPortfolio = brandPortfolio && (!isSavedPage || activeShortlistIds.includes(portfolioOwner.id))
    && !privateFilter && (category === 'All categories' || brandPortfolio.categories.includes(category))
    && (city === 'All cities' || brandPortfolio.location?.split(',')[0].trim() === city)
    && (language === 'All languages' || brandPortfolio.languages.includes(language))
    && (!minimumFollowers || followerValue !== undefined && followerValue >= Number(minimumFollowers))
    && (!maximumFollowers || followerValue !== undefined && followerValue <= Number(maximumFollowers))
    && publicTerms.every(term => brandPortfolioSearch(brandPortfolio).includes(term))
  const portfolioCard = showPortfolio && <div className="b06-creator-entry">{isSavedPage&&<label className="b06-select"><input type="checkbox" aria-label={'Select '+brandPortfolio.name} checked={resolvedSelected.includes(portfolioOwner.id)} onChange={event=>setSelectedShortlistCreators(current=>event.target.checked?[...new Set([...current,portfolioOwner.id])]:current.filter(id=>id!==portfolioOwner.id))}/>Select</label>}<PublishedCreatorCard profile={brandPortfolio} saved={savedCreatorIds.includes(portfolioOwner.id)}
    compared={compareIds.includes(portfolioOwner.id)} onSave={() => onSaveCreator(portfolioOwner.id)} onCompare={() => onToggleCompare(portfolioOwner.id)} onOpen={() => setShowPublished(true)} /></div>
  const isEvaluationPage = page==='Creator Evaluation'
  const pageTitle = isEvaluationPage ? 'Creator evaluation' : isSavedPage ? 'Saved creators' : isComparePage ? 'Creator comparison' : page === 'Recommended Creators' ? 'Recommended creators' : 'Discover creators'
  const pageDescription = isEvaluationPage ? 'Review shared performance, audience and your delivery history with a creator.' : isSavedPage ? 'Your private shortlist of marketplace creators.' : isComparePage ? 'Compare professional profiles and currently shared measurements side by side.' : page === 'Recommended Creators' ? 'Match creators to campaign requirements using their declared strengths and shared measurements.' : 'Search demo creator profiles by niche, language, city or handle; synthetic marketplace profiles are labeled.'

  return <>
    <PageTitle eyebrow={commercialWorkspaceLabel(brandName)+" / Creator discovery"} title={pageTitle} description={pageDescription} action={!isComparePage ? <Button variant="outline" size="sm" onClick={() => onNavigate('Creator Comparison')}><Users data-icon="inline-start" /> Compare {compareIds.length}/4</Button> : undefined} />
    {isSavedPage&&<section className="panel b06-shortlists" aria-label="Saved creator shortlist management">
      <div className="b06-summary"><div><strong>{shortlistMemberships.get('saved')?.length??0}</strong><span>Saved creators</span></div><div><strong>{shortlistCounts.memberships??'Unavailable'}</strong><span>Total list memberships</span></div><div><strong>{shortlistCounts.distinctCreators??'Unavailable'}</strong><span>Distinct creators</span></div></div>
      {shortlistCounts.availability==='unavailable'&&<p className="field-hint" role="status">The current creator directory is unavailable. Shortlist totals are not reported as zero.</p>}
      <form className="b02-controls b06-create-list" onSubmit={event=>{
        event.preventDefault()
        const created=onCreateShortlist(shortlistName,shortlistCampaign||null)
        if(!created){onToast('Choose a unique list name and an active campaign you own.');return}
        setShortlistName('');setShortlistCampaign('');onToast('Shortlist created.')
      }}>
        <label>New shortlist<input aria-label="New shortlist name" maxLength={80} value={shortlistName} onChange={event=>setShortlistName(event.target.value)} placeholder="For example, Q1 finance creators"/></label>
        <label>Campaign (optional)<select aria-label="Campaign for shortlist" value={shortlistCampaign} onChange={event=>setShortlistCampaign(event.target.value)}>
          <option value="">No campaign</option>{activeBrandCampaigns.map(c=><option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
        <button className="small-button primary" disabled={!shortlistName.trim()}>Create shortlist</button>
      </form>
      <div className="b06-controls">
        <label>Show<select aria-label="Filter saved creators by shortlist" value={shortlistFilter} onChange={event=>{setShortlistFilter(event.target.value);setSelectedShortlistCreators([])}}>
          <option value="saved">Saved creators</option><option value="all">All lists</option>
          {shortlists.map(list=><option key={list.id} value={list.id}>{list.name}{list.campaignId?' Ãƒâ€šÃ‚Â· '+(campaigns.find(c=>c.id===list.campaignId)?.title??'Campaign unavailable'):''}</option>)}
        </select></label>
        <label>Add selected to<select aria-label="Target shortlist for selected creators" value={shortlistTarget} onChange={event=>setShortlistTarget(event.target.value)}>
          <option value="">Choose a shortlist</option>{shortlists.map(list=><option key={list.id} value={list.id}>{list.name}</option>)}
        </select></label>
        <button className="small-button" disabled={!shortlistTarget||!resolvedSelected.length||resolvedSelected.length>maxShortlistBulkCreators} onClick={()=>{
          const result=onUpdateShortlist(shortlistTarget,resolvedSelected,'add')
          if(result===false){onToast('The selected list or one of these creators is no longer available.');return}
          onToast((typeof result==='number'?result:0)+' creator memberships added.')
        }}>Add selected</button>
        <button className="small-button" disabled={!resolvedSelected.length||resolvedSelected.length>maxShortlistBulkCreators||shortlistFilter==='all'} onClick={()=>{
          const count=resolvedSelected.length
          if(!window.confirm('Remove '+count+' selected creator'+(count===1?'':'s')+' from this list?'))return
          if(shortlistFilter==='saved'&&!onRemoveSavedCreators(resolvedSelected)){onToast('The saved creator selection is no longer available.');return}
          else if(onUpdateShortlist(shortlistFilter,resolvedSelected,'remove')===false){onToast('This shortlist is no longer available.');return}
          setSelectedShortlistCreators([]);onToast('Selected memberships removed. Application records were not changed.')
        }}>Remove selected</button>
        <button className="small-button" disabled={resolvedSelected.length<2||new Set([...comparedCreatorIds,...resolvedSelected]).size>4}
          onClick={()=>onCompareSelected(resolvedSelected)?onNavigate('Creator Comparison'):onToast('Select up to four creators total for comparison.')}>Compare selected</button>
        {shortlistFilter!=='saved'&&shortlistFilter!=='all'&&<button className="small-button" onClick={()=>{
          const list=shortlists.find(item=>item.id===shortlistFilter)
          if(!list||!window.confirm('Delete ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œ'+list.name+'ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â? The creators and other list memberships will remain saved.'))return
          if(onDeleteShortlist(list.id)){setShortlistFilter('saved');setSelectedShortlistCreators([]);onToast('Shortlist deleted. Creator profiles were not changed.')}
        }}>Delete list</button>}
      </div>
      {resolvedSelected.length>maxShortlistBulkCreators&&<p className="field-hint" role="status">Select no more than {maxShortlistBulkCreators} creators for one add or remove operation.</p>}
      <p className="field-hint">List membership is separate from applications, invitations and collaborations. Analytics and profile details are rechecked against current sharing and publication.</p>
    </section>}
    {isEvaluationPage ? <CreatorEvaluation brand={brandName} day={comparisonDate} directory={comparisonDirectory} outcomes={evaluationDeliveries}
      id={comparisonDirectory.has(evaluationId)?evaluationId:''} select={selectEvaluation} saved={savedCreatorIds} compared={compareIds}
      save={onSaveCreator} compare={onToggleCompare} open={openCreator}/> : isComparePage ? <CreatorComparison directory={comparisonDirectory} day={comparisonDate} selected={compareIds}
      toggle={onToggleCompare} open={openCreator} saved={savedCreatorIds} save={onSaveCreator}
      matches={currentMatches} matching={()=>onNavigate('Recommended Creators')} /> : page === 'Recommended Creators' ? <BrandMatching key={brandName} brand={brandName} day={comparisonDate} prepared={matchingInputs} campaigns={campaigns} saved={savedCreatorIds} compared={compareIds} save={onSaveCreator} compare={onToggleCompare} open={openCreator} brief={brief} onBriefChange={setBrief} /> : page === 'Discover Creators' ? <CreatorSearch key={brandName} brand={brandName} portfolio={brandPortfolio} query={query} setQuery={setQuery}
      saved={savedCreatorIds} compared={compareIds} save={onSaveCreator} compare={onToggleCompare}
      open={openCreator}
      campaign={<label>Invite to <select aria-label="Campaign for creator invitations" value={inviteCampaignId} onChange={e => setInviteCampaignId(e.target.value)}>
        <option value="">Choose campaign</option>{activeBrandCampaigns.map(c => <option value={c.id} key={c.id}>{c.title}</option>)}</select></label>} /> : <>
      <section className="panel discovery-panel"><div className="discovery-invite-row">{isSavedPage?<><span>{activeShortlistIds.length} eligible memberships Ãƒâ€šÃ‚Â· {resolvedSelected.length} selected</span><button type="button" className="small-button" onClick={()=>onNavigate('Recommended Creators')}>Review campaign matches</button><button type="button" className="small-button" aria-expanded={showAdvancedFilters} onClick={() => setShowAdvancedFilters(open => !open)}>{showAdvancedFilters?'Hide filters':'More filters'}</button></>:<><label htmlFor="creator-invite-campaign">Campaign for creator invitations</label><select id="creator-invite-campaign" className="filter-select" value={inviteCampaignId} onChange={(event) => setInviteCampaignId(event.target.value)} disabled={!activeBrandCampaigns.length}><option value="">Choose a published campaign</option>{activeBrandCampaigns.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.title}</option>)}</select><span>{compareIds.length} / 4 creators selected for comparison</span><button type="button" className="small-button" aria-expanded={showAdvancedFilters} onClick={() => setShowAdvancedFilters((open) => !open)}>{showAdvancedFilters ? 'Hide filters' : 'More filters'}</button></>}</div><div className="module-toolbar"><label className="search-box"><Search size={15} aria-hidden="true" /><input aria-label={isSavedPage?'Search saved creators':'Search creators'} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={isSavedPage?'Search saved names, usernames or categories':'Try ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“Telugu finance creator in HyderabadÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢'} /></label><label className="sr-only" htmlFor="creator-category">Category filter</label><select id="creator-category" className="filter-select" value={category} onChange={(event) => setCategory(event.target.value)}><option>All categories</option>{['Finance', 'Lifestyle', 'Technology', 'Food', 'Fitness', 'Education', 'Fashion', 'Travel'].map((item) => <option key={item}>{item}</option>)}</select><label className="sr-only" htmlFor="creator-language">Language filter</label><select id="creator-language" className="filter-select" value={language} onChange={(event) => setLanguage(event.target.value)}><option>All languages</option>{['Telugu', 'English', 'Hindi', 'Tamil', 'Kannada', 'Malayalam', 'Bengali', 'Marathi'].map((item) => <option key={item}>{item}</option>)}</select><label className="sr-only" htmlFor="creator-city">City filter</label><select id="creator-city" className="filter-select" value={city} onChange={(event) => setCity(event.target.value)}><option>All cities</option>{Array.from(new Set(creators.map((creator) => creator.city))).sort().map((item) => <option key={item}>{item}</option>)}</select><label className="sr-only" htmlFor="creator-sort">Sort creator results</label><select id="creator-sort" className="filter-select" value={sortBy} onChange={(event) => setSortBy(event.target.value)}><option value="recommended">{isSavedPage?'Most recently saved':'Recommended'}</option>{isSavedPage&&<option value="name">Creator name</option>}<option value="engagement">Engagement</option><option value="followers">Followers</option>{!isSavedPage&&<option value="rate">Lowest rate</option>}</select><div className="view-toggle" role="group" aria-label="Creator result layout"><button type="button" aria-pressed={viewMode === 'Grid'} onClick={() => setViewMode('Grid')}>Grid</button><button type="button" aria-pressed={viewMode === 'Table'} onClick={() => setViewMode('Table')}>Table</button></div><span className="result-count">{filteredCreators.length+(portfolioCard?1:0)} profiles</span></div>
        {showAdvancedFilters && <div className="module-toolbar discovery-advanced-filters"><label>Minimum followers<input type="number" min="0" value={minimumFollowers} onChange={(event) => setMinimumFollowers(event.target.value)} placeholder="Any" /></label><label>Maximum followers<input type="number" min="0" value={maximumFollowers} onChange={(event) => setMaximumFollowers(event.target.value)} placeholder="Any" /></label>{isSavedPage&&<label>Minimum shared engagement (%)<input type="number" min="0" value={minimumEngagement} onChange={event=>setMinimumEngagement(event.target.value)} placeholder="Any" /></label>}<label>Maximum listed rate (ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¹)<input type="number" min="0" value={maximumRate} onChange={(event) => setMaximumRate(event.target.value)} placeholder="Any" /></label>{!isSavedPage&&<label>Availability<select value={availability} onChange={(event) => setAvailability(event.target.value)}><option>Any availability</option><option>Available</option><option>Limited</option><option>Unavailable</option></select></label>}<button type="button" className="small-button" onClick={() => { setMinimumFollowers(''); setMaximumFollowers(''); setMaximumRate('');setMinimumEngagement(''); setAvailability('Any availability') }}>Clear advanced</button></div>}
        {(query || category !== 'All categories' || language !== 'All languages' || city !== 'All cities') && <div className="selected-filter-chips">{query && <button onClick={() => setQuery('')}>Search: {query} <span>ÃƒÆ’Ã¢â‚¬â€</span></button>}{category !== 'All categories' && <button onClick={() => setCategory('All categories')}>{category} <span>ÃƒÆ’Ã¢â‚¬â€</span></button>}{language !== 'All languages' && <button onClick={() => setLanguage('All languages')}>{language} <span>ÃƒÆ’Ã¢â‚¬â€</span></button>}{city !== 'All cities' && <button onClick={() => setCity('All cities')}>{city} <span>ÃƒÆ’Ã¢â‚¬â€</span></button>}</div>}
        {query && <div className="interpreted-query"><Sparkles size={13} /><span>Supported search covers declared category, city, language and rate phrases such as ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œunder ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¹20,000ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â. Audience reach filters require shared, compatible measurements.</span><button onClick={() => setQuery('')}>Clear</button></div>}
        {portfolioCard && <div className="creator-grid c14-published-listing">{portfolioCard}</div>}
        {filteredCreators.length ? viewMode === 'Grid' ? <div className="creator-grid">{filteredCreators.map((creator) => <div className="b06-creator-entry" key={creator.id}>{isSavedPage&&<label className="b06-select"><input type="checkbox" aria-label={'Select '+creator.name} checked={resolvedSelected.includes(creator.id)} onChange={event=>setSelectedShortlistCreators(current=>event.target.checked?[...new Set([...current,creator.id])]:current.filter(id=>id!==creator.id))}/>Select</label>}<SavedCreatorCard creator={creator} saved={savedCreatorIds.includes(creator.id)} compared={compareIds.includes(creator.id)} onSave={() => onSaveCreator(creator.id)} onRemoveSaved={() => onRemoveSavedCreators([creator.id])} onCompare={() => onToggleCompare(creator.id)} onViewProfile={() => setSelectedCreator(creator)} /></div>)}</div> : <div className="table-wrap"><table className="data-table creator-results-table"><thead><tr>{isSavedPage&&<th scope="col">Select</th>}<th>Creator</th><th>Category</th><th>City</th><th>Followers Ãƒâ€šÃ‚Â· demo</th><th>Shared engagement</th><th>Actions</th></tr></thead><tbody>{filteredCreators.map((creator) => {const row=comparisonDirectory.get(creator.id)?.row;const saved=savedCreatorIds.includes(creator.id);return <tr key={creator.id}>{isSavedPage&&<td><input type="checkbox" aria-label={'Select '+creator.name} checked={resolvedSelected.includes(creator.id)} onChange={event=>setSelectedShortlistCreators(current=>event.target.checked?[...new Set([...current,creator.id])]:current.filter(id=>id!==creator.id))}/></td>}<td><strong>{creator.name}</strong><span className="table-subline">{creator.handle}</span></td><td>{creator.category}</td><td>{creator.city}</td><td className="numeric-cell">{row?.source!=='sample'&&row?.values.followers!==undefined?new Intl.NumberFormat('en-IN').format(row.values.followers):row?.source==='sample'?'Demo listing':'Unavailable'}</td><td className="numeric-cell">{row?.values.engagement===undefined?'Unavailable':row.values.engagement+'%'}</td><td><div className="creator-row-actions"><button className="small-button" disabled={saved} onClick={() => onSaveCreator(creator.id)}>{saved ? 'Saved' : 'Save'}</button>{saved&&<button className="small-button" onClick={() => onRemoveSavedCreators([creator.id])}>Remove saved</button>}<button className="small-button" aria-pressed={compareIds.includes(creator.id)} onClick={() => onToggleCompare(creator.id)}>{compareIds.includes(creator.id) ? 'Compared' : 'Compare'}</button><button className="small-button primary" onClick={() => setSelectedCreator(creator)}>View profile</button></div></td></tr>})}</tbody></table></div> : !portfolioCard&&<div className="empty-state"><div><strong>{isSavedPage?'No creators in this shortlist':'No creators match these filters'}</strong>{isSavedPage?'Save a creator from discovery, recommendations or evaluation to add them here.':'Try a broader category, language or location.'}</div></div>}
      </section>
    </>}
    {showPublished && brandPortfolio && <div className="overlay" onMouseDown={event => { if (event.target === event.currentTarget) setShowPublished(false) }}>
      <aside className="drawer creator-profile-drawer" role="dialog" aria-modal="true" aria-label="Published creator portfolio">
        <div className="drawer-head"><strong>Published creator portfolio</strong><button className="drawer-close" onClick={() => setShowPublished(false)} aria-label="Close portfolio">?</button></div>
        <PublishedCreatorProfile portfolio={brandPortfolio} reputation={<ReputationSection party={{ side: 'creator', id: portfolioOwner.id }} />} actions={<><ReportButton target={{ kind:'profile',party:{side:'creator',id:portfolioOwner.id} }} label="Report profile"/><ConnectionActions id={portfolioOwner.id}/>
        {!isEvaluationPage&&<button className="small-button" onClick={()=>evaluate(portfolioOwner.id)}>Evaluate creator</button>}
        <button className="small-button" aria-pressed={compareIds.includes(portfolioOwner.id)} onClick={()=>onToggleCompare(portfolioOwner.id)}>{compareIds.includes(portfolioOwner.id) ? 'Compared' : 'Compare'}</button>
        {inviteCampaignId && <div className="form-stack c14-invite-form">
          <p>This invitation starts a negotiation. No profile rate or commercial offer is included.</p>
          <button className="small-button primary" type="button" onClick={() => onInviteCreator({ id: portfolioOwner.id, name: brandPortfolio.name, rate: 0 }, inviteCampaignId)}>Invite to selected campaign</button>
        </div>}

        </>} />
      </aside>
    </div>}
    {selectedCreator && comparisonDirectory.has(selectedCreator.id) && <CreatorProfilePreview onEvaluate={!isEvaluationPage && comparisonDirectory.has(selectedCreator.id) ? ()=>evaluate(selectedCreator.id) : undefined} creator={selectedCreator} compared={compareIds.includes(selectedCreator.id)} onCompare={()=>onToggleCompare(selectedCreator.id)} saved={savedCreatorIds.includes(selectedCreator.id)} onClose={() => setSelectedCreator(null)} onSave={() => onSaveCreator(selectedCreator.id)} onRemoveSaved={() => onRemoveSavedCreators([selectedCreator.id])} onInvite={() => onInviteCreator(selectedCreator, inviteCampaignId)} onToast={onToast} />}
  </>
}

function CampaignWorkspace({ brandPortfolio, role, page, brandName, campaigns, applications, shortlists, savedCreatorIds, collaborationApplicationIds, onCreateCampaign, onEditCampaign, onApplyCampaign, onCampaignStatus, onApplicationStatus, onToast, onNavigate, initialSearch, onSearchHandled }: {
  brandPortfolio: PortfolioProjection | null
  role: WorkspaceRole; page: string; brandName: string; campaigns: Campaign[]; applications: Application[]; shortlists: CreatorShortlist[]; savedCreatorIds: string[]; collaborationApplicationIds: ReadonlySet<string>; onCreateCampaign: () => void; onEditCampaign: (campaign: Campaign) => void; onApplyCampaign: (campaignId: string, proposedFee: number, creatorId?: string) => boolean; onCampaignStatus: (id: string, status: Campaign['status']) => void; onApplicationStatus: (id: string, status: ApplicationStatus) => void; onToast: (message: string) => void; onNavigate: (page: string, context?:string) => void; initialSearch: string; onSearchHandled: () => void
}) {
  const creators = useVisibleCreators()
  const [campaignQuery, setCampaignQuery] = useState('')
  const [applicationStatusFilter, setApplicationStatusFilter] = useState('All')
  useEffect(() => { if (initialSearch) { setCampaignQuery(initialSearch); onSearchHandled() } }, [initialSearch, onSearchHandled])
  const brandOnly = useMemo(() => campaigns.filter((campaign) => campaignOwnerMatches(campaign, brandName)), [campaigns, brandName])
  const opportunityDay = kolkataToday()
  const creatorOpportunities = useMemo(() => role === 'creator'
    ? campaigns.filter((campaign) => projectCreatorOpportunity(campaign, opportunityDay) !== null) : [], [campaigns, opportunityDay, role])
  const visibleCampaigns = useMemo(() => (role === 'brand' ? brandOnly : creatorOpportunities)
    .filter((campaign) => !campaignQuery || `${campaign.title} ${campaign.brand} ${campaign.category} ${campaign.city}`.toLowerCase().includes(campaignQuery.toLowerCase())),
  [brandOnly, campaignQuery, creatorOpportunities, role])
  const isCreatorApplications = role === 'creator' && page === 'My Applications'
  const visibleApplications = useMemo(() => applications.filter((application) => (role === 'creator' ? application.creatorId === 'creator-owner' : application.brand === brandName)
    && (!campaignQuery || `${application.id} ${application.creator} ${application.brand} ${application.campaign} ${application.status}`.toLowerCase().includes(campaignQuery.trim().replace(/\s+/g, ' ').toLowerCase()))
    && (page !== 'My Applications' || applicationStatusFilter === 'All' || application.status === applicationStatusFilter)),
  [applicationStatusFilter, applications, brandName, campaignQuery, page, role])
  const title = page === 'Brand Opportunities' ? 'Brand opportunities' : page === 'My Applications' || page === 'Applications' ? 'Applications' : page === 'Collaborations' ? 'Collaborations' : page === 'Campaign Planner' ? 'Campaign planner' : page === 'Campaign Analytics' ? 'Campaign analytics' : 'Campaigns'
  const description = page === 'My Applications' ? 'Review your submitted applications and current status.' : role === 'creator' ? 'Explore open opportunities matched to your creator profile.' : 'Coordinate active campaigns and review creator applications.'
  const brandApplications = useMemo(() => applications.filter((application) => application.brand === brandName), [applications, brandName])
  const applicationsByCampaign = useMemo(() => {
    const campaignIds = new Set(brandOnly.map((campaign) => campaign.id))
    const index = new Map<string, Application[]>()
    for (const application of applications) {
      if (application.brand !== brandName || !campaignIds.has(application.campaignId)) continue
      const rows = index.get(application.campaignId) ?? []
      rows.push(application)
      index.set(application.campaignId, rows)
    }
    return index
  }, [applications, brandName, brandOnly])
  const campaignSummary = useMemo(() => role === 'brand' ? summarizeCampaigns({ brand: brandName, campaigns: brandOnly, applications,
    shortlists, generalSavedCreatorIds: savedCreatorIds }) : null, [applications, brandName, brandOnly, role, savedCreatorIds, shortlists])
  const budgetTotals = useMemo(() => sumMoneyByCurrency(brandOnly.flatMap((campaign) => {
    const money = totalBudgetMoney(campaign)
    return money ? [money] : []
  })), [brandOnly])
  const budgetSummary = budgetTotals.length ? budgetTotals.map((money) => formatCampaignMoney(money)).join(' / ') || 'Unavailable' : 'Unavailable'

  if (page === 'Campaign Analytics') {
    return <>
    <PageTitle eyebrow={`${commercialWorkspaceLabel(brandName)} / ${brandName} / Analytics`} title="Campaign analytics" description="Campaign contribution and modeled efficiency, with attribution limits clearly visible." />
    <section className="intel-metric-grid four"><Kpi label="Campaign budget ceilings" value={budgetSummary} note="Specified plans Ãƒâ€šÃ‚Â· grouped by currency, not spend" /><Kpi label="Creator applications" value={String(brandApplications.length)} note="Shared demo pipeline" /><Kpi label="Modeled views" value={brandApplications.length ? new Intl.NumberFormat('en-IN').format(brandApplications.length * 8200) : 'Unavailable'} note="Illustrative only Ãƒâ€šÃ‚Â· not observed" /><Kpi label="Campaign profitability" value="Unavailable" note="No revenue attribution data" /></section>
    <section className="panel"><div className="panel-head"><div><h2 className="panel-title">Creator-level contribution</h2><p className="panel-description">Proposed fees and application stages are shared demo records; view forecasts use a fixed illustrative assumption.</p></div><span className="data-badge">Forecasts Ãƒâ€šÃ‚Â· simulated</span></div><div className="table-wrap"><table className="data-table intelligence-table"><thead><tr><th>Campaign</th><th>Pipeline</th><th>Budget ceiling</th><th>Modeled views</th><th>Cost / view</th><th>Tracked conversions</th></tr></thead><tbody>{brandOnly.map((campaign) => { const rows = applicationsByCampaign.get(campaign.id) ?? []; const modeledViews = rows.length * 8200; const totalBudget = totalBudgetMoney(campaign); const costPerView = totalBudget && modeledViews && totalBudget.currency === 'INR' ? formatCampaignMoney({ currency: 'INR', minorUnits: Math.round(totalBudget.minorUnits / modeledViews) }) : 'Unavailable'; return <tr key={campaign.id}><td><strong>{campaign.title}</strong></td><td>{rows.length} applications Ãƒâ€šÃ‚Â· {rows.filter((application) => ['Approved', 'Published', 'Completed'].includes(application.status)).length} completed</td><td className="numeric-cell">{formatCampaignBudget(campaign)}</td><td className="numeric-cell">{modeledViews ? new Intl.NumberFormat('en-IN').format(modeledViews) : 'Unavailable'}</td><td className="numeric-cell">{costPerView}</td><td>Unavailable</td></tr>})}</tbody></table></div><div className="insight-callout conversion-caveat"><CircleHelp size={15} /><span>Views and cost-per-view are modeled planning estimates, not guaranteed campaign results. Revenue, tracked conversions, affiliate attribution and profitability are unavailable; audience overlap is not inferred.</span></div></section>
  </>
  }

  const hasPublishedApplicant = role === 'brand' && brandPortfolio
    && applications.some(item => item.brand === brandName && item.creatorId === portfolioOwner.id)
  return <>
    {hasPublishedApplicant && brandPortfolio && ['Applications', 'Collaborations'].includes(page) && <section className="panel panel-spaced">
      <div className="panel-head"><div><h2 className="panel-title">Published applicant portfolio</h2></div></div>
      <PublishedCreatorCard profile={brandPortfolio} />
    </section>}
    <PageTitle eyebrow={`${role === 'creator' ? 'Creator' : 'Brand'} workspace / ${title}`} title={title} description={description} action={role === 'brand' && page !== 'Applications' ? <Button size="sm" onClick={onCreateCampaign}><Plus data-icon="inline-start" /> Create campaign</Button> : undefined} />
    {(page === 'Campaigns' || page === 'Brand Opportunities') && <div className="module-toolbar campaign-search-toolbar"><label className="search-box"><Search size={15} aria-hidden="true" /><span className="sr-only">Search campaigns</span><input aria-label="Search campaigns" value={campaignQuery} onChange={(event) => setCampaignQuery(event.target.value)} placeholder="Search campaign, brand, city or category" /></label><span className="result-count">{visibleCampaigns.length} {role === 'creator' ? 'opportunities' : 'campaigns'}</span></div>}
    {role === 'brand' && page === 'Campaigns' && campaignSummary && <section className="panel campaign-management-summary" aria-label="Campaign portfolio summary"><div className="panel-head"><div><h2 className="panel-title">Campaign summary</h2><p className="panel-description">Planning counts and existing workflow records. Budget ceilings are not spend.</p></div></div><div className="content-analytics-grid"><div className="metric-highlight"><strong>{campaignSummary.statusCounts.Draft}</strong><span>Draft campaigns</span></div><div className="metric-highlight"><strong>{campaignSummary.publishedOpportunities}</strong><span>Open opportunities</span></div><div className="metric-highlight"><strong>{campaignSummary.applicationCount.value ?? 'Unavailable'}</strong><span>Applications</span></div><div className="metric-highlight"><strong>{campaignSummary.uniqueApplicants.value ?? 'Unavailable'}</strong><span>Unique applicants</span></div><div className="metric-highlight"><strong>{campaignSummary.campaignShortlistMemberships}</strong><span>Campaign shortlist memberships</span></div><div className="metric-highlight"><strong>{campaignSummary.generalSavedCreators}</strong><span>General saved creators</span></div><div className="metric-highlight"><strong>{campaignSummary.plannedDeliverables.value ?? 'Not specified'}</strong><span>Planned deliverables</span></div><div className="metric-highlight"><strong>{campaignSummary.specifiedBudgets.availability === 'available' ? campaignSummary.specifiedBudgets.totals.map((money) => formatCampaignMoney(money)).join(' / ') || 'No budget specified' : 'Unavailable'}</strong><span>Budget ceilings by currency</span></div></div><p className="field-hint">Campaign shortlist entries are not applications, bookings, selected creators or completed work.</p></section>}
    {(page === 'Applications' || isCreatorApplications || page === 'Collaborations') ? <section className="panel"><div className="panel-head"><div><h2 className="panel-title">{page === 'Collaborations' ? 'Collaboration pipeline' : page === 'My Applications' ? 'Your application history' : 'Application activity'}</h2><p className="panel-description">{page === 'My Applications' ? 'Status changes are controlled by the corresponding creator or brand workflow.' : 'Statuses are shared between the creator and brand demo workspaces.'}</p></div><span className="status-pill">{visibleApplications.length} records</span></div>
      {page === 'My Applications' && <div className="module-toolbar application-filter-toolbar"><label className="search-box"><Search size={15} aria-hidden="true" /><span className="sr-only">Search my applications</span><input aria-label="Search my applications" value={campaignQuery} onChange={(event) => setCampaignQuery(event.target.value)} placeholder="Search opportunity or brand" /></label><label>Filter by status<select aria-label="Filter my applications by status" className="filter-select" value={applicationStatusFilter} onChange={(event) => setApplicationStatusFilter(event.target.value)}><option value="All">All statuses</option>{[...new Set(applications.filter((application) => application.creatorId === 'creator-owner').map((application) => application.status))].sort().map((status) => <option key={status} value={status}>{status}</option>)}</select></label></div>}
      {page === 'Collaborations' ? <CollaborationBoard applications={visibleApplications} role={role} onStatusChange={onApplicationStatus} /> : page === 'My Applications' ? visibleApplications.length ? <div className="table-wrap creator-application-history"><table className="data-table"><thead><tr><th>Opportunity</th><th>Submitted / invited</th><th>Status</th><th>Deadline / listing status</th><th>Next step</th></tr></thead><tbody>{visibleApplications.map((application) => {
        const campaign = campaigns.find((item) => item.id === application.campaignId)
        const publicListing = campaign ? projectCreatorOpportunity(campaign, kolkataToday()) : null
        const firstEvent = application.stageHistory?.find((event) => Number.isFinite(Date.parse(event.at)))
        const dateLabel = firstEvent ? `${firstEvent.status === 'Invited' ? 'Invited' : 'Submitted'} Ãƒâ€šÃ‚Â· ${new Date(firstEvent.at).toLocaleDateString('en-IN', { dateStyle: 'medium' })}` : 'Date not recorded'
        const deadlineState = !campaign ? 'Original listing unavailable' : campaign.status !== 'Open' ? 'No longer accepting applications' : !isValidDateOnly(campaign.deadline) ? 'Deadline unconfirmed' : campaign.deadline < kolkataToday() ? `Closed ${niceDate(campaign.deadline)}` : `Open until ${niceDate(campaign.deadline)}`
        const nextStep = application.status === 'Under review' || application.status === 'Shortlisted' ? 'Waiting for a brand update' : application.status === 'Invited' ? 'Review the invitation in Collaborations' : ['Rejected', 'Withdrawn', 'Completed'].includes(application.status) ? 'No action available' : 'Continue in Collaborations'
        return <tr key={application.id}>
          <td><strong>{application.campaign}</strong><span className="table-subline">{application.brand}</span>
            <details className="application-opportunity-details"><summary>View opportunity details</summary>{publicListing ? <div><p>{publicListing.description || 'The brand did not provide a description.'}</p><p><strong>Category:</strong> {publicListing.category || 'Not specified'} Ãƒâ€šÃ‚Â· <strong>Location:</strong> {publicListing.city || 'Not specified'} Ãƒâ€šÃ‚Â· remote terms not specified</p><p><strong>Creator compensation:</strong> {publicListing.compensation ? `${publicListing.compensation.currency} ${publicListing.compensation.minimum ?? publicListing.compensation.maximum ?? 'Rate to discuss'}` : 'Not specified'}</p><p><strong>Formats:</strong> {publicListing.requiredFormats?.join(' Ãƒâ€šÃ‚Â· ') || 'Not specified'} Ãƒâ€šÃ‚Â· <strong>Deliverables per creator:</strong> {publicListing.deliverableCount ?? 'Not specified'}</p></div> : campaign ? <p>This opportunity is no longer accepting applications. Its public listing is unavailable, and the application history is retained.</p> : <p>The original opportunity is unavailable. This application record is retained for history.</p>}</details>
            <details className="application-opportunity-details"><summary>View status history</summary>{application.stageHistory?.length ? <ol>{application.stageHistory.map((event, index) => <li key={`${event.status}-${index}`}><strong>{event.status}</strong><span>{event.note}</span><time dateTime={event.at}>{Number.isFinite(Date.parse(event.at)) ? new Date(event.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Date not recorded'}</time></li>)}</ol> : <p>This seeded application has no recorded status timestamps.</p>}</details>
          </td>
          <td>{dateLabel}</td>
          <td><span className={`status-pill ${application.status.toLowerCase().replaceAll(' ', '-')}`}>{application.status}</span></td>
          <td>{deadlineState}</td>
          <td>{allowedApplicationTransitions('creator',application.status).includes('Withdrawn') ? <button className="small-button" onClick={()=>{if(window.confirm('Withdraw this application?'))onApplicationStatus(application.id,'Withdrawn')}}>Withdraw application</button> : nextStep === 'Continue in Collaborations' || nextStep === 'Review the invitation in Collaborations' ? <button type="button" className="small-button" onClick={() => onNavigate('Collaborations')}>{nextStep}</button> : nextStep}</td>
        </tr>
      })}</tbody></table></div> : <div className="empty-state"><div><strong>{campaignQuery || applicationStatusFilter !== 'All' ? 'No applications match this view' : 'No applications yet'}</strong>{campaignQuery || applicationStatusFilter !== 'All' ? 'Clear the search or choose another status.' : 'When you apply to an open opportunity, its status and submission date will appear here.'}</div></div> : visibleApplications.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>{role === 'creator' ? 'Opportunity' : 'Creator'}</th><th>Campaign</th><th>Proposed fee</th><th>Status</th><th>Next step</th></tr></thead><tbody>{visibleApplications.map((application) => <tr key={application.id}><td><strong>{role === 'creator' ? application.brand : application.creator}</strong></td><td>{application.campaign}</td><td>{formatINR(application.rate)}</td><td><span className={`status-pill ${application.status.toLowerCase().replace(' ', '-')}`}>{application.status}</span></td><td><ApplicationStepControls role={role} application={application} onStatusChange={onApplicationStatus} /></td></tr>)}</tbody></table></div> : <div className="empty-state"><div><strong>No applications yet</strong>Apply to an open opportunity to see its shared status here.</div></div>}
    </section> : <section className="campaign-list">{visibleCampaigns.length ? visibleCampaigns.map((campaign) => {
      const applied = applications.some((application) => application.campaignId === campaign.id && application.creatorId === 'creator-owner')
      const publicListing = role === 'creator' ? projectCreatorOpportunity(campaign, kolkataToday()) : null
      if (role === 'creator' && !publicListing) return null
      const canEdit = role === 'brand' && campaignIsEditable(campaign, brandName, applications, collaborationApplicationIds)
      const transitions = role === 'brand' ? allowedCampaignTransitions(campaign.status) : []
      const transitionLabel: Partial<Record<Campaign['status'], string>> = { Open: 'Publish to Creators', Active: 'Close applications', Completed: 'Mark completed', Cancelled: 'Cancel campaign', Archived: 'Archive campaign' }
      return <article className="campaign-card" key={campaign.id}><div className="campaign-brand-mark">{(publicListing?.brand ?? campaign.brand).slice(0, 1)}</div><div className="campaign-main"><h3>{publicListing?.title ?? campaign.title}</h3><p>{publicListing?.description ?? campaign.description}</p><div className="campaign-meta"><span>{publicListing?.brand ?? campaign.brand}</span><span>{publicListing?.category ?? campaign.category}</span><span><MapPin size={11} /> {publicListing?.city ?? campaign.city}</span>{publicListing ? <><span>{publicListing.plannedCreatorSlots ?? 'Creator slots not specified'}</span>{publicListing.objective && <span>{publicListing.objective}</span>}{publicListing.deliverableCount && <span>{publicListing.deliverableCount} deliverables / creator</span>}{publicListing.requiredFormats?.length ? <span>{publicListing.requiredFormats.join(' Ãƒâ€šÃ‚Â· ')}</span> : null}{publicListing.requiredLanguages?.length ? <span>{publicListing.requiredLanguages.join(' Ãƒâ€šÃ‚Â· ')}</span> : null}<span>Deadline {publicListing.deadline}</span></> : <><span>{campaign.creators} planned creator slots</span>{campaign.objective && <span>{campaign.objective}</span>}{campaign.deliverableCount && <span>{campaign.deliverableCount} deliverables / creator</span>}{campaign.requiredFormats?.length ? <span>{campaign.requiredFormats.join(' Ãƒâ€šÃ‚Â· ')}</span> : null}{campaign.requiredLanguages?.length ? <span>{campaign.requiredLanguages.join(' Ãƒâ€šÃ‚Â· ')}</span> : null}<span>Deadline {campaign.deadline}</span></>}</div></div><div className="campaign-budget">{publicListing ? (publicListing.compensation ? `${publicListing.compensation.currency} ${publicListing.compensation.minimum ?? publicListing.compensation.maximum ?? 'Rate to discuss'}` : 'Compensation not specified') : formatCampaignBudget(campaign)}<span>{publicListing ? 'Public compensation' : 'Campaign budget ceiling'}</span><div className="campaign-card-actions">{role === 'creator' ? <button className="small-button primary" onClick={() => applied ? onToast('You have already applied to this campaign.') : onApplyCampaign(campaign.id, verifiedCreatorProfile.rate, verifiedCreatorProfile.id)}>{applied ? 'Applied' : 'Apply now'}</button> : <><span className={`status-pill ${campaign.status.toLowerCase()}`}>{campaign.status}</span>{['Open', 'Active'].includes(campaign.status) && <button className="small-button" onClick={() => onNavigate('Saved Creators')}>Manage shortlist</button>}{canEdit && <button className="small-button" onClick={() => onEditCampaign(campaign)}>Edit</button>}{transitions.map((next) => <button key={next} className={`small-button ${next === 'Open' ? 'primary' : ''}`} onClick={() => next === 'Open' ? onEditCampaign(campaign) : onCampaignStatus(campaign.id, next)}>{next === 'Open' ? 'Review & publish' : transitionLabel[next] ?? next}</button>)}</>}</div></div></article>
      }) : <div className="empty-state"><div><strong>No campaigns in this view</strong>Create a campaign draft, or switch to the creator workspace to browse open opportunities.</div></div>}</section>}
    {role === 'creator' && page === 'Brand Opportunities' && <p className="field-hint section-note">Campaign budgets and eligibility are simulated. Applying updates the brand application inbox locally.</p>}
  </>
}

function CreatorContentWorkspace({ role, brandName, page, content, onCreatePost, onUpdateContent, onDuplicateContent, onToast, initialSearch, onSearchHandled, professional, ownerCreatorId, onNavigate }: { role: WorkspaceRole; brandName: string; page: string; content: ContentItem[]; onCreatePost: (date?: string, post?: ContentItem) => void; onUpdateContent: (id: string, updates: Partial<ContentItem>) => void; onDuplicateContent: (item: ContentItem) => void; onToast: (message: string) => void; initialSearch: string; onSearchHandled: () => void; professional: ProfessionalDemoState; ownerCreatorId: string; onNavigate: (page: string, context?:string) => void }) {
  const [filter, setFilter] = useState('All')
  const [contentQuery, setContentQuery] = useState('')
  useEffect(() => {
    if (!initialSearch) return
    setContentQuery(initialSearch)
    if (page === 'Content Calendar') {
      const target = content.find(item => item.id === initialSearch)
      if (target) {
        const date = new Date(`${target.date}T12:00:00`)
        if (Number.isFinite(date.getTime())) { setViewDate(date); setSelectedDate(target.date); setCalendarView('Month') }
      }
    }
    onSearchHandled()
  }, [content, initialSearch, onSearchHandled, page])
  const [calendarFilter, setCalendarFilter] = useState('All content')
  const [calendarView, setCalendarView] = useState<'Month' | 'Week'>('Month')
  const [viewDate, setViewDate] = useState(() => new Date())
  const [selectedDate, setSelectedDate] = useState(() => { const today = new Date(); return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}` })
  const title = page === 'Content Studio' ? `${role === 'brand' ? brandName + ' ' : ''}Content Studio` : page === 'Content Calendar' ? 'Content calendar' : page === 'Drafts' ? 'Drafts' : page === 'Published Content' ? 'Published content' : 'Content analytics'
  const filteredContent = content.filter((item) => (page === 'Drafts' ? item.status === 'Draft' : page === 'Published Content' ? item.status === 'Published' : filter === 'All' || item.format === filter) && (!contentQuery || `${item.id} ${item.title} ${item.caption} ${item.format}`.toLowerCase().includes(contentQuery.toLowerCase())))
  const action = <Button size="sm" onClick={() => onCreatePost()}><Plus data-icon="inline-start" /> Create post</Button>
  const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  const calendarDays = useMemo(() => {
    const anchor = calendarView === 'Month' ? new Date(viewDate.getFullYear(), viewDate.getMonth(), 1) : viewDate
    const mondayOffset = (anchor.getDay() + 6) % 7
    const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - mondayOffset)
    const count = calendarView === 'Month' ? 42 : 7
    return Array.from({ length: count }, (_, index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index))
  }, [calendarView, viewDate])
  const calendarItems = content.filter((item) => calendarFilter === 'All content' || item.status === calendarFilter)
  const selectedItems = calendarItems.filter((item) => item.date === selectedDate)
  const collaborationEntries = useMemo(() => role !== 'creator' || !calendarDays.length ? [] : collaborationCalendarEntries({
    collaborations: professional.deals,
    availability: professional.availability,
    ownerCreatorId,
    startDate: dateKey(calendarDays[0]),
    endDateInclusive: dateKey(calendarDays[calendarDays.length - 1]),
  }), [calendarDays, ownerCreatorId, professional.availability, professional.deals, role])
  const selectedCollaborationEntries = collaborationEntries.filter((entry) => entry.date === selectedDate)
  const periodTitle = calendarView === 'Month'
    ? viewDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    : `${calendarDays[0]?.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“ ${calendarDays[6]?.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
  const shiftPeriod = (amount: number) => setViewDate((current) => calendarView === 'Month'
    ? new Date(current.getFullYear(), current.getMonth() + amount, 1)
    : new Date(current.getFullYear(), current.getMonth(), current.getDate() + amount * 7))

  if (page === 'Content Calendar') return <>
    <PageTitle eyebrow="Creator workspace / Content" title={title} description={releaseScope.instagramPublishing ? 'Plan ideas, manage drafts and adjust scheduled content in one place.' : 'Plan ideas and manage dated drafts in one place.'} action={action} />
    <section className="panel calendar-panel">
      <div className="calendar-heading"><div><h2 className="panel-title">{periodTitle}</h2><p className="panel-description">{releaseScope.instagramPublishing ? 'Scheduled and published records are simulated. Select a date to plan content.' : 'Select a date to plan content.'}</p></div><div className="calendar-toolbar"><button className="small-button" onClick={() => { const today = new Date(); setViewDate(today); setSelectedDate(dateKey(today)) }}>Today</button><div className="calendar-period-buttons"><button className="small-button" aria-label="Previous period" onClick={() => shiftPeriod(-1)}>ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¹</button><button className="small-button" aria-label="Next period" onClick={() => shiftPeriod(1)}>ÃƒÂ¢Ã¢â€šÂ¬Ã‚Âº</button></div><div className="calendar-view-switch" role="group" aria-label="Calendar view">{(['Month', 'Week'] as const).map((view) => <button key={view} className={calendarView === view ? 'selected' : ''} aria-pressed={calendarView === view} onClick={() => setCalendarView(view)}>{view}</button>)}</div></div></div>
      <div className="module-toolbar calendar-filter-row"><label className="sr-only" htmlFor="calendar-status-filter">Filter content status</label><select className="filter-select" id="calendar-status-filter" value={calendarFilter} onChange={(event) => setCalendarFilter(event.target.value)}><option>All content</option><option>Draft</option><option>Scheduled</option><option>Published</option><option>Failed</option></select><span className="result-count">{calendarItems.length} content items</span><span className="field-hint">Collaboration dates appear alongside post plans.</span></div>
      <div className={`calendar-weekdays ${calendarView === 'Week' ? 'week-view' : ''}`} aria-hidden="true">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => <span key={day}>{day}</span>)}</div>
      <div className={`calendar-strip ${calendarView === 'Week' ? 'week-view' : 'month-view'}`}>
        {calendarDays.map((day) => {
          const key = dateKey(day)
          const dayItems = calendarItems.filter((item) => item.date === key)
          const dayCollaborations = collaborationEntries.filter((item) => item.date === key)
          const outsideMonth = calendarView === 'Month' && day.getMonth() !== viewDate.getMonth()
          return <div key={key} className={`calendar-day ${outsideMonth ? 'outside-month' : ''} ${selectedDate === key ? 'selected-day' : ''}`}>
            <button className="calendar-date-button" aria-pressed={selectedDate === key} onClick={() => setSelectedDate(key)}><span>{day.getDate()}</span>{dayItems.length + dayCollaborations.length > 0 && <span className="calendar-count">{dayItems.length + dayCollaborations.length}</span>}</button>
            <div className="calendar-events">{dayItems.slice(0, calendarView === 'Week' ? 5 : 2).map((item) => <button className={`calendar-event ${item.status.toLowerCase()}`} key={item.id} title={`${item.title} Ãƒâ€šÃ‚Â· ${item.status}`} onClick={() => onCreatePost(item.date, item)}>{item.title}</button>)}{dayCollaborations.slice(0, calendarView === 'Week' ? 5 : 2).map((item) => <button className="calendar-event c13-event" key={item.id} title={`${item.title} Ãƒâ€šÃ‚Â· ${item.status}`} onClick={() => setSelectedDate(key)}>{item.title}</button>)}{dayItems.length + dayCollaborations.length > (calendarView === 'Week' ? 5 : 2) && <span className="calendar-more">+{dayItems.length + dayCollaborations.length - (calendarView === 'Week' ? 5 : 2)} more</span>}</div>
          </div>
        })}
      </div>
    </section>
    <div className="calendar-lower-grid">
      <section className="panel"><div className="panel-head"><div><h2 className="panel-title">{new Date(`${selectedDate}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</h2><p className="panel-description">Posts and creator collaboration commitments are shown separately.</p></div><Button size="sm" onClick={() => onCreatePost(selectedDate)}><Plus data-icon="inline-start" /> Add content</Button></div>
        {selectedItems.length ? <div className="calendar-item-list">{selectedItems.map((item) => <article className="calendar-item-row" key={item.id}><div className="calendar-item-copy"><strong>{item.title}</strong><span>{item.format} Ãƒâ€šÃ‚Â· {item.status}{item.mediaName ? ` Ãƒâ€šÃ‚Â· ${item.mediaName}` : ''}</span></div><span className={`status-pill ${item.status.toLowerCase()}`}>{item.status}</span><div className="calendar-item-actions"><button className="small-button" onClick={() => onCreatePost(item.date, item)}>Edit</button>{item.status === 'Scheduled' && <button className="small-button" onClick={() => { onUpdateContent(item.id, { status: 'Draft' }); onToast('Scheduled post moved back to drafts.') }}>Cancel schedule</button>}<button className="small-button" onClick={() => onDuplicateContent(item)}>Duplicate</button></div></article>)}</div> : selectedCollaborationEntries.length ? <div className="empty-state"><div><strong>No post planned for this date</strong>Your collaboration commitments are listed below.</div></div> : <div className="empty-state"><div><strong>No content planned for this date</strong>Add an idea or a draft for this day.</div></div>}
        {selectedCollaborationEntries.length > 0 && <div className="calendar-item-list">{selectedCollaborationEntries.map((entry) => <article className="calendar-item-row" key={entry.id}><div className="calendar-item-copy"><strong>{entry.title}</strong><span>{entry.type.replaceAll('-', ' ')} Ãƒâ€šÃ‚Â· {entry.status}</span></div><span className={`status-pill ${entry.status}`}>{entry.status}</span><button className="small-button" onClick={() => onNavigate('Collaborations')}>View collaboration</button></article>)}</div>}
      </section>
      <section className="panel"><div className="panel-head"><div><h2 className="panel-title">Content backlog</h2><p className="panel-description">Drafts ready to develop or place on the calendar.</p></div><span className="status-pill">{content.filter((item) => item.status === 'Draft').length} drafts</span></div>
        {content.some((item) => item.status === 'Draft') ? <div className="calendar-item-list">{content.filter((item) => item.status === 'Draft').map((item) => <article className="calendar-item-row" key={item.id}><div className="calendar-item-copy"><strong>{item.title}</strong><span>{item.format} Ãƒâ€šÃ‚Â· Draft</span></div><button className="small-button primary" onClick={() => onCreatePost(selectedDate, item)}>{releaseScope.instagramPublishing ? 'Schedule' : 'Plan date'}</button></article>)}</div> : <div className="empty-state"><div><strong>Your backlog is clear</strong>Save a draft in Content Studio to build your queue.</div></div>}
      </section>
    </div>
  </>

  return <>
    <PageTitle eyebrow={`${role === 'creator' ? 'Creator' : 'Brand'} workspace / Content`} title={title} description={page === 'Content Studio' ? (releaseScope.instagramPublishing ? 'Create content for your own connected demo account, manage drafts and simulate publishing.' : 'Plan content and manage drafts for your workspace.') : 'Search, filter and review your workspace content library.'} action={action} />
    <section className="panel"><div className="panel-head"><div><h2 className="panel-title">{page === 'Content Studio' ? 'Your content library' : 'Content performance'}</h2><p className="panel-description">Verified lifetime Reel metrics are clearly separated from simulated account trends.</p></div>{page !== 'Drafts' && page !== 'Published Content' && <label className="sr-only" htmlFor="content-format">Format filter</label>}</div>
      {page !== 'Drafts' && page !== 'Published Content' && <div className="module-toolbar"><label className="search-box"><Search size={15} aria-hidden="true" /><span className="sr-only">Search content</span><input aria-label="Search content" value={contentQuery} onChange={(event) => setContentQuery(event.target.value)} placeholder="Search titles, captions and formats" /></label><select className="filter-select" id="content-format" value={filter} onChange={(event) => setFilter(event.target.value)}><option>All</option><option>Reel</option><option>Photo</option><option>Carousel</option><option>Story</option><option>Video</option></select><span className="result-count">{filteredContent.length} items</span></div>}
      {page === 'Content Analytics' && <div className="content-analytics-grid"><div className="metric-highlight"><strong>1,353.3</strong><span>Average Reel views</span></div><div className="metric-highlight"><strong>168.5</strong><span>Median Reel views</span></div><div className="metric-highlight"><strong>39,746</strong><span>Highest lifetime views</span></div><div className="metric-highlight"><strong>44</strong><span>Media analyzed</span></div></div>}
      <ContentList items={filteredContent} onToast={onToast} onUpdateContent={onUpdateContent} canSubmitForReview={role === 'creator' && (page === 'Content Studio' || page === 'Drafts')} />
    </section>
    {page === 'Content Analytics' && <div className="insight-callout panel-spaced"><CircleHelp size={15} /><span>The large gap between mean and median is driven by one viral outlier. The dashboard does not combine its lifetime views with account-period totals.</span></div>}
  </>
}

function ContentList({ items, onToast, onUpdateContent, canSubmitForReview, onEdit }: { items: ContentItem[]; onToast: (message: string) => void; onUpdateContent: (id: string, updates: Partial<ContentItem>) => void; canSubmitForReview: boolean; onEdit?: (item: ContentItem) => void }) {
  if (!items.length) return <div className="empty-state"><div><strong>No content in this list yet</strong>Save a draft to populate this view.</div></div>
  return (
    <div className="content-list">
      {items.map((item) => (
        <div className="content-item-row" key={item.id}>
          <div className="content-item-icon"><Eye size={16} /></div>
          <div className="content-item-main"><strong>{item.title}</strong><span>{item.format} Ãƒâ€šÃ‚Â· {item.date}{item.time ? ` Ãƒâ€šÃ‚Â· ${item.time} IST` : ''}{!onEdit && item.mediaName ? ` Ãƒâ€šÃ‚Â· ${item.mediaName}` : ''}</span></div>
          <span className={`status-pill ${(item.approvalStatus ?? item.status).toLowerCase().replace(' ', '-')}`}>{item.approvalStatus ?? item.status}</span>
          {canSubmitForReview && item.status !== 'Published' && item.approvalStatus !== 'Pending review' && <button className="small-button" onClick={() => { onUpdateContent(item.id, { approvalStatus: 'Pending review' }); onToast(`${item.title} submitted to the shared brand review queue.`) }}>{item.approvalStatus === 'Revision requested' ? 'Resubmit for review' : 'Submit for review'}</button>}
          {onEdit && item.status !== 'Published' ? <button className="small-button" onClick={() => onEdit(item)}>Open in studio</button> : <button className="small-button" onClick={() => onToast(`${item.title}: ${item.approvalStatus ?? item.status} in the demo workspace.`)}>Details</button>}
        </div>
      ))}
    </div>
  )
}

function CreatorStudioWorkspace(props: WorkspacePagesProps) {
  const { page, studio, studioStart, content, searchQuery, onSearchHandled, onNavigate, onStudioChange, onStudioRecord, onUpdateContent, onToast } = props
  const [query, setQuery] = useState('')
  const [format, setFormat] = useState('All')
  const today = page === 'Published Content' ? kolkataToday() : null
  const analytics = useMemo(() => today ? analyzeContent(prepareContent(ownProfile, today), { period: 60, basis: 'lifetime' }) : null, [today])
  useEffect(() => { if (searchQuery) { setQuery(searchQuery); onSearchHandled() } }, [searchQuery, onSearchHandled])

  return <ContentStudio page={page} studio={studio} studioStart={studioStart} content={content} onNavigate={onNavigate} onChange={onStudioChange}
    onRecord={onStudioRecord} saveLegacy={onUpdateContent} analytics={analytics} library={(onEdit, excluded) => {
      const rows = content.filter(item => !excluded.has(item.id) && (page === 'Drafts' ? item.status === 'Draft' : page === 'Published Content' ? item.status === 'Published' : format === 'All' || item.format === format)
        && (!query || `${item.id} ${item.title} ${item.caption} ${item.format}`.toLowerCase().includes(query.toLowerCase())))
      return <Section id="studio-library" title={page === 'Published Content' ? 'Existing content library' : 'Workspace content library'} subtitle="Content already in your demo workspace.">
        <div className="module-toolbar">
          <label className="search-box"><Search size={15} aria-hidden="true" /><input aria-label="Search workspace content" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search workspace content" /></label>
          {page === 'Content Studio' && <select aria-label="Filter workspace content type" className="filter-select" value={format} onChange={event => setFormat(event.target.value)}>
            {['All', 'Photo', 'Reel', 'Carousel', 'Story', 'Video'].map(type => <option key={type}>{type}</option>)}
          </select>}
        </div>
        <ContentList items={rows} onToast={onToast} onUpdateContent={onUpdateContent} canSubmitForReview={page !== 'Published Content'} onEdit={onEdit} />
      </Section>
    }} />
}

function AnalyticsWorkspace({ page, dateRange }: { page: string; dateRange: string }) {
  const [metric, setMetric] = useState<ChartMetric>('views')
  const [audienceTab, setAudienceTab] = useState<'Followers' | 'Reached Audience' | 'Engaged Audience'>('Followers')
  const audienceDataset = audienceTab === 'Reached Audience' ? reachedDemographics : followerDemographics
  const audiencePopulation = audienceDataset.age.reduce((sum, item) => sum + item.value, 0)
  const ageMaximum = Math.max(...audienceDataset.age.map((item) => item.value))
  const locationData = audienceTab === 'Reached Audience' ? reachedDemographics.cities : followerDemographics.countries
  const locationMaximum = locationData ? Math.max(...locationData.map((item) => item.value)) : 0
  const titleMap: Record<string, string> = {
    'Growth Analytics': 'Growth analytics',
    'Audience Intelligence': 'Audience intelligence',
    'Engagement Analytics': 'Engagement analytics',
    'Audience Quality': 'Audience quality',
    'Posting Intelligence': 'Posting intelligence',
    'Content Analytics': 'Content analytics',
  }
  const isAudience = page === 'Audience Intelligence'
  const isEngagement = page === 'Engagement Analytics'
  return <>
    <PageTitle eyebrow="Creator workspace / Analytics" title={titleMap[page] ?? 'Creator intelligence'} description="Insights grounded in verified test metrics, with simulated comparisons labeled separately." />
    <div className="kpi-grid analytics-kpis"><Kpi label="Followers" value="1,794" note="Current verified snapshot" /><Kpi label="Views" value="5,374" note="Supplied snapshot Ãƒâ€šÃ‚Â· period unspecified" /><Kpi label="Accounts reached" value="489" note="Unique accounts Ãƒâ€šÃ‚Â· verified snapshot" /><Kpi label="Interactions" value="75" note="Verified snapshot" /><Kpi label="Engagement by reach" value="15.34%" note="75 interactions ÃƒÆ’Ã‚Â· 489 reach" /><Kpi label="Data coverage" value={isAudience ? audienceTab === 'Followers' ? '94.9%' : audienceTab === 'Reached Audience' ? audiencePopulation.toLocaleString('en-IN') : 'Unavailable' : 'Available'} note={isAudience ? audienceTab === 'Followers' ? 'Gender records / followers' : audienceTab === 'Reached Audience' ? 'Represented reached-age records' : 'Not enough activity' : 'Verified metrics'} /></div>
    <div className="module-grid">
      <section className="panel"><div className="panel-head"><div><h2 className="panel-title">{isAudience ? 'Audience reached over time' : isEngagement ? 'Interactions over time' : 'Performance trend'}</h2><p className="panel-description">Daily shape is simulated; aggregate totals are verified.</p></div><div className="segmented" role="group" aria-label="Trend metric">{(['views', 'reach', 'interactions'] as ChartMetric[]).map((item) => <button key={item} className={metric === item ? 'selected' : ''} aria-pressed={metric === item} onClick={() => setMetric(item)}>{item[0].toUpperCase() + item.slice(1)}</button>)}</div></div><PerformanceChart metric={metric} range={dateRange} /></section>
      <section className="panel"><div className="panel-head"><div><h2 className="panel-title">What this means</h2><p className="panel-description">Useful context before you act on the numbers.</p></div><WandSparkles size={18} className="panel-icon" /></div><div className="insight-list"><div className="insight-row"><div className="insight-icon"><Users size={15} /></div><span><strong>Reached audience</strong>India leads the verified reached-country breakdown, while Bangladesh leads follower country data.</span></div><div className="insight-row"><div className="insight-icon"><ArrowUpRight size={15} /></div><span><strong>Median matters</strong>The top Reel is an outlier at 39,746 lifetime views versus a 168.5 median.</span></div><div className="insight-row"><div className="insight-icon"><Filter size={15} /></div><span><strong>Coverage note</strong>Gender is unavailable for most followers. Missing data is not treated as zero audience.</span></div></div></section>
      {isAudience && <section className="panel module-wide"><div className="panel-head"><div><h2 className="panel-title">Audience demographics</h2><p className="panel-description">Verified age and demographic records. Percentages are calculated from represented counts only.</p></div><span className="status-pill">Verified snapshot</span></div><div className="audience-tabs" role="tablist" aria-label="Audience segment">{(['Followers', 'Reached Audience', 'Engaged Audience'] as const).map((tab) => <button key={tab} role="tab" aria-selected={audienceTab === tab} aria-controls="audience-panel" className={audienceTab === tab ? 'selected' : ''} onClick={() => setAudienceTab(tab)}>{tab}</button>)}</div>{audienceTab === 'Engaged Audience' ? <div className="unavailable-panel" role="tabpanel" id="audience-panel"><div className="empty-state"><div><strong>Engaged audience demographics unavailable</strong>The verified test did not have enough audience activity to report these demographics. No values are fabricated.</div></div></div> : <div className="audience-detail-grid" role="tabpanel" id="audience-panel"><div><h3 className="subsection-title">Age distribution</h3><p className="field-hint">{audiencePopulation.toLocaleString('en-IN')} represented age records</p><div className="demographic-grid">{audienceDataset.age.map((item) => <div className="demographic-item" key={item.label}><div className="demographic-bar"><span style={{ height: `${Math.max(5, item.value / ageMaximum * 100)}%` }} /></div><strong>{item.value.toLocaleString('en-IN')}</strong><span>{item.label}</span></div>)}</div></div><div><h3 className="subsection-title">Gender and top locations</h3><div className="audience-gender-list">{audienceDataset.gender.map((item) => <div className="audience-location-row" key={item.label}><span>{item.label}</span><strong>{item.value.toLocaleString('en-IN')}</strong></div>)}</div><h4 className="location-title">{audienceTab === 'Reached Audience' ? 'Top reached cities' : 'Top follower countries'}</h4><div className="audience-location-list">{locationData.slice(0, 5).map((item) => <div className="audience-location-row" key={item.label}><span>{item.label}<i><b style={{ width: `${Math.max(3, item.value / locationMaximum * 100)}%` }} /></i></span><strong>{item.value.toLocaleString('en-IN')}</strong></div>)}</div></div></div>}<p className="field-hint section-note">{audienceTab === 'Followers' ? 'Gender data is unavailable for most followers; age and gender counts represent their own reported coverage.' : 'Reached-audience demographic totals come from their reported window and should not be treated as unique 30-day account reach.'}</p></section>}
      {isEngagement && <section className="panel module-wide"><div className="panel-head"><div><h2 className="panel-title">Interactions by type</h2><p className="panel-description">Verified totals from the supplied account snapshot.</p></div></div><InteractionBars data={[{ label: 'Likes', value: 68 }, { label: 'Comments', value: 1 }, { label: 'Shares', value: 2 }, { label: 'Saves', value: 1 }, { label: 'Reposts', value: 1 }, { label: 'Replies', value: 0 }]} /></section>}
      {page === 'Growth Analytics' && <section className="panel module-wide"><div className="panel-head"><div><h2 className="panel-title">Growth context</h2><p className="panel-description">Historical daily values and forecasts are simulated because only a current follower snapshot was supplied.</p></div></div><div className="insight-callout"><CircleHelp size={15} /><span>Current follower count is 1,794. New followers, unfollows, net growth and growth velocity are not verified and are not invented here.</span></div></section>}
    </div>
  </>
}

function UtilityWorkspace({ role, page, brandName, content, campaigns, onNavigate, onUpdateContent, onToast, onExport, onReset }: { role: WorkspaceRole; page: string; brandName: string; content: ContentItem[]; campaigns: Campaign[]; onNavigate: (page: string, context?:string) => void; onUpdateContent: (id: string, updates: Partial<ContentItem>) => void; onToast: (message: string) => void; onExport: () => void; onReset: () => void }) {
  const creators = useVisibleCreators()
  const isBrand = role === 'brand'
  const workspaceLabel = isBrand ? commercialWorkspaceLabel(brandName) : 'Creator workspace'
  const agent = workspaceLabel === 'Agency workspace'
  const [query, setQuery] = useState('')
  const [notificationFilter, setNotificationFilter] = useState('All')
  const brandCampaigns = campaigns.filter((campaign) => campaignOwnerMatches(campaign, brandName))
  const brandBudget = brandCampaigns.reduce((sum, campaign) => sum + campaign.budget, 0)
  const brandCommitted = brandCampaigns.filter((campaign) => campaign.status === 'Open' || campaign.status === 'Active').reduce((sum, campaign) => sum + campaign.budget, 0)
  const title = page
  const descriptionByPage: Record<string, string> = {
    Earnings: 'Review simulated collaboration earnings and payment milestones.',
    'Media Kit': 'A public-ready profile and media kit with creator-controlled basic statistics.',
    Reports: 'Build a printable analytics report from the current demo dataset.',
    'Reports & Finance': `${brandName} campaign finances and performance estimates.`,
    'Creator CRM': 'A lightweight relationship view for creators in your brand pipeline.',
    'Content Approvals': 'Review submitted creator assets and simulate approval decisions.',
    'Affiliate & Attribution': 'Illustrative referral records for the demo; no external attribution source is connected.',
    'Campaign Analytics': 'Campaign contributions and modeled efficiency with attribution limits attached.',
    Notifications: 'A centralized inbox for updates from the simulated workspace.',
    Settings: agent ? 'Review workspace privacy and account access.' : 'Manage demo preferences, sharing controls and data reset.',
  }
  const customAction = page.includes('Report') ? <Button variant="outline" size="sm" onClick={onExport}><Download data-icon="inline-start" /> Export CSV</Button> : undefined
  return <>
    <PageTitle eyebrow={`${workspaceLabel} / ${page}`} title={title} description={descriptionByPage[page] ?? 'Workspace records and actions for the current demo account.'} action={customAction} />
    {page === 'Earnings' || page === 'Reports & Finance' ? <>
      <div className="kpi-grid"><Kpi label={isBrand ? 'Allocated campaign budget' : 'Total earnings'} value={isBrand ? formatINR(brandBudget) : 'ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¹1,84,500'} note="Simulated financial data" /><Kpi label={isBrand ? 'Committed budget' : 'Pending'} value={isBrand ? formatINR(brandCommitted) : 'ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¹42,000'} note={isBrand ? 'Open and active campaigns' : 'Demo payment milestones'} /><Kpi label={isBrand ? 'Uncommitted budget' : 'Completed'} value={isBrand ? formatINR(Math.max(0, brandBudget - brandCommitted)) : 'ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¹1,42,500'} note="No real payments processed" /><Kpi label="Campaigns" value={isBrand ? String(brandCampaigns.length).padStart(2, '0') : '08'} note="Across selected workspace" /></div>
      <section className="panel"><div className="panel-head"><div><h2 className="panel-title">Financial activity</h2><p className="panel-description">The amounts below are fictional and not tax or payment records.</p></div></div><div className="table-wrap"><table className="data-table"><thead><tr><th>Campaign</th><th>Milestone</th><th>Amount</th><th>Status</th></tr></thead><tbody>{[['Money habits that stick', 'Content approved', 'ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¹18,000', 'Pending'], ['Investing, made simple', 'Creator fee', 'ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¹32,000', 'Completed'], ['Everyday wellness edit', 'Usage rights', 'ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¹24,500', 'Pending']].map(([campaign, milestone, amount, status]) => <tr key={campaign}><td>{campaign}</td><td>{milestone}</td><td>{amount}</td><td><span className="status-pill">{status}</span></td></tr>)}</tbody></table></div></section>
    </> : page === 'Settings' ? <section className="panel settings-list"><div className="panel-head"><div><h2 className="panel-title">Privacy & demo settings</h2><p className="panel-description">Prototype authentication and demo data are not production security.</p></div></div>{role === 'creator' && <div className="setting-row"><div><strong>Analytics sharing</strong><span>Review the metrics you share through your portfolio and media kit.</span></div><button className="small-button" onClick={() => onNavigate('My Portfolio')}>Manage sharing</button></div>}{agent ? <div className="setting-row"><div><strong>Organization access</strong><span>{brandName} · Independent Agency organization</span></div><a className="small-button" href="/agent-access">Account access</a></div> : <><div className="setting-row"><div><strong>Connected Instagram account</strong><span>@askwealthcrafter Ãƒâ€šÃ‚Â· simulated connection Ãƒâ€šÃ‚Â· sample sync timestamp not supplied</span></div><span className="status-pill">Connected (demo)</span></div><div className="setting-row"><div><strong>Reset demo data</strong><span>Restore the original campaigns, applications and content.</span></div><button className="small-button" onClick={onReset}>Reset data</button></div></>}</section> : page === '__legacy_notifications' ? <section className="panel"><div className="panel-head"><div><h2 className="panel-title">Recent activity</h2><p className="panel-description">Updates from your demo creator and brand workflows.</p></div><button className="small-button" onClick={() => onToast('All notifications marked as read.')}>Mark all read</button></div>{[['New application received', 'FinEdge India Ãƒâ€šÃ‚Â· Money habits that stick', '2 hours ago'], ['Content ready for review', 'Budgeting for beginners Ãƒâ€šÃ‚Â· Creator Studio', 'Yesterday'], ['Campaign deadline approaching', 'Everyday wellness edit Ãƒâ€šÃ‚Â· 3 days remaining', 'Yesterday']].map(([title, detail, time]) => <div className="notification-row" key={title}><span className="notification-dot" /><div><strong>{title}</strong><span>{detail}</span></div><time>{time}</time></div>)}</section> : page === '__legacy_creator_crm' ? <section className="panel"><div className="panel-head"><div><h2 className="panel-title">Relationship pipeline</h2><p className="panel-description">Shared demo applications are used as CRM activity.</p></div></div><div className="crm-stages">{['Discovered', 'Saved', 'Contacted', 'Negotiating', 'Shortlisted', 'Contracted'].map((stage, index) => <div className="crm-stage" key={stage}><span>{stage}</span><strong>{index < 2 ? 3 + index : index === 4 ? 2 : 1}</strong></div>)}</div><div className="table-wrap"><table className="data-table"><thead><tr><th>Creator</th><th>Latest activity</th><th>Stage</th><th>Next follow-up</th></tr></thead><tbody>{[['Ananya Rao', 'Applied to Money habits that stick', 'Under review', 'Dec 08'], ['Aarav Nair', 'Shortlisted for Everyday wellness edit', 'Shortlisted', 'Dec 09'], ['Ishaan Reddy', 'Agreement accepted', 'Accepted', 'Dec 12']].map(([name, activity, status, date]) => <tr key={name}><td>{name}</td><td>{activity}</td><td><span className="status-pill">{status}</span></td><td>{date}</td></tr>)}</tbody></table></div></section> : page === '__legacy_content_approvals' ? <section className="panel"><div className="panel-head"><div><h2 className="panel-title">Content review queue</h2><p className="panel-description">Approval actions are simulated and do not publish to Instagram.</p></div></div>{content.some((item) => item.approvalStatus === 'Pending review' || item.approvalStatus === 'Revision requested') ? content.filter((item) => item.approvalStatus === 'Pending review' || item.approvalStatus === 'Revision requested').map((item) => <div className="content-item-row" key={item.id}><div className="content-item-icon"><Check size={15} /></div><div className="content-item-main"><strong>{item.title}</strong><span>{item.format} Ãƒâ€šÃ‚Â· submitted by Wealthcrafter Ãƒâ€šÃ‚Â· {item.approvalStatus}</span></div><button className="small-button" onClick={() => { onUpdateContent(item.id, { approvalStatus: 'Revision requested' }); onToast(`Revision requested for ${item.title}. The creator workspace is updated.`) }}>Request revision</button><button className="small-button primary" onClick={() => { onUpdateContent(item.id, { approvalStatus: 'Approved' }); onToast(`${item.title} approved. The creator can schedule it from Content Studio.`) }}>Approve</button></div>) : <div className="empty-state"><div><strong>No pending reviews</strong>New creator submissions appear here and decisions update the creator workspace.</div></div>}</section> : page === '__legacy_affiliate_attribution' ? <section className="panel"><div className="panel-head"><div><h2 className="panel-title">Referral performance</h2><p className="panel-description">Simulated attribution Ãƒâ€šÃ‚Â· 7-day click window Ãƒâ€šÃ‚Â· purchases are not inferred from Instagram activity.</p></div><Button variant="outline" size="sm" onClick={() => onToast('Demo referral link copied.')}>Copy tracking link</Button></div><div className="content-analytics-grid"><div className="metric-highlight"><strong>1,248</strong><span>Tracked link clicks</span></div><div className="metric-highlight"><strong>42</strong><span>Attributed conversions</span></div><div className="metric-highlight"><strong>ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¹84,000</strong><span>Modeled revenue</span></div><div className="metric-highlight"><strong>ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¹8,400</strong><span>Estimated commission</span></div></div></section> : page === '__legacy_media_library' ? <section className="panel"><div className="panel-head"><div><h2 className="panel-title">Generated media assets</h2><p className="panel-description">Generated sample assets only; creator and brand uploads are never stored in this library.</p></div><span className="status-pill">Generated samples only Ãƒâ€šÃ‚Â· uploads aren&apos;t retained</span></div><div className="media-gallery">{initialContent.filter((item) => item.mediaName).map((item) => <article className="media-tile" key={item.id}><img src={`/images/${item.mediaName}`} alt={`Generated media for ${item.title}`} /><strong>{item.title}</strong><span>Finance Ãƒâ€šÃ‚Â· generated sample</span></article>)}</div></section> : page.includes('Report') ? <section className="panel"><div className="panel-head"><div><h2 className="panel-title">Report builder</h2><p className="panel-description">Choose a report scope, then export the current demo data or print to PDF.</p></div></div><div className="form-row"><label className="form-field"><span>Report type</span><select className="form-control"><option>Creator performance</option><option>Audience intelligence</option><option>Campaign summary</option><option>Financial summary</option></select></label><label className="form-field"><span>Period</span><select className="form-control"><option>Last 30 days</option><option>Last 7 days</option><option>Last 90 days</option></select></label></div><div className="dialog-actions"><button className="small-button" onClick={() => onToast('Report preview generated for demo data.')}>Preview report</button><button className="small-button primary" onClick={() => {if(actorFeature('FUN-046'))window.print();else onToast('Export unavailable.')}}>Print / save PDF</button></div><p className="field-hint">Reports include methodology notes and identify verified versus simulated metrics.</p></section> : <section className="panel"><div className="panel-head"><div><h2 className="panel-title">Workspace snapshot</h2><p className="panel-description">A practical overview of this module&apos;s demo records.</p></div></div><div className="search-box"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter records" aria-label="Filter records" /></div><div className="insight-callout panel-spaced"><MessageSquareText size={15} /><span>Actions and records in this module are clearly labeled demo data. Use the workspace switcher to view the corresponding creator or brand side.</span></div><button className="small-button" onClick={() => onToast(`${page} preferences saved.`)}>Save preferences</button></section>}
    {page === 'Affiliate & Attribution' && <><section className="intel-metric-grid four"><Kpi label="Tracked clicks" value={new Intl.NumberFormat('en-IN').format(simulatedAffiliateRecords.reduce((sum, item) => sum + item.clicks, 0))} note="Simulated demo records" /><Kpi label="Tracked conversions" value={String(simulatedAffiliateRecords.reduce((sum, item) => sum + item.conversions, 0))} note="Illustrative only" /><Kpi label="Affiliate commission" value={formatINR(simulatedAffiliateRecords.reduce((sum, item) => sum + item.commission, 0))} note="No real payment" /><Kpi label="Attribution source" value="Demo only" note="No external connector" /></section><section className="panel"><div className="panel-head"><div><h2 className="panel-title">Referral activity</h2><p className="panel-description">Every click and conversion below is a seeded simulated record, not a verified Instagram journey.</p></div><span className="data-badge">Simulated</span></div><div className="table-wrap"><table className="data-table"><thead><tr><th>Campaign</th><th>Source</th><th>Clicks</th><th>Conversions</th><th>Cost / conversion</th><th>Commission</th></tr></thead><tbody>{simulatedAffiliateRecords.map((item) => <tr key={item.id}><td><strong>{item.campaign}</strong></td><td>{item.source}</td><td className="numeric-cell">{item.clicks}</td><td className="numeric-cell">{item.conversions}</td><td className="numeric-cell">{formatINR(item.commission / item.conversions)}</td><td className="numeric-cell">{formatINR(item.commission)}</td></tr>)}</tbody></table></div><div className="insight-callout conversion-caveat"><ShieldCheck size={15} /><span>Production tracked clicks, conversion events and payouts require a separately configured attribution source. Independent account metrics do not prove a person-level journey.</span></div></section></>}
    {page === 'Creator CRM' && <section className="panel"><div className="panel-head"><div><h2 className="panel-title">Creator relationship workspace</h2><p className="panel-description">Fictional marketplace profiles with declared contact and collaboration signals only.</p></div><span className="data-badge">{creators.length} demo profiles</span></div><div className="module-toolbar"><label className="search-box"><Search size={15} aria-hidden="true" /><input aria-label="Search creator relationships" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, category or city" /></label></div><div className="table-wrap"><table className="data-table creator-results-table"><thead><tr><th>Creator</th><th>Category</th><th>City</th><th>Engagement</th><th>Indicative rate</th><th>Relationship</th></tr></thead><tbody>{creators.filter((creator) => `${creator.name} ${creator.category} ${creator.city} ${creator.language}`.toLowerCase().includes(query.toLowerCase())).map((creator) => <tr key={creator.id}><td><strong>{creator.name}</strong><span className="table-subline">{creator.handle}</span></td><td>{creator.category}</td><td>{creator.city}</td><td className="numeric-cell">{creator.engagement}%</td><td className="numeric-cell">{formatINR(creator.rate)}</td><td><span className="status-pill">No CRM history</span></td></tr>)}</tbody></table></div></section>}
    {page === 'Notifications' && (() => { const notifications = [...campaigns.filter((campaign) => !isBrand || campaignOwnerMatches(campaign, brandName)).map((campaign) => ({ id: campaign.id, type: 'Campaigns', label: campaign.title, detail: `Campaign status: ${campaign.status}`, page: isBrand ? 'Campaigns' : 'Brand Opportunities' })), ...content.map((item) => ({ id: item.id, type: 'Content', label: item.title, detail: `Content status: ${item.approvalStatus ?? item.status}`, page: item.status === 'Published' && releaseScope.instagramPublishing ? 'Published Content' : 'Content Studio' }))]; const visible = notifications.filter((item) => notificationFilter === 'All' || item.type === notificationFilter); return <section className="panel"><div className="panel-head"><div><h2 className="panel-title">Workspace notifications</h2><p className="panel-description">Updates are derived from this browserÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢s simulated workspace records.</p></div><span className="status-pill">{visible.length} updates</span></div><div className="audience-tabs" role="group" aria-label="Filter notifications">{['All', 'Campaigns', 'Content'].map((filter) => <button key={filter} className={notificationFilter === filter ? 'selected' : ''} aria-pressed={notificationFilter === filter} onClick={() => setNotificationFilter(filter)}>{filter}</button>)}</div>{visible.map((item) => <button className="notification-row notification-action" key={`${item.type}-${item.id}`} onClick={() => onNavigate(item.page)}><span className="notification-dot" /><div><strong>{item.label}</strong><span>{item.detail}</span></div><span className="notification-open">Open</span></button>)}</section> })()}
    {page === 'Reports' && <section className="panel"><div className="panel-head"><div><h2 className="panel-title">Performance report</h2><p className="panel-description">Verified Wealthcrafter snapshot metrics and separate simulated comparisons.</p></div></div><div className="insight-callout"><CircleHelp size={15} /><span>Reports do not combine content lifetime results with account-period totals. Forecasts and cohort comparisons remain labeled as simulated.</span></div><div className="dialog-actions"><button className="small-button primary" onClick={onExport}>Export current report CSV</button><button className="small-button" onClick={() => {if(actorFeature('FUN-046'))window.print();else onToast('Export unavailable.')}}>Print / save PDF</button></div></section>}
  </>
}

export function WorkspacePages(props: WorkspacePagesProps) {
  const access=usePlan()
  const { role, page, brandName, campaigns, applications, content, savedCreatorIds, comparedCreatorIds, onToggleCompare, onCreatePost, onUpdateContent, onDuplicateContent, onCreateCampaign, onEditCampaign, onSaveCreator, onRemoveSavedCreators, onApplyCampaign, onCampaignStatus, onApplicationStatus, onInviteCreator, onExport, onToast } = props
  if (role === 'brand' && page === 'Content Approvals') return null
  if (role === 'creator' && page === 'Potential Market Finder' && props.portfolio) return <MarketFinder portfolio={props.portfolio}
    professional={props.professional} now={props.actionNow} onChange={props.onProfessionalChange} onNavigate={props.onNavigate} onToast={onToast} />
  if (role === 'creator' && page === 'Areas to Improve') return <AreasToImprove professional={props.professional}
    now={props.actionNow} onChange={props.onProfessionalChange} onNavigate={props.onNavigate} onToast={onToast} />
  const experimentView = /^(?:market-(?:example|account):c17-[a-f0-9]{1,8}|improvement-(?:example|account):c18-[a-f0-9]{16})$/.test(props.searchQuery)
  const planView = props.searchQuery === 'improvement-plan' || props.searchQuery === 'improvement-plan-example'
  if (role === 'creator' && props.portfolio && ['Collaborations', 'Earnings', 'Reports', 'Campaigns', 'Brand Opportunities', 'Growth & experiments'].includes(page)) return <CreatorBusinessWorkspace page={page} professional={props.professional} portfolio={props.portfolio} campaigns={campaigns} applications={applications} content={content} studio={props.studio} actionCounts={props.actionCounts} negotiationRecords={props.negotiationRecords} onInvitationResponse={props.onInvitationResponse} onInvitationWithdraw={props.onInvitationWithdraw} onSubmitOffer={props.onSubmitOffer} onAcceptOffer={props.onAcceptOffer} onDeclineNegotiation={props.onDeclineNegotiation} marketExperimentView={page === 'Growth & experiments' && experimentView && access.feature(props.searchQuery.startsWith('market-')?'C17-CR-NEW01':'C18-CR-NEW02').allowed ? props.searchQuery : undefined} privatePlanView={page === 'Growth & experiments' && planView && access.feature('C18-CR-NEW02').allowed ? props.searchQuery : undefined} onChange={props.onProfessionalChange} onPortfolioChange={props.onPortfolioChange} onApply={onApplyCampaign} onApplicationStatus={onApplicationStatus} onNavigate={props.onNavigate} onExport={onExport} onToast={onToast} />
  if (role === 'creator' && page === 'Notifications') return <CreatorActionCenterPage actions={props.actionItems} counts={props.actionCounts} resolved={props.actionState.resolved} now={props.actionNow} onAction={props.onActionOperation} onNavigate={props.onNavigate} />
  if (role === 'brand' && page === 'Notifications' && sharedNotificationsEnabled) return null
  if (role === 'creator' && page === 'Settings' && props.portfolio) return <CreatorAccountSettingsPage ownerId={verifiedCreatorProfile.id} profile={props.portfolio} availability={props.professional.availability} preferences={props.actionPreferences}
    onSavePreferences={props.onSaveActionPreferences} onSaveTimezone={props.onSaveCreatorTimezone} onNavigate={props.onNavigate} />
  if(role==='brand' && page==='Applications')return <ApplicationReview key={brandName+':'+props.searchQuery} brand={brandName} campaigns={campaigns} applications={applications} directory={props.comparisonDirectory} published={props.brandPortfolio} preparedPool={props.applicationPool} lists={props.shortlists} day={props.comparisonDate} reference={props.planningReference} initialCampaign={props.searchQuery} decide={props.onDecideApplications} compare={ids=>props.onCompareSelected(ids,true)} navigate={props.onNavigate}/>
  if(role==='brand' && page==='Collaborations')return <NegotiationWorkspace role={role} brandId={brandName} creatorId="" applications={applications} campaigns={campaigns.filter((campaign) => campaign.brand === brandName).map(projectNegotiationCampaign)} records={props.negotiationRecords} onInvitationResponse={props.onInvitationResponse} onInvitationWithdraw={props.onInvitationWithdraw} onSubmitOffer={props.onSubmitOffer} onAcceptOffer={props.onAcceptOffer} onDeclineNegotiation={props.onDeclineNegotiation} onToast={onToast}/>
  if (role === 'brand' && commercialIntelligenceTab(page)) {
    const creatorPrivateData = props.professional
    const brandProfessional = {
      deals: [],
      availability: { status: creatorPrivateData.availability.status },
      amplificationCampaigns: creatorPrivateData.amplificationCampaigns,
      authorizations: creatorPrivateData.authorizations,
      budgetPlans: creatorPrivateData.budgetPlans,
      relationshipNotes: creatorPrivateData.relationshipNotes,
    }
    return <BrandIntelligenceWorkspace planner={<CampaignPlanning initialCampaign={props.searchQuery} onReviewPlan={reference=>{props.onPlanningReference(reference);props.onNavigate('Applications',reference.spec.campaign)}} summaries={props.brandDashboard?.campaigns} key={brandName} brand={brandName} campaigns={campaigns} applications={applications} lists={props.shortlists} directory={props.comparisonDirectory} day={props.comparisonDate} published={props.brandPortfolio} navigate={props.onNavigate}/>} page={page} brandName={brandName} campaigns={campaigns} applications={applications} professional={brandProfessional} onChange={props.onProfessionalChange} onInviteCreator={onInviteCreator} onToast={onToast} onNavigate={props.onNavigate} />
  }
  if (role === 'creator' && props.portfolio && (page === 'My Portfolio' || page === 'Portfolio Builder' || page === 'Media Kit')) return <CreatorPortfolio key={page} kitMode={page === 'Media Kit'}
    portfolio={props.portfolio} studio={props.studio} collaborations={props.professional.deals} focusSharing={props.searchQuery === 'analytics-sharing'} onNavigate={props.onNavigate} onChange={props.onPortfolioChange} onToast={onToast} />
  if (page === 'Overview') return role === 'brand'
    ? <BrandOverview brandName={brandName} dashboard={props.brandDashboard} campaigns={campaigns} applications={applications} negotiationRecords={props.negotiationRecords} now={props.actionNow} onNavigate={props.onNavigate} />
    : null

  if (role === 'brand' && ['Discover Creators', 'Recommended Creators', 'Creator Comparison', 'Creator Evaluation', 'Saved Creators'].includes(page)) {
    return <CreatorDiscovery evaluationDeliveries={props.evaluationDeliveries} key={brandName} comparisonDirectory={props.comparisonDirectory} comparisonDate={props.comparisonDate} brandPortfolio={props.brandPortfolio} page={page} brandName={brandName} campaigns={campaigns} savedCreatorIds={savedCreatorIds} shortlists={props.shortlists} comparedCreatorIds={comparedCreatorIds} onSaveCreator={onSaveCreator} onRemoveSavedCreators={onRemoveSavedCreators} onToggleCompare={onToggleCompare} onCompareSelected={props.onCompareSelected} onCreateShortlist={props.onCreateShortlist} onUpdateShortlist={props.onUpdateShortlist} onDeleteShortlist={props.onDeleteShortlist} onInviteCreator={onInviteCreator} onNavigate={props.onNavigate} onToast={onToast} initialSearch={props.searchQuery} onSearchHandled={props.onSearchHandled} />
  }
  if (['Campaigns', 'Brand Opportunities', 'My Applications', 'Applications', 'Collaborations', 'Campaign Planner', 'Campaign Analytics'].includes(page)) {
    return <CampaignWorkspace brandPortfolio={props.brandPortfolio} role={role} page={page} brandName={brandName} campaigns={campaigns} applications={applications} shortlists={props.shortlists} savedCreatorIds={savedCreatorIds} collaborationApplicationIds={new Set(props.professional.deals.filter((deal) => !['Completed', 'Cancelled', 'Paid'].includes(deal.status)).map((deal) => deal.applicationId).filter((id): id is string => Boolean(id?.trim())))} onCreateCampaign={onCreateCampaign} onEditCampaign={onEditCampaign} onApplyCampaign={onApplyCampaign} onCampaignStatus={onCampaignStatus} onApplicationStatus={onApplicationStatus} onToast={onToast} onNavigate={props.onNavigate} initialSearch={props.searchQuery} onSearchHandled={props.onSearchHandled} />
  }
  if (!isReleasedWorkspacePage(page)) return null
  if (role === 'creator' && studioPages.some(section => section === page)) return <CreatorStudioWorkspace {...props} />
  if (['Content Studio', 'Content Calendar', 'Drafts', 'Published Content'].includes(page)) {
    return <CreatorContentWorkspace role={role} brandName={brandName} page={page} content={content} onCreatePost={onCreatePost} onUpdateContent={onUpdateContent} onDuplicateContent={onDuplicateContent} onToast={onToast} initialSearch={props.searchQuery} onSearchHandled={props.onSearchHandled} professional={props.professional} ownerCreatorId={verifiedCreatorProfile.id} onNavigate={props.onNavigate} />
  }
  if (role === 'creator' && ['Growth Analytics', 'Growth Forecast', 'Audience Intelligence', 'Engagement Analytics', 'Audience Quality', 'Posting Intelligence', 'Content Analytics'].includes(page)) {
    return <IntelligenceWorkspace page={page} dateRange={props.dateRange} onDateRangeChange={props.onDateRangeChange} />
  }
  return <UtilityWorkspace role={role} page={page} brandName={brandName} content={content} campaigns={campaigns} onNavigate={props.onNavigate} onUpdateContent={onUpdateContent} onToast={onToast} onExport={onExport} onReset={props.onReset} />
}
