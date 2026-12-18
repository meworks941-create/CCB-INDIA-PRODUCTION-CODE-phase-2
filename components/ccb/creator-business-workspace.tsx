'use client'

import { WorkspaceTabs } from './workspace-tabs'
import { releaseScope, isReleasedWorkspacePage } from '@/lib/release-scope'
import { FeatureSection, usePlan } from './subscription'
import {useContext} from 'react'
import {NetworkContext} from './connections'
import {organizationForWorkspace} from '@/lib/connections/local'

import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import { ArrowDownToLine, ArrowRight, ArrowUpRight, BadgeCheck, CalendarDays, Check, CheckCircle2, CircleHelp, Clock3, Copy, Download, FileBarChart, FileCheck2, FileText, HandCoins, HeartHandshake, Lightbulb, Link2, MapPin, Plus, ReceiptText, Search, ShieldCheck, Sparkles, Target, TrendingUp, Users, WalletCards, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { creators, formatINR, verifiedCreatorProfile, type Application, type ApplicationStatus, type Campaign, type ContentItem } from '@/lib/ccb-data'
import { getDealTotal, type CollaborationRecord, type CreatorCaseStudy, type DealStatus, type GrowthGoal, type Invoice, type ProfessionalDemoState, type Quotation } from '@/lib/professional-data'
import type { PortfolioProfile } from '@/lib/portfolio-data'
import type { ActionSummaryCounts } from '@/lib/action-center/contracts'
import { allowedApplicationTransitions } from '@/lib/opportunity-applications'
import { projectCreatorOpportunity, type CreatorOpportunityProjection } from '@/lib/campaigns/projections'
import { formatCampaignMoney } from '@/lib/campaigns/money'
import { evaluateOpportunity, filterOpportunityMatches, isValidDateOnly, rankOpenOpportunities, type OpportunityMatch } from '@/lib/opportunity-intelligence'
import { PostLifecycleChart } from './charts'
import { GrowthPlanner } from './growth-planner'
import { plannerContent } from '@/lib/growth-planner/constraints'
import { ContentExperimentLab } from './content-experiment-lab'
import { CollaborationWorkspace } from './collaboration-workspace'
import { NegotiationWorkspace } from './negotiation-workspace'
import { projectNegotiationCampaign } from '@/lib/collaborations/negotiation'
import { CampaignReports } from './campaign-reports'
import type { StudioState } from '@/lib/content-studio/storage'
import { emptyWorkflow } from '@/lib/collaborations/workflow'
import { EmptyState, Explainer, Footnote, Section, kolkataToday, niceDate } from './insight-kit'

type CreatorBusinessTab = 'Passport' | 'Growth & experiments' | 'Opportunities' | 'Deals & availability' | 'Pricing & quotes' | 'Earnings & invoices' | 'Reports & portfolio' | 'Partnership ads & actions'
type CreatorBusinessWorkspaceProps = {
  page: string
  professional: ProfessionalDemoState
  portfolio: PortfolioProfile
  campaigns: Campaign[]
  applications: Application[]
  negotiationRecords: CollaborationRecord[]
  onInvitationResponse: (applicationId: string, decision: 'accept' | 'decline') => void
  onInvitationWithdraw: (applicationId: string) => void
  onSubmitOffer: (applicationId: string, terms: unknown, expectedRevision: number) => boolean
  onAcceptOffer: (applicationId: string, expectedRevision: number, availabilityConfirmed: boolean, requirementsConfirmed: boolean) => void
  onDeclineNegotiation: (applicationId: string, expectedRevision: number) => void
  content: ContentItem[]
  studio: StudioState
  actionCounts: ActionSummaryCounts
  marketExperimentView?: string
  privatePlanView?: string
  onChange: (update: (current: ProfessionalDemoState) => ProfessionalDemoState) => void
  onPortfolioChange: (portfolio: PortfolioProfile) => void
  onApply: (campaignId: string, proposedFee: number, creatorId?: string, acknowledged?:boolean) => boolean | Promise<boolean>
  onApplicationStatus: (applicationId: string, status: ApplicationStatus) => void
  onNavigate: (page: string) => void
  onExport: () => void
  onToast: (message: string) => void
}

export const creatorBusinessTabs: CreatorBusinessTab[] = ['Passport', 'Growth & experiments', 'Opportunities', 'Deals & availability', 'Pricing & quotes', 'Earnings & invoices', 'Reports & portfolio', 'Partnership ads & actions']
const tabByPage: Record<string, CreatorBusinessTab> = { Collaborations: 'Deals & availability', Earnings: 'Earnings & invoices', Reports: 'Reports & portfolio', Campaigns: 'Opportunities', 'Brand Opportunities': 'Opportunities', 'Growth & experiments': 'Growth & experiments' }
const dealStatuses: DealStatus[] = ['New enquiry', 'In discussion', 'Quotation sent', 'Negotiating', 'Agreement sent', 'Confirmed', 'In production', 'Submitted for review', 'Revision requested', 'Approved', 'Published', 'Completed', 'Payment pending', 'Paid', 'Cancelled']
const formatNames = ['Reel', 'Story', 'Carousel', 'Photo', 'UGC', 'Ambassador'] as const
const responseTemplates = {
  'Requesting a higher budget': 'Thank you for sharing the brief. Based on the deliverables and production scope, my proposed fee is [target]. I would be glad to adjust the scope if the current budget is fixed.',
  'Explaining usage rights': 'The quoted fee covers organic social use for [duration]. Paid amplification or extended licensing can be added as a separately scoped usage-rights line item.',
  'Negotiating exclusivity': 'I can consider category exclusivity for [duration]. Could we confirm the category, geography and exact dates so I can price the restriction accurately?',
  'Requesting an advance': 'To reserve the production dates, I typically request [advance]% on confirmation, with the remaining balance due on approval or publication.',
  'Additional revisions': 'The agreed scope includes [included] revision rounds. I can accommodate additional revisions at [rate] per round, subject to the agreed publishing deadline.',
  'Quotation follow-up': 'I am following up on quotation [number], valid until [date]. Please let me know if you would like to confirm the current scope or discuss an adjustment.',
  'Overdue payment': 'A quick follow-up on invoice [number], due [date]. Please let me know if you need another copy or an updated payment schedule.',
  'Declining an offer': 'Thank you for thinking of me. I am unable to take this project on within the current scope and timing, but I appreciate the invitation and hope we can work together in the future.',
}

const number = (value: number) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 }).format(value)
const dateLabel = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
const todayISO = () => new Date().toISOString().slice(0, 10)
const isClosedDeal = (deal: CollaborationRecord) => ['Completed', 'Paid', 'Cancelled'].includes(deal.status)
const dealAmount = (deal: CollaborationRecord) => deal.agreed || deal.negotiated || deal.proposed

function MetricCard({ label, value, note, tone = 'purple' }: { label: string; value: string; note: string; tone?: 'purple' | 'blue' | 'teal' | 'orange' }) {
  return <article className="toolkit-metric"><span className={`toolkit-metric-icon ${tone}`}><TrendingUp size={15} /></span><div className="toolkit-metric-copy"><span>{label}</span><strong>{value}</strong><small>{note}</small></div></article>
}

function SectionHeading({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="panel-head"><div><h2 className="panel-title">{title}</h2><p className="panel-description">{description}</p></div>{action}</div>
}

function publicCompensation(terms:CreatorOpportunityProjection['compensation']) {
  if(!terms)return 'Not specified'
  const amount=terms.minimum!==undefined && terms.maximum!==undefined ? terms.minimum+'–'+terms.maximum :
    terms.minimum!==undefined?'from '+terms.minimum:terms.maximum!==undefined?'up to '+terms.maximum:'amount to discuss'
  return terms.currency+' '+amount+' '+terms.basis.replaceAll('-',' ')
}

export function OpportunityCard({ match, saved, compensation, application, onOpen, onToggleSave }: { match: OpportunityMatch<import('@/lib/opportunity-factors').MatchCampaign>; compensation:CreatorOpportunityProjection['compensation']; saved: boolean; application?: Pick<Application,'status'>; onOpen: (event?: MouseEvent<HTMLButtonElement>) => void; onToggleSave: () => void }) {
  const { campaign } = match
  const deadline = isValidDateOnly(campaign.deadline) ? niceDate(campaign.deadline) : 'Not provided'
  const formats = campaign.requiredFormats?.filter((value) => typeof value === 'string' && value.trim()).join(' Â· ')
  return <article className="opportunity-discovery-card">
    <div className="opportunity-discovery-head"><div><span className="opportunity-discovery-brand">{campaign.brand}</span><h3>{campaign.title}</h3></div><span className={`status-pill ${match.eligibility}`}>{match.label}</span></div>
    <p className="opportunity-discovery-description">{campaign.description || 'The brand has not provided a description.'}</p>
    <div className="opportunity-discovery-meta">
      <span>{campaign.category || 'Category not specified'}</span>
      <span><MapPin size={12} aria-hidden="true" />{campaign.city ? `${campaign.city} Â· remote terms not specified` : 'Location not specified'}</span>
      <span>{formats ? `Formats: ${formats}` : 'Formats not specified'}</span>
      <span>Apply by {deadline}</span>
    </div>
    <div className="opportunity-discovery-compensation"><span>Creator compensation · {publicCompensation(compensation)}</span></div>
    {application ? <p className="opportunity-discovery-applied">Applied Â· {application.status}</p> : null}
    <ul className="opportunity-discovery-reasons">{match.reasons.slice(0, 2).map((reason) => <li key={reason}>{reason}</li>)}</ul>
    <div className="opportunity-discovery-actions"><button type="button" className="small-button" aria-pressed={saved} onClick={onToggleSave}>{saved ? 'Saved' : 'Save opportunity'}</button><button type="button" className="small-button primary" onClick={onOpen}>{application ? 'View application' : 'View details'}</button></div>
  </article>
}

export function OpportunityDetailDrawer({ campaign, match, compensation, application, creator, availability, onClose, onApply, onNavigate }: {
  compensation:CreatorOpportunityProjection['compensation']
  campaign: import('@/lib/opportunity-factors').MatchCampaign | null
  match: OpportunityMatch<import('@/lib/opportunity-factors').MatchCampaign> | null
  application?: Pick<Application,'status'>
  creator: {id:string;rate?:number}
  availability?: ProfessionalDemoState['availability']['status']
  onClose: () => void
  onApply: (campaignId: string, proposedFee: number, creatorId?: string, acknowledged?:boolean) => boolean | Promise<boolean>
  onNavigate: (page: string) => void
}) {
  const [confirming, setConfirming] = useState(false)
  const [proposedFee, setProposedFee] = useState(creator.rate===undefined ? '' : String(creator.rate))
  const [acknowledged, setAcknowledged] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [closeButton, setCloseButton] = useState<HTMLButtonElement | null>(null)
  const drawerRef = useRef<HTMLElement | null>(null)
  useEffect(() => { closeButton?.focus() }, [closeButton])
  useEffect(() => {
    const keepFocusInDrawer = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return
      const drawer = drawerRef.current
      if (!drawer) return
      const focusable = [...drawer.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
      if (!focusable.length) { event.preventDefault(); return }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', keepFocusInDrawer)
    return () => window.removeEventListener('keydown', keepFocusInDrawer)
  }, [])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!campaign || !match || application || !match.applicationOpen || match.eligibility === 'ineligible') return
    const amount = Number(proposedFee)
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 100_000_000) {
      setError('Enter a whole-number proposed fee between â‚¹1 and â‚¹10 crore.')
      return
    }
    if (match.eligibility === 'unconfirmed' && !acknowledged) {
      setError('Review the unconfirmed information before submitting.')
      return
    }
    setSubmitting(true)
    const success = await onApply(campaign.id, amount, creator.id, acknowledged)
    if (success) onClose()
    else { setSubmitting(false); setError('This opportunity changed or an application already exists. Review the current listing.') }
  }

  const canStartApplication = Boolean(campaign && match && !application && match.applicationOpen && match.eligibility !== 'ineligible')
  const deadline = campaign && isValidDateOnly(campaign.deadline) ? niceDate(campaign.deadline) : 'Not specified'

  return <div className="overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <aside ref={drawerRef} className="drawer opportunity-detail-drawer" role="dialog" aria-modal="true" aria-labelledby="opportunity-detail-title">
      <div className="drawer-head"><div><span className="toolkit-eyebrow">Opportunity details</span><h2 id="opportunity-detail-title">{campaign?.title ?? 'Opportunity details unavailable'}</h2></div><button ref={setCloseButton} type="button" className="drawer-close" aria-label="Close opportunity details" onClick={onClose}>Ã—</button></div>
      {!campaign ? <EmptyState title="This opportunity is no longer available" body="Its original listing could not be found. Your application history, if any, remains available in My Applications." /> : <>
        <p className="opportunity-detail-brand">{campaign.brand} Â· {campaign.category || 'Category not specified'}</p>
        <p className="opportunity-detail-copy">{campaign.description || 'The brand has not provided a description.'}</p>
        <dl className="opportunity-detail-facts">
          <div><dt>Location</dt><dd>{campaign.city || 'Not specified'} Â· remote terms not specified</dd></div>
          <div><dt>Application deadline</dt><dd>{deadline}</dd></div>
          <div><dt>Creator compensation</dt><dd>{publicCompensation(compensation)}</dd></div>
          <div><dt>Required formats</dt><dd>{campaign.requiredFormats?.length ? campaign.requiredFormats.join(' Â· ') : 'Not specified'}</dd></div>
          <div><dt>Required skills</dt><dd>Not specified in the current listing</dd></div>
          <div><dt>Required languages</dt><dd>{campaign.requiredLanguages?.length ? campaign.requiredLanguages.join(' Â· ') : 'Not specified'}</dd></div>
          <div><dt>Deliverables per creator</dt><dd>{campaign.deliverableCount ? String(campaign.deliverableCount) : 'Not specified'}</dd></div>
          <div><dt>Campaign objective</dt><dd>{campaign.objective || 'Not specified'}</dd></div>
          <div><dt>Campaign period</dt><dd>{campaign.startDate && isValidDateOnly(campaign.startDate) ? niceDate(campaign.startDate) : 'Not specified'}{campaign.endDate && isValidDateOnly(campaign.endDate) ? ` â€“ ${niceDate(campaign.endDate)}` : ''}</dd></div>
          <div><dt>Audience focus</dt><dd>{[campaign.targetCountry, campaign.targetAgeGroups?.join(', ')].filter(Boolean).join(' Â· ') || 'Not specified'}</dd></div>
          <div><dt>Content guidance</dt><dd>{campaign.contentGuidelines || 'Not specified'}</dd></div>
        </dl>
        <section className="opportunity-detail-match" aria-labelledby="opportunity-fit-title">
          <div className="opportunity-detail-match-head"><strong id="opportunity-fit-title">{match?.label ?? 'Explore opportunity'}</strong><span className={`status-pill ${match?.eligibility ?? 'unconfirmed'}`}>{match?.eligibility ?? 'unconfirmed'}</span></div>
          <ul>{(match?.reasons ?? ['There is not enough profile information to explain compatibility.']).map((reason) => <li key={reason}>{reason}</li>)}</ul>
          {match?.eligibilityReasons.length ? <div className="opportunity-detail-warning"><strong>Needs your review</strong><ul>{match.eligibilityReasons.map((reason) => <li key={reason}>{reason}</li>)}</ul></div> : null}
          <p className="field-hint">This directional comparison does not predict selection, campaign results or earnings. Fresh audience and per-creator payment evidence are not available in the current listing data.</p>
        </section>
        {availability && availability !== 'Available' && <p className="opportunity-availability-note">Your current availability is marked {availability.toLowerCase()}. Check your commitments in Collaborations before applying.</p>}
        {application ? <div className="opportunity-detail-applied"><strong>You have already applied</strong><span>Current status: {application.status}</span><button type="button" className="small-button primary" onClick={() => onNavigate('My Applications')}>Open My applications</button></div> : null}
        {!application && !confirming && <div className="dialog-actions"><button type="button" className="small-button" onClick={onClose}>Back to opportunities</button><button type="button" className="small-button primary" disabled={!canStartApplication} onClick={() => { setConfirming(true); setError('') }}>{canStartApplication ? 'Review & apply' : 'Applications unavailable'}</button></div>}
        {!application && confirming && <form className="opportunity-application-form" onSubmit={submit}>
          <h3>Review your application</h3>
          <label htmlFor="opportunity-proposed-fee">Your proposed fee (â‚¹)<input id="opportunity-proposed-fee" type="number" min="1" max="100000000" step="1" value={proposedFee} onChange={(event) => { setProposedFee(event.target.value); setError('') }} required /></label>
          <p className="field-hint">{creator.rate===undefined?'Enter the fee you want to propose.':'Your profile rate is prefilled. Confirm the fee you want to propose.'}</p>
          {match?.eligibility === 'unconfirmed' ? <label className="opportunity-acknowledgement"><input type="checkbox" checked={acknowledged} onChange={(event) => { setAcknowledged(event.target.checked); setError('') }} />I reviewed the missing or unconfirmed listing information.</label> : null}
          {error && <p className="opportunity-application-error" role="alert">{error}</p>}
          <div className="dialog-actions"><button type="button" className="small-button" disabled={submitting} onClick={() => { setConfirming(false); setAcknowledged(false); setError('') }}>Cancel</button><button type="submit" className="small-button primary" disabled={submitting || (match?.eligibility === 'unconfirmed' && !acknowledged)}>{submitting ? 'Submittingâ€¦' : 'Submit application'}</button></div>
        </form>}
      </>}
      {creator.rate!==undefined && <Footnote>Demonstration workspace Â· applications are saved in this browser and do not contact a brand.</Footnote>}
    </aside>
  </div>
}

function GoalProgress({ goal, onUpdate }: { goal: GrowthGoal; onUpdate: (id: string, value: number) => void }) {
  const progress = Math.max(0, Math.min(100, (goal.currentValue - goal.startValue) / Math.max(goal.targetValue - goal.startValue, 1) * 100))
  const daysRemaining = Math.max(0, Math.ceil((new Date(`${goal.targetDate}T23:59:59`).getTime() - Date.now()) / 86400000))
  const daysElapsed = Math.max(1, Math.ceil((Date.now() - new Date(`${goal.startDate}T00:00:00`).getTime()) / 86400000))
  const dailyRate = Math.max(0, (goal.currentValue - goal.startValue) / daysElapsed)
  const estimateDays = dailyRate > 0 ? Math.ceil((goal.targetValue - goal.currentValue) / dailyRate) : null
  const onTrack = progress >= Math.min(100, daysElapsed / Math.max(daysElapsed + daysRemaining, 1) * 100 - 8)
  const [draftValue, setDraftValue] = useState(String(goal.currentValue))
  const updateValue = () => {
    const parsed = Number(draftValue)
    if (Number.isFinite(parsed) && parsed >= 0) onUpdate(goal.id, parsed)
  }
  return <article className="toolkit-goal-card"><div className="toolkit-goal-top"><div><span className="toolkit-eyebrow">{goal.period} goal</span><h3>{goal.metric}</h3></div><span className={`status-pill ${onTrack ? 'approved' : 'revision-requested'}`}>{onTrack ? 'On track Â· estimate' : 'Needs attention'}</span></div><div className="toolkit-goal-values"><span>Start <strong>{number(goal.startValue)}</strong></span><span>Current <strong>{number(goal.currentValue)}</strong></span><span>Target <strong>{number(goal.targetValue)}</strong></span></div><div className="toolkit-progress-track"><span style={{ width: `${progress}%` }} /></div><div className="toolkit-goal-foot"><span>{progress.toFixed(0)}% complete Â· due {dateLabel(goal.targetDate)}</span><span>{daysRemaining > 0 ? `${daysRemaining} days left` : 'Target date reached'}</span></div><p className="field-hint">At the observed pace, target estimate: {estimateDays === null ? 'not enough history' : `${estimateDays} days`}. Projections are estimates, not guarantees.</p><div className="toolkit-goal-update"><label htmlFor={`goal-current-${goal.id}`}>Update current value</label><input id={`goal-current-${goal.id}`} type="number" min="0" value={draftValue} onChange={(event) => setDraftValue(event.target.value)} /><button className="small-button" onClick={updateValue}>Save progress</button></div></article>
}

function PaymentEntry({ invoice, onPayment }: { invoice: Invoice; onPayment: (invoiceId: string, amount: number) => void }) {
  const [amount, setAmount] = useState(String(Math.max(0, invoice.amount + invoice.tax - invoice.paid)))
  const balance = Math.max(0, invoice.amount + invoice.tax - invoice.paid)
  return <div className="invoice-payment-entry"><label className="sr-only" htmlFor={`payment-${invoice.id}`}>Payment amount for {invoice.number}</label><input id={`payment-${invoice.id}`} type="number" min="1" max={balance} value={amount} onChange={(event) => setAmount(event.target.value)} /><button className="small-button primary" disabled={balance === 0} onClick={() => onPayment(invoice.id, Number(amount))}>Record payment</button></div>
}

export function CreatorBusinessWorkspace({ page, professional, portfolio, campaigns, applications, negotiationRecords, onInvitationResponse, onInvitationWithdraw, onSubmitOffer, onAcceptOffer, onDeclineNegotiation, content, studio, actionCounts, marketExperimentView, privatePlanView, onChange, onPortfolioChange, onApply, onApplicationStatus, onNavigate, onExport, onToast }: CreatorBusinessWorkspaceProps) {
  const network=useContext(NetworkContext)
  const opportunityCampaigns=useMemo(()=>campaigns.filter(c=>{
    const org=organizationForWorkspace(c.brand)
    return !org || network?.inspect(org).initiateCommercial
  }),[campaigns,network])
  const negotiationCampaigns = useMemo(() => campaigns.map(projectNegotiationCampaign), [campaigns])
  const negotiationByApplication = useMemo(() => {
    const index = new Map<string, CollaborationRecord | null>()
    for (const record of negotiationRecords) if (record.applicationId) index.set(record.applicationId, index.has(record.applicationId) ? null : record)
    return index
  }, [negotiationRecords])
  const access=usePlan()
  const [tab, setTab] = useState<CreatorBusinessTab>(tabByPage[page] ?? 'Passport')
  const [dealMode, setDealMode] = useState<'Table' | 'Kanban'>('Table')
  const [dealQuery, setDealQuery] = useState('')
  const [opportunityQuery, setOpportunityQuery] = useState('')
  const [opportunityCategory, setOpportunityCategory] = useState('All')
  const [opportunityCity, setOpportunityCity] = useState('All')
  const [opportunityFormat, setOpportunityFormat] = useState('All')
  const [savedOnly, setSavedOnly] = useState(false)
  const [selectedOpportunityId, setSelectedOpportunityId] = useState<string | null>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  const [priceFormat, setPriceFormat] = useState<keyof typeof professional.rateCard>('Reel')
  const [priceQuantity, setPriceQuantity] = useState(1)
  const [complexity, setComplexity] = useState(1)
  const [productionCost, setProductionCost] = useState(4500)
  const [workHours, setWorkHours] = useState(12)
  const [revisions, setRevisions] = useState(1)
  const [urgent, setUrgent] = useState(false)
  const [paidUsage, setPaidUsage] = useState(false)
  const [exclusive, setExclusive] = useState(false)
  const [includeRaw, setIncludeRaw] = useState(false)
  const [includeTravel, setIncludeTravel] = useState(false)
  const [templateName, setTemplateName] = useState<keyof typeof responseTemplates>('Requesting a higher budget')
  const [templateText, setTemplateText] = useState(responseTemplates['Requesting a higher budget'])
  const [plannerTarget, setPlannerTarget] = useState(professional.revenueTarget)
  const [plannerDays, setPlannerDays] = useState(professional.monthlyWorkDays)
  const [plannerDeals, setPlannerDeals] = useState(professional.maxMonthlyDeals)
  const today = kolkataToday()
  const publicListings=useMemo(()=>new Map(opportunityCampaigns.flatMap(c=>{
    const row=projectCreatorOpportunity(c,today)
    return row?[[c.id,row] as const]:[]
  })),[opportunityCampaigns,today])
  const rankedOpportunities = useMemo(() => access.feature('FUN-009').allowed ? rankOpenOpportunities(opportunityCampaigns.filter(c=>c.revision===undefined||publicListings.has(c.id)), verifiedCreatorProfile, {
    today,
    preferredFormats: professional.availability.preferredFormats,
  }):[], [access, opportunityCampaigns, publicListings, professional.availability.preferredFormats, today])
  const visibleOpportunityMatches = useMemo(() => filterOpportunityMatches(rankedOpportunities, {
    query: opportunityQuery,
    category: opportunityCategory,
    city: opportunityCity,
    format: opportunityFormat,
    savedOnly,
    savedIds: professional.savedOpportunityIds,
  }), [rankedOpportunities, opportunityQuery, opportunityCategory, opportunityCity, opportunityFormat, savedOnly, professional.savedOpportunityIds])
  const recommendedOpportunities = visibleOpportunityMatches.filter((match) => match.label === 'Strong match' || match.label === 'Relevant opportunity')
    .filter((match) => !applications.some((application) => application.creatorId === verifiedCreatorProfile.id && application.campaignId === match.campaign.id))
    .slice(0, 3)
  const opportunityCategories = [...new Set(rankedOpportunities.map((match) => match.campaign.category).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  const opportunityCities = [...new Set(rankedOpportunities.map((match) => match.campaign.city).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  const opportunityFormats = [...new Set(rankedOpportunities.flatMap((match) => match.campaign.requiredFormats ?? []).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  const selectedCampaign = selectedOpportunityId ? opportunityCampaigns.find((campaign) => campaign.id === selectedOpportunityId && (campaign.revision===undefined||publicListings.has(campaign.id))) ?? null : null
  const selectedMatch = selectedCampaign ? evaluateOpportunity(selectedCampaign, verifiedCreatorProfile, { today, preferredFormats: professional.availability.preferredFormats }) : null
  const selectedApplication = selectedCampaign ? applications.find((application) => application.creatorId === verifiedCreatorProfile.id && application.campaignId === selectedCampaign.id) : undefined

  useEffect(() => { setTab(tabByPage[page] ?? 'Passport') }, [page])
  useEffect(() => {
    if (selectedOpportunityId) {
      const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setSelectedOpportunityId(null) }
      window.addEventListener('keydown', onKeyDown)
      return () => window.removeEventListener('keydown', onKeyDown)
    }
    return undefined
  }, [selectedOpportunityId])
  useEffect(() => { setTemplateText(responseTemplates[templateName]) }, [templateName])

  const deals = professional.deals
  const completedDeals = deals.filter((deal) => deal.status === 'Completed' || deal.status === 'Paid')
  const activeDeals = deals.filter((deal) => !isClosedDeal(deal))
  const ccbCompleted = completedDeals.filter((deal) => deal.source === 'CCB India')
  const ccbDeliveryRecords = ccbCompleted.filter((deal) => typeof deal.deliveryOnTime === 'boolean')
  const onTimeRate = ccbDeliveryRecords.length ? ccbDeliveryRecords.filter((deal) => deal.deliveryOnTime).length / ccbDeliveryRecords.length * 100 : null
  const satisfactionRecords = ccbCompleted.filter((deal) => typeof deal.satisfaction === 'number')
  const satisfaction = satisfactionRecords.length ? satisfactionRecords.reduce((sum, deal) => sum + (deal.satisfaction ?? 0), 0) / satisfactionRecords.length : null
  const responseRecords = ccbCompleted.filter((deal) => typeof deal.responseHours === 'number')
  const responseAverage = responseRecords.length ? responseRecords.reduce((sum, deal) => sum + (deal.responseHours ?? 0), 0) / responseRecords.length : null
  const revisionsAverage = ccbCompleted.length ? ccbCompleted.reduce((sum, deal) => sum + (deal.revisionCount ?? 0), 0) / ccbCompleted.length : null
  const repeatBrands = Object.values(ccbCompleted.reduce<Record<string, number>>((acc, deal) => ({ ...acc, [deal.brand]: (acc[deal.brand] ?? 0) + 1 }), {})).filter((count) => count > 1).length
  const reliability = ccbCompleted.length ? Math.round((onTimeRate ?? 0) * 0.42 + (satisfaction ?? 0) / 5 * 100 * 0.34 + Math.max(0, 100 - (revisionsAverage ?? 0) * 12) * 0.24) : null
  const paidRevenue = professional.invoices.reduce((sum, invoice) => sum + invoice.paid, 0)
  const pendingPayments = professional.invoices.reduce((sum, invoice) => sum + Math.max(0, invoice.amount + invoice.tax - invoice.paid), 0)
  const overduePayments = professional.invoices.filter((invoice) => invoice.status === 'Overdue').reduce((sum, invoice) => sum + Math.max(0, invoice.amount + invoice.tax - invoice.paid), 0)
  const agreedValue = deals.reduce((sum, deal) => sum + (deal.status === 'Cancelled' ? 0 : deal.agreed), 0)
  const avgCompletedDeal = completedDeals.length ? completedDeals.reduce((sum, deal) => sum + deal.agreed, 0) / completedDeals.length : 0
  const trackedApplicationRate = applications.length ? applications.filter((application) => ['Accepted', 'Negotiating', 'Agreement sent', 'In progress', 'Submitted', 'Approved', 'Published', 'Completed'].includes(application.status)).length / applications.length * 100 : null

  const setProfessional = (update: (current: ProfessionalDemoState) => ProfessionalDemoState) => onChange(update)
  const openOpportunity = (campaignId: string, event?: MouseEvent<HTMLButtonElement>) => {
    returnFocus.current = event?.currentTarget ?? document.activeElement as HTMLElement
    setSelectedOpportunityId(campaignId)
  }
  const closeOpportunity = () => {
    setSelectedOpportunityId(null)
    window.requestAnimationFrame(() => returnFocus.current?.focus())
  }
  const toggleSavedOpportunity = (campaignId: string) => {
    if (!opportunityCampaigns.some((campaign) => campaign.id === campaignId)) return
    setProfessional((current) => {
      const saved = Array.isArray(current.savedOpportunityIds) ? current.savedOpportunityIds : []
      const alreadySaved = saved.includes(campaignId)
      const next = alreadySaved ? saved.filter((id) => id !== campaignId) : [...saved, campaignId].slice(-250)
      return { ...current, savedOpportunityIds: next }
    })
  }
  const updateCaseStudy = (id: string, changes: Partial<CreatorCaseStudy>) => {
    const nextStudies = professional.caseStudies.map((study) => study.id === id ? { ...study, ...changes, ...(changes.approved === false ? { public: false } : {}) } : study)
    setProfessional((current) => ({ ...current, caseStudies: current.caseStudies.map((study) => study.id === id ? { ...study, ...changes, ...(changes.approved === false ? { public: false } : {}) } : study) }))
    onPortfolioChange({ ...portfolio, caseStudies: nextStudies.filter((study) => study.approved && study.public).map((study) => ({ id: study.id, title: study.title, brand: study.brand, objective: study.objective, deliverables: study.deliverables, outcomes: study.outcomes, source: professional.deals.find((deal) => deal.id === study.dealId)?.creatorReported ? 'Creator-reported' as const : 'CCB India demo' as const, testimonial: study.brandFeedback || undefined })) })
  }
  const updateDeal = (id: string, update: Partial<CollaborationRecord>) => setProfessional((current) => ({ ...current, deals: current.deals.map((deal) => deal.id === id ? { ...deal, ...update } : deal) }))
  const updateInvoice = (invoiceId: string, amount: number) => {
    setProfessional((current) => {
      const invoices = current.invoices.map((invoice) => {
        if (invoice.id !== invoiceId) return invoice
        const paid = Math.min(invoice.amount + invoice.tax, invoice.paid + Math.max(0, amount))
        return { ...invoice, paid, status: paid >= invoice.amount + invoice.tax ? 'Paid' as const : 'Partial' as const }
      })
      const changed = invoices.find((invoice) => invoice.id === invoiceId)
      const dealPaid = invoices.filter((invoice) => invoice.dealId === changed?.dealId).reduce((sum, invoice) => sum + invoice.paid, 0)
      return { ...current, invoices, deals: current.deals.map((deal) => deal.id === changed?.dealId ? { ...deal, paid: dealPaid, status: dealPaid >= deal.agreed && deal.agreed > 0 ? 'Paid' : deal.status === 'Completed' ? 'Payment pending' : deal.status } : deal) }
    })
    onToast('Payment recorded in the simulated invoice ledger. No funds were collected.')
  }

  const currentGoalValue = (metric: GrowthGoal['metric']) => {
    if (metric === 'Followers') return 1794
    if (metric === 'Reach') return 489
    if (metric === 'Views') return 5374
    if (metric === 'Engagement') return 15.34
    if (metric === 'Publishing consistency') return content.filter((item) => item.status === 'Published' || item.status === 'Scheduled').length
    if (metric === 'Collaboration revenue') return paidRevenue
    return completedDeals.length
  }

  const addGoal = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const metric = String(form.get('metric')) as GrowthGoal['metric']
    const current = currentGoalValue(metric)
    const target = Number(form.get('target'))
    if (!Number.isFinite(target) || target <= current) { onToast('Choose a target above the current value.'); return }
    const date = String(form.get('targetDate') || '2027-01-31')
    const goal: GrowthGoal = { id: `goal-${Date.now()}`, metric, startValue: current, currentValue: current, targetValue: target, startDate: todayISO(), targetDate: date, period: String(form.get('period')) as GrowthGoal['period'] }
    setProfessional((currentState) => ({ ...currentState, goals: [goal, ...currentState.goals] }))
    event.currentTarget.reset()
    onToast('Growth goal added to your private creator plan.')
  }


  const addDeal = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const brand = String(form.get('brand')).trim()
    const amount = Number(form.get('amount') || 0)
    const id = `deal-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    if (!brand || !String(form.get('title') || '').trim() || !Number.isFinite(amount) || amount < 0) return
    const deal: CollaborationRecord = { id, title: String(form.get('title')).trim(), description: String(form.get('description') || '').trim(), brand, contact: String(form.get('contact')).trim(), contactEmail: String(form.get('email')).trim(), category: String(form.get('category')), deliverables: String(form.get('deliverables')).trim(), format: String(form.get('format')), source: 'External', status: 'New enquiry', proposed: amount, negotiated: 0, agreed: 0, paid: 0, expenses: 0, hours: 0, paymentTerms: String(form.get('terms')).trim() || 'To be agreed', startDate: String(form.get('startDate') || ''), endDate: String(form.get('endDate') || ''), draftDue: String(form.get('draftDue') || ''), publishDue: String(form.get('publishDue') || ''), reportingDue: String(form.get('reportingDue') || ''), usageRights: String(form.get('usageRights') || 'To be agreed'), exclusivity: String(form.get('exclusivity') || 'None'), revisionLimit: Math.max(0, Number(form.get('revisions')) || 0), notes: String(form.get('notes')).trim(), creatorReported: true, workflow: emptyWorkflow({ ownerCreatorId: verifiedCreatorProfile.id, sourceKind: 'external', provenance: 'manual-entry', at: new Date().toISOString() }) }
    setProfessional((current) => ({ ...current, deals: [deal, ...current.deals] }))
    event.currentTarget.reset()
    onToast('Creator-reported external collaboration added to the private deal pipeline.')
  }

  const addQuotation = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const client = String(form.get('client')).trim()
    const quote: Quotation = { id: `quote-${Date.now()}`, dealId: deals.find((deal) => deal.brand.toLowerCase() === client.toLowerCase())?.id ?? '', title: String(form.get('title')).trim(), client, date: todayISO(), validUntil: String(form.get('validUntil') || '2027-01-05'), deliverables: String(form.get('deliverables')).trim(), quantity: Math.max(1, Number(form.get('quantity')) || 1), unitPrice: Math.max(0, Number(form.get('unitPrice')) || 0), services: Math.max(0, Number(form.get('services')) || 0), discount: Math.max(0, Number(form.get('discount')) || 0), usageRights: String(form.get('usageRights')).trim(), paymentTerms: String(form.get('paymentTerms')).trim(), taxRate: Math.max(0, Number(form.get('taxRate')) || 0), notes: String(form.get('notes')).trim(), status: 'Draft' }
    setProfessional((current) => ({ ...current, quotations: [quote, ...current.quotations] }))
    event.currentTarget.reset()
    onToast('Quotation draft created. This is a planning document, not a tax invoice.')
  }

  const addInvoice = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const dealId = String(form.get('dealId'))
    const deal = deals.find((item) => item.id === dealId)
    if (!deal || deal.agreed <= 0) { onToast('Select a collaboration with an agreed amount first.'); return }
    const invoice: Invoice = { id: `invoice-${Date.now()}`, dealId, number: `WC-2026-${String(professional.invoices.length + 11).padStart(3, '0')}`, client: deal.brand, date: todayISO(), dueDate: String(form.get('dueDate') || '2026-12-31'), amount: deal.agreed, paid: 0, tax: 0, status: 'Sent', items: deal.deliverables, paymentInstructions: 'Demo invoice only. Payment is tracked manually; no collection occurs.' }
    setProfessional((current) => ({ ...current, invoices: [invoice, ...current.invoices] }))
    event.currentTarget.reset()
    onToast('Invoice added to the simulated payment ledger. It is not tax advice or a payment request.')
  }

  const addExpense = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const dealId = String(form.get('dealId'))
    const amount = Math.max(0, Number(form.get('amount')) || 0)
    if (!amount) return
    const expense = { id: `expense-${Date.now()}`, dealId, title: String(form.get('title')).trim(), category: String(form.get('category')) as ProfessionalDemoState['expenses'][number]['category'], amount, date: todayISO() }
    setProfessional((current) => ({ ...current, expenses: [expense, ...current.expenses], deals: current.deals.map((deal) => deal.id === dealId ? { ...deal, expenses: deal.expenses + amount } : deal) }))
    event.currentTarget.reset()
    onToast('Expense added and collaboration profitability recalculated.')
  }

  const priceBase = (professional.rateCard[priceFormat] ?? professional.rateCard.Reel) * priceQuantity
  const priceModifiers = priceBase * (complexity - 1) * 0.18 + (revisions > 1 ? (revisions - 1) * 1500 : 0) + (urgent ? priceBase * 0.2 : 0) + (paidUsage ? priceBase * 0.3 : 0) + (exclusive ? priceBase * 0.25 : 0) + (includeRaw ? 3500 : 0) + (includeTravel ? 2500 : 0)
  const pricingTarget = Math.round(priceBase + priceModifiers)
  const effectiveProfit = pricingTarget - productionCost
  const effectiveHourly = effectiveProfit / Math.max(workHours, 1)
  const marketplaceMedian = creators.filter((creator) => creator.source === 'fictional-marketplace' && creator.category === 'Finance').map((creator) => creator.rate).sort((a, b) => a - b)[Math.floor(creators.filter((creator) => creator.source === 'fictional-marketplace' && creator.category === 'Finance').length / 2)] ?? 0

  const renderPassport = () => {
    const monthly = ['Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct'].map((month, index) => ({ month, value: completedDeals.filter((deal) => new Date(`${deal.endDate}T12:00:00`).getMonth() === index + 2).length }))
    const maxValue = Math.max(1, ...monthly.map((item) => item.value))
    const brandCounts = Object.entries(completedDeals.reduce<Record<string, number>>((acc, deal) => ({ ...acc, [deal.brand]: (acc[deal.brand] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1])
    return <>
      <section className="toolkit-metric-grid"><MetricCard label="Completed collaborations" value={String(completedDeals.length)} note="Simulated history Â· 8 records" /><MetricCard label="Active pipeline" value={String(activeDeals.length)} note="CCB + creator-reported external" tone="blue" /><MetricCard label="On-time delivery" value={onTimeRate === null ? 'Not enough data' : `${onTimeRate.toFixed(0)}%`} note="CCB demo records only" tone="teal" /><MetricCard label="Reliability indicator" value={reliability === null ? 'Building history' : `${reliability}/100`} note="Explainable Â· demo signals only" tone="orange" /></section>
      <div className="toolkit-grid two"><section className="panel"><SectionHeading title="Collaboration performance" description="Completed record count by month. Seeded demo history, not an Instagram metric." /><div className="toolkit-column-chart" role="img" aria-label="Completed simulated collaborations by month">{monthly.map((item) => <div className="toolkit-column" key={item.month}><strong>{item.value}</strong><span className="toolkit-column-track"><i style={{ height: `${Math.max(6, item.value / maxValue * 100)}%` }} /></span><small>{item.month}</small></div>)}</div><div className="toolkit-legend"><span><i className="legend-dot" />Completed CCB and creator-reported demo records</span></div></section>
        <section className="panel"><SectionHeading title="Reliability breakdown" description="No audience quality score. New creators are not penalized for having no history." /><div className="toolkit-signal-list"><div><span><ShieldCheck size={14} /> On-time delivery</span><strong>{onTimeRate === null ? 'Unavailable' : `${onTimeRate.toFixed(0)}%`}</strong></div><div><span><Clock3 size={14} /> Average response time</span><strong>{responseAverage === null ? 'Unavailable' : `${responseAverage.toFixed(1)} hours`}</strong></div><div><span><HeartHandshake size={14} /> Brand satisfaction</span><strong>{satisfaction === null ? 'No history' : `${satisfaction.toFixed(1)} / 5`}</strong></div><div><span><CheckCircle2 size={14} /> Average revisions</span><strong>{revisionsAverage === null ? 'Unavailable' : revisionsAverage.toFixed(1)}</strong></div><div><span><Users size={14} /> Returning brands</span><strong>{repeatBrands}</strong></div></div><p className="field-hint">Indicator formula: 42% on-time delivery + 34% satisfaction + 24% revision consistency, using simulated CCB-only records. External creator-reported deals are excluded.</p></section></div>
      <section className="panel panel-spaced"><SectionHeading title="Relationship history" description="Demo brand relationship history; external records are marked creator-reported and never count toward CCB reliability." /><div className="table-wrap"><table className="data-table"><thead><tr><th>Brand</th><th>Completed</th><th>Source coverage</th><th>Average agreed amount</th><th>Relationship signal</th></tr></thead><tbody>{brandCounts.map(([brand, count]) => { const records = completedDeals.filter((deal) => deal.brand === brand); const ccbOnly = records.every((deal) => deal.source === 'CCB India'); return <tr key={brand}><td><strong>{brand}</strong></td><td className="numeric-cell">{count}</td><td>{ccbOnly ? 'CCB demo records' : 'Includes creator-reported history'}</td><td className="numeric-cell">{formatINR(records.reduce((sum, deal) => sum + deal.agreed, 0) / records.length)}</td><td><span className="status-pill">{count > 1 ? 'Renewal candidate' : 'Relationship developing'}</span></td></tr>})}</tbody></table></div></section>
    </>
  }

  const renderGrowth = () => <>
    {(access.feature('FUN-006').allowed || access.feature('C08-CR09-CR10').allowed) && <GrowthPlanner key={'planner:' + (privatePlanView ?? 'default')} professional={professional} onChange={onChange} onNavigate={onNavigate} privatePlanView={privatePlanView}
      content={plannerContent(verifiedCreatorProfile.id, { ownerId: verifiedCreatorProfile.id, items: content, studio })} />}
    <FeatureSection id="FUN-006">{()=><>
    <details className="toolkit-disclosure panel panel-spaced"><summary>Earlier goals and personal actions</summary>
      <div className="toolkit-goal-grid">{professional.goals.map((goal) => <GoalProgress key={goal.id} goal={goal} onUpdate={(id, currentValue) => setProfessional((current) => ({ ...current, goals: current.goals.map((item) => item.id === id ? { ...item, currentValue } : item) }))} />)}</div>
      <form className="toolkit-inline-form goal-form" onSubmit={addGoal}><label>Goal type<select name="metric"><option>Followers</option><option>Reach</option><option>Views</option><option>Engagement</option><option>Publishing consistency</option><option>Collaboration revenue</option><option>Completed collaborations</option></select></label><label>Target<input name="target" type="number" min="1" required /></label><label>Target date<input name="targetDate" type="date" min={todayISO()} required /></label><label>Period<select name="period"><option>Weekly</option><option>Monthly</option><option>Quarterly</option><option>Custom</option></select></label><Button type="submit" size="sm">Create goal</Button></form>
      <div className="toolkit-action-list">{professional.weeklyActions.map(action => <label className="toolkit-action-row" key={action.id}><input type="checkbox" checked={action.complete} onChange={event => setProfessional(current => ({ ...current, weeklyActions: current.weeklyActions.map(item => item.id === action.id ? { ...item, complete: event.target.checked } : item) }))} /><span><strong>{action.title}</strong><small>{action.detail}</small></span><time>{dateLabel(action.dueDate)}</time></label>)}</div>
      <form className="toolkit-inline-form" onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); const title = String(form.get('action')).trim(); if (!title) return; setProfessional(current => ({ ...current, weeklyActions: [...current.weeklyActions, { id: `action-${Date.now()}`, title, detail: 'Personal creator task.', category: 'Personal', complete: false, dueDate: String(form.get('dueDate') || todayISO()), source: 'Personal' }] })); event.currentTarget.reset() }}><input name="action" required aria-label="Add a weekly action" placeholder="Add a personal weekly action" /><input name="dueDate" type="date" aria-label="Action due date" /><Button size="sm" type="submit">Add action</Button></form>
    </details>
    </>}</FeatureSection>
    <FeatureSection id="FUN-007">{()=><>
    <ContentExperimentLab key={'lab:' + (marketExperimentView ?? 'default')} professional={professional} onChange={onChange} marketView={marketExperimentView} />
    {professional.experiments.length > 0 && <details className="toolkit-disclosure panel panel-spaced"><summary>Earlier experiment notes</summary>
      <div className="ix-insights">{professional.experiments.map((item, index) => item && typeof item.name === 'string' ? <article className="ix-insight context" key={index}>
        <h3>{item.name}</h3>
        {typeof item.hypothesis === 'string' && <p>{item.hypothesis}</p>}
        {Array.isArray(item.associatedTitles) && <p>{item.associatedTitles.filter(title => typeof title === 'string').join(' Â· ')}</p>}
        {typeof item.conclusion === 'string' && item.conclusion && <p>{item.conclusion}</p>}
      </article> : null)}</div>
    </details>}
    </>}</FeatureSection>
  </>

  const renderOpportunities = () => <>
    <section className="toolkit-metric-grid"><MetricCard label="Open opportunities" value={String(rankedOpportunities.length)} note="Published and not past deadline" /><MetricCard label="Your applications" value={String(applications.filter((application) => application.creatorId === verifiedCreatorProfile.id).length)} note="Shared demo application history" tone="blue" /><MetricCard label="Saved opportunities" value={String(Array.isArray(professional.savedOpportunityIds) ? professional.savedOpportunityIds.length : 0)} note="Stored with creator demo state" tone="teal" /><MetricCard label="Availability" value={professional.availability.status} note="Your current creator preference" tone="orange" /></section>
    <div className="opportunity-discovery-banner"><span className="data-badge">Demonstration listings</span><span>These opportunities come from the local CCB sample workspace. They are not live brand postings.</span><button type="button" className="small-button" onClick={() => onNavigate('My Applications')}>My applications <ArrowRight size={13} /></button></div>
    <section className="module-toolbar opportunity-discovery-filters" aria-label="Search and filter opportunities">
      <label className="search-box"><Search size={15} aria-hidden="true" /><span className="sr-only">Search opportunities</span><input aria-label="Search opportunities" maxLength={200} value={opportunityQuery} onChange={(event) => setOpportunityQuery(event.target.value)} placeholder="Search title, brand, brief or format" /></label>
      <label><span className="sr-only">Filter by category</span><select aria-label="Filter by category" className="filter-select" value={opportunityCategory} onChange={(event) => setOpportunityCategory(event.target.value)}><option value="All">All categories</option>{opportunityCategories.map((category) => <option key={category} value={category}>{category}</option>)}</select></label>
      <label><span className="sr-only">Filter by location</span><select aria-label="Filter by location" className="filter-select" value={opportunityCity} onChange={(event) => setOpportunityCity(event.target.value)}><option value="All">All locations</option>{opportunityCities.map((city) => <option key={city} value={city}>{city}</option>)}</select></label>
      <label><span className="sr-only">Filter by required format</span><select aria-label="Filter by required format" className="filter-select" value={opportunityFormat} onChange={(event) => setOpportunityFormat(event.target.value)}><option value="All">Any format</option>{opportunityFormats.map((format) => <option key={format} value={format}>{format}</option>)}</select></label>
      <button type="button" className={`small-button ${savedOnly ? 'selected' : ''}`} aria-pressed={savedOnly} onClick={() => setSavedOnly((value) => !value)}>Saved only</button>
      {(opportunityQuery || opportunityCategory !== 'All' || opportunityCity !== 'All' || opportunityFormat !== 'All' || savedOnly) && <button type="button" className="small-button" onClick={() => { setOpportunityQuery(''); setOpportunityCategory('All'); setOpportunityCity('All'); setOpportunityFormat('All'); setSavedOnly(false) }}>Clear filters</button>}
    </section>
    <p className="opportunity-discovery-filter-note">Compensation depends on the terms each Brand shares for its listing.</p>
    <Section id="opportunity-recommendations" title="Recommended for you" subtitle="Based on available profile and campaign details. A recommendation is not a selection or earnings prediction.">
      {recommendedOpportunities.length ? <div className="opportunity-discovery-list">{recommendedOpportunities.map((match) => {
        const application = applications.find((item) => item.creatorId === verifiedCreatorProfile.id && item.campaignId === match.campaign.id)
        return <OpportunityCard key={match.campaign.id} match={match} compensation={publicListings.get(match.campaign.id)?.compensation} saved={professional.savedOpportunityIds.includes(match.campaign.id)} application={application} onOpen={(event) => openOpportunity(match.campaign.id, event)} onToggleSave={() => toggleSavedOpportunity(match.campaign.id)} />
      })}</div> : <EmptyState compact title={rankedOpportunities.length ? 'No stronger recommendations yet' : 'No open recommendations yet'} body={rankedOpportunities.length ? 'Current listings do not contain enough compatible information for a stronger recommendation. You can still review every open opportunity below.' : 'There are no currently published opportunities with a verifiable future application deadline.'} />}
      <Explainer title="How recommendations are formed"><p>Each open listing is checked first, then compared with your declared category, preferred content formats, city, and language when those fields apply. Missing information lowers confidence, while known mismatches remain visible. Recommendation labels are directional and are not selection probabilities.</p><p>Current audience snapshots have no compatible freshness date, and the campaign contract contains only total budget. Both signals are suppressed rather than inferred.</p></Explainer>
    </Section>
    <Section id="all-opportunities" title={savedOnly ? 'Saved open opportunities' : 'All open opportunities'} subtitle="Open local listings with their deadline, format and compensation limitations shown clearly." actions={<span className="status-pill">{visibleOpportunityMatches.length} listings</span>}>
      {visibleOpportunityMatches.length ? <div className="opportunity-discovery-list">{visibleOpportunityMatches.map((match) => {
        const application = applications.find((item) => item.creatorId === verifiedCreatorProfile.id && item.campaignId === match.campaign.id)
        return <OpportunityCard key={match.campaign.id} match={match} compensation={publicListings.get(match.campaign.id)?.compensation} saved={professional.savedOpportunityIds.includes(match.campaign.id)} application={application} onOpen={(event) => openOpportunity(match.campaign.id, event)} onToggleSave={() => toggleSavedOpportunity(match.campaign.id)} />
      })}</div> : <EmptyState compact title={rankedOpportunities.length ? 'No listings match these filters' : 'No open opportunities available'} body={rankedOpportunities.length ? 'Try a broader search or clear one of the filters.' : 'The local workspace has no published, unexpired listings to show.'} />}
      <Footnote>Unpublished, closed and expired campaigns are excluded. Listings with no verifiable deadline cannot accept an application. Saved IDs and applications persist in this browser demo only.</Footnote>
    </Section>
    <section className="panel panel-spaced"><SectionHeading title="Renewal opportunities" description="Your own demo history shows repeat brands; express interest locally without sending a message." />{brandCountsForCreator(completedDeals).map(({ brand, count }) => <div className="toolkit-renewal-row" key={brand}><span><strong>{brand}</strong><small>{count} completed demo collaborations</small></span><button className="small-button" onClick={() => { const item = { id: `action-${Date.now()}`, title: `Consider renewal with ${brand}`, detail: 'Creator interest recorded locally; no message was sent.', category: 'Business', complete: false, dueDate: todayISO(), source: 'Personal' as const }; setProfessional((current) => ({ ...current, weeklyActions: [item, ...current.weeklyActions] })); onToast('Renewal reminder added to your private action plan.') }}>Add follow-up</button></div>)}</section>
    {selectedOpportunityId && <OpportunityDetailDrawer campaign={selectedCampaign} compensation={publicListings.get(selectedOpportunityId)?.compensation} match={selectedMatch} application={selectedApplication} creator={verifiedCreatorProfile} availability={professional.availability.status} onClose={closeOpportunity} onApply={onApply} onNavigate={onNavigate} />}
  </>

  const renderDeals = () => {
    const visibleDeals = deals.filter((deal) => `${deal.brand} ${deal.title} ${deal.category} ${deal.status} ${deal.source}`.toLowerCase().includes(dealQuery.toLowerCase()))
    const legacyVisibleDeals = visibleDeals.filter((deal) => !deal.workflow)
    return <>
      <NegotiationWorkspace role="creator" brandId="" creatorId={verifiedCreatorProfile.id} applications={applications} campaigns={negotiationCampaigns} records={negotiationRecords} onInvitationResponse={onInvitationResponse} onInvitationWithdraw={onInvitationWithdraw} onSubmitOffer={onSubmitOffer} onAcceptOffer={onAcceptOffer} onDeclineNegotiation={onDeclineNegotiation} onToast={onToast} />
      <CollaborationWorkspace professional={professional} applications={applications} ownerCreatorId={verifiedCreatorProfile.id} onApplicationStatus={onApplicationStatus} onChange={setProfessional} onToast={onToast} />
      <section className="toolkit-metric-grid"><MetricCard label="Active pipeline value" value={formatINR(activeDeals.reduce((sum, deal) => sum + dealAmount(deal), 0))} note="Demo and creator-reported records; not a verified balance" /><MetricCard label="Confirmed value" value={formatINR(deals.filter((deal) => deal.agreed > 0 && !isClosedDeal(deal)).reduce((sum, deal) => sum + deal.agreed, 0))} note="Recorded terms; not a verified payment" tone="teal" /><MetricCard label="Pending payment" value={formatINR(pendingPayments)} note="Demo invoice balances; not received" tone="orange" /><MetricCard label="Upcoming deliverables" value={String(activeDeals.filter((deal) => deal.publishDue && deal.publishDue >= todayISO()).length)} note="Across active demo and creator-reported records" tone="blue" /></section>
      <section className="panel"><div className="panel-head"><div><h2 className="panel-title">Existing business pipeline</h2><p className="panel-description">Earlier sample records remain available here; current C13 records are managed above. External records are not verified CCB collaborations.</p></div><div className="toolkit-panel-actions"><button className={`small-button ${dealMode === 'Table' ? 'selected' : ''}`} onClick={() => setDealMode('Table')}>Table</button><button className={`small-button ${dealMode === 'Kanban' ? 'selected' : ''}`} onClick={() => setDealMode('Kanban')}>Kanban</button></div></div><div className="module-toolbar"><input className="toolkit-search" value={dealQuery} onChange={(event) => setDealQuery(event.target.value)} aria-label="Search collaborations" placeholder="Search brand, title or status" /><details className="toolkit-add-menu"><summary><Plus size={14} /> External collaboration</summary><form className="toolkit-form-grid" onSubmit={addDeal}><label>Brand name<input name="brand" required /></label><label>Contact person<input name="contact" /></label><label>Contact email<input name="email" type="email" /></label><label>Collaboration title<input name="title" required /></label><label>Short description<input name="description" maxLength={2000} /></label><label>Category<input name="category" defaultValue="Finance" /></label><label>Content format<select name="format"><option>Reel</option><option>Story</option><option>Carousel</option><option>Photo</option><option>UGC</option></select></label><label>Deliverables (summary)<input name="deliverables" placeholder="Detailed items are added above" /></label><label>Proposed amount (optional, â‚¹)<input name="amount" type="number" min="0" /></label><label>Payment terms<input name="terms" placeholder="e.g. 50% advance" /></label><label>Campaign start<input name="startDate" type="date" /></label><label>Campaign end<input name="endDate" type="date" /></label><label>Draft deadline<input name="draftDue" type="date" /></label><label>Publishing deadline<input name="publishDue" type="date" /></label><label>Reporting deadline<input name="reportingDue" type="date" /></label><label>Usage rights<input name="usageRights" placeholder="Organic / paid / duration" /></label><label>Exclusivity<input name="exclusivity" placeholder="Category and period, or none" /></label><label>Revision limit<input name="revisions" type="number" min="0" max="20" defaultValue="2" /></label><label className="span-two">Private notes<input name="notes" placeholder="Referral source, contract notes, additional termsâ€¦" /></label><Button type="submit" size="sm"><Plus data-icon="inline-start" />Save private collaboration</Button></form></details></div>
        {dealMode === 'Table' ? legacyVisibleDeals.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Collaboration</th><th>Source</th><th>Value</th><th>Deadline</th><th>Status</th></tr></thead><tbody>{legacyVisibleDeals.map((deal) => <tr key={deal.id}><td><strong>{deal.title}</strong><span className="table-subline">{deal.brand} Â· {deal.deliverables}</span></td><td><span className={`status-pill ${deal.source === 'External' ? 'revision-requested' : ''}`}>{deal.source === 'External' ? 'Creator-reported' : 'CCB demo'}</span></td><td className="numeric-cell">{formatINR(dealAmount(deal))}<span className="table-subline">Paid {formatINR(deal.paid)}</span></td><td>{deal.publishDue ? dateLabel(deal.publishDue) : 'Not set'}</td><td><select className="status-select" aria-label={`Update status for ${deal.title}`} value={deal.status} onChange={(event) => updateDeal(deal.id, { status: event.target.value as DealStatus })}>{dealStatuses.map((status) => <option key={status}>{status}</option>)}</select></td></tr>)}</tbody></table></div> : <div className="empty-state"><div><strong>No older sample records match this search</strong>Current collaborations appear in the section above.</div></div> : <div className="toolkit-kanban">{['New enquiry', 'Negotiating', 'Confirmed', 'In production', 'Payment pending', 'Completed'].map((status) => { const rows = legacyVisibleDeals.filter((deal) => deal.status === status); return <section className="toolkit-kanban-column" key={status}><div><strong>{status}</strong><span>{rows.length}</span></div>{rows.length ? rows.map((deal) => <article key={deal.id}><strong>{deal.title}</strong><small>{deal.brand} Â· {deal.source === 'External' ? 'creator-reported' : 'CCB demo'}</small><select aria-label={`Update stage for ${deal.title}`} value={deal.status} onChange={(event) => updateDeal(deal.id, { status: event.target.value as DealStatus })}>{dealStatuses.map((option) => <option key={option}>{option}</option>)}</select></article>) : <p>No records</p>}</section> })}</div>}
      </section>
      <section className="panel panel-spaced"><SectionHeading title="CCB application pipeline" description="Shared application stages are read-only here. Commercial terms stay in the versioned collaboration workflow." /><div className="table-wrap"><table className="data-table"><thead><tr><th>Brand / opportunity</th><th>Proposed fee</th><th>Status</th><th>Commercial terms</th></tr></thead><tbody>{applications.filter((application) => application.creatorId === 'creator-owner').map((application) => {
        const deal = negotiationByApplication.get(application.id)
        const negotiation = deal?.workflow?.negotiation
        const currentOffer = negotiation?.offers.at(-1)
        const agreedTerms = negotiation?.agreement?.terms.amount
        const termsLabel = agreedTerms ? `Agreed demo terms · ${formatCampaignMoney(agreedTerms)}` : currentOffer ? `Proposal · ${formatCampaignMoney(currentOffer.terms.amount)}` : 'Not agreed'
        return <tr key={application.id}><td><strong>{application.brand}</strong><span className="table-subline">{application.campaign}</span></td><td className="numeric-cell">{formatINR(application.rate)}</td><td><div className="application-status-actions"><span className={`status-pill ${application.status.toLowerCase().replaceAll(' ', '-')}`}>{application.status}</span>{allowedApplicationTransitions('creator', application.status).filter(status => releaseScope.instagramPublishing || status !== 'Published').map((nextStatus) => { const label: Partial<Record<ApplicationStatus, string>> = { Accepted: 'Accept invitation', Negotiating: 'Start negotiation', 'In progress': 'Confirm agreement', Submitted: application.status === 'Revision requested' ? 'Resubmit deliverable' : 'Submit deliverable', Published: 'Simulate publication' }; return <button type="button" key={nextStatus} className="small-button" onClick={() => onApplicationStatus(application.id, nextStatus)}>{label[nextStatus] ?? nextStatus}</button> })}</div></td><td><button type="button" className="small-button" onClick={() => onNavigate('Collaborations')}>{termsLabel}</button></td></tr>
      })}</tbody></table></div></section>
        
      
    </>
  }

  const renderPricing = () => <>
    <FeatureSection id="FUN-011">{()=><>
    <section className="panel"><SectionHeading title="Pricing intelligence" description="Editable creator assumptions plus a fictional Finance cohort median. No rate is presented as an industry standard." /><div className="toolkit-pricing-layout"><div className="toolkit-form-grid"><label>Format<select value={priceFormat} onChange={(event) => setPriceFormat(event.target.value as typeof priceFormat)}>{formatNames.map((item) => <option key={item}>{item}</option>)}</select></label><label>Deliverable count<input type="number" min="1" max="20" value={priceQuantity} onChange={(event) => setPriceQuantity(Number(event.target.value))} /></label><label>Production complexity<select value={complexity} onChange={(event) => setComplexity(Number(event.target.value))}><option value="1">Standard</option><option value="1.3">Elevated</option><option value="1.6">Complex</option></select></label><label>Production expenses (â‚¹)<input type="number" min="0" value={productionCost} onChange={(event) => setProductionCost(Number(event.target.value))} /></label><label>Estimated hours<input type="number" min="1" value={workHours} onChange={(event) => setWorkHours(Number(event.target.value))} /></label><label>Included revisions<input type="number" min="0" max="10" value={revisions} onChange={(event) => setRevisions(Number(event.target.value))} /></label><label className="toolkit-check"><input type="checkbox" checked={urgent} onChange={(event) => setUrgent(event.target.checked)} /> Urgent delivery (+20% model)</label><label className="toolkit-check"><input type="checkbox" checked={paidUsage} onChange={(event) => setPaidUsage(event.target.checked)} /> Paid usage rights (+30% model)</label><label className="toolkit-check"><input type="checkbox" checked={exclusive} onChange={(event) => setExclusive(event.target.checked)} /> Category exclusivity (+25% model)</label><label className="toolkit-check"><input type="checkbox" checked={includeRaw} onChange={(event) => setIncludeRaw(event.target.checked)} /> Raw footage (+â‚¹3,500 model)</label><label className="toolkit-check"><input type="checkbox" checked={includeTravel} onChange={(event) => setIncludeTravel(event.target.checked)} /> Travel (+â‚¹2,500 model)</label></div><div className="toolkit-price-summary"><span className="toolkit-eyebrow">Transparent estimate Â· simulated</span><strong>{formatINR(pricingTarget)}</strong><div><span>Base production fee</span><b>{formatINR(priceBase)}</b></div><div><span>Rights, scope and urgency</span><b>{formatINR(priceModifiers)}</b></div><div><span>Estimated production cost</span><b>{formatINR(productionCost)}</b></div><div><span>Estimated profit</span><b>{formatINR(effectiveProfit)}</b></div><div><span>Effective hourly earnings</span><b>{formatINR(effectiveHourly)}/hr</b></div><div className="toolkit-price-bands"><span>Minimum {formatINR(professional.rateCard.minimum)}</span><span>Target {formatINR(professional.rateCard.target)}</span><span>Premium {formatINR(professional.rateCard.premium)}</span></div><small>Fictional category median: {formatINR(marketplaceMedian)} Â· creator-configured only</small></div></div><div className="toolkit-rate-card-editor"><strong>My editable rate card</strong>{formatNames.map((format) => <label key={format}>{format}<input type="number" min="0" value={professional.rateCard[format]} onChange={(event) => setProfessional((current) => ({ ...current, rateCard: { ...current.rateCard, [format]: Number(event.target.value) } }))} /></label>)}<label>Long-term discount %<input type="number" min="0" max="40" value={professional.rateCard.longTermDiscount} onChange={(event) => setProfessional((current) => ({ ...current, rateCard: { ...current.rateCard, longTermDiscount: Number(event.target.value) } }))} /></label></div></section>
    </>}</FeatureSection>
    <FeatureSection id="FUN-012">{()=><>
    <section className="panel panel-spaced"><SectionHeading title="Quotation builder" description="Create, duplicate, print and update demo quotations. Optional tax is a user-entered estimate, not tax advice." /><details className="toolkit-disclosure"><summary><Plus size={14} /> Create quotation</summary><form className="toolkit-form-grid" onSubmit={addQuotation}><label>Quotation title<input name="title" required /></label><label>Client / brand<input name="client" required /></label><label>Deliverables<input name="deliverables" required /></label><label>Quantity<input name="quantity" type="number" min="1" defaultValue="1" /></label><label>Unit price (â‚¹)<input name="unitPrice" type="number" min="0" required /></label><label>Additional services (â‚¹)<input name="services" type="number" min="0" defaultValue="0" /></label><label>Discount (â‚¹)<input name="discount" type="number" min="0" defaultValue="0" /></label><label>Tax rate % (optional)<input name="taxRate" type="number" min="0" max="40" defaultValue="0" /></label><label>Valid until<input name="validUntil" type="date" /></label><label>Usage rights<input name="usageRights" defaultValue="Organic social Â· 90 days" /></label><label>Payment terms<input name="paymentTerms" defaultValue="50% advance Â· balance on approval" /></label><label>Notes<input name="notes" /></label><Button type="submit" size="sm"><Plus data-icon="inline-start" />Save quotation draft</Button></form></details><div className="table-wrap"><table className="data-table"><thead><tr><th>Quotation</th><th>Client</th><th>Total</th><th>Valid until</th><th>Status</th><th>Actions</th></tr></thead><tbody>{professional.quotations.map((quote) => <tr key={quote.id}><td><strong>{quote.title}</strong><span className="table-subline">{quote.deliverables} Ã— {quote.quantity}</span></td><td>{quote.client}</td><td className="numeric-cell">{formatINR(getDealTotal(quote))}</td><td>{dateLabel(quote.validUntil)}</td><td><select className="status-select" value={quote.status} aria-label={`Quotation status for ${quote.title}`} onChange={(event) => { const status = event.target.value as Quotation['status']; setProfessional((current) => ({ ...current, quotations: current.quotations.map((item) => item.id === quote.id ? { ...item, status } : item), deals: status === 'Accepted' ? current.deals.map((deal) => deal.id === quote.dealId ? { ...deal, status: 'Confirmed', negotiated: getDealTotal(quote), agreed: getDealTotal(quote) } : deal) : current.deals })) }}>{['Draft', 'Sent', 'Accepted', 'Rejected'].map((status) => <option key={status}>{status}</option>)}</select></td><td><div className="table-actions"><button className="small-button" onClick={() => { const duplicate = { ...quote, id: `quote-${Date.now()}`, title: `${quote.title} (copy)`, status: 'Draft' as const, date: todayISO() }; setProfessional((current) => ({ ...current, quotations: [duplicate, ...current.quotations] })); onToast('Quotation duplicated as a new draft.') }}>Duplicate</button><button className="small-button" onClick={() => {if(access.fresh('FUN-046').allowed)window.print();else onToast('Export unavailable.')}}>Preview / print</button></div></td></tr>)}</tbody></table></div></section>
    </>}</FeatureSection>
    <FeatureSection id="FUN-020">{()=><>
    <section className="panel panel-spaced"><SectionHeading title="Negotiation response templates" description="Prewritten, editable language. No LLM-generated replies or messages are sent." /><div className="toolkit-negotiation"><label>Template<select value={templateName} onChange={(event) => setTemplateName(event.target.value as keyof typeof responseTemplates)}>{Object.keys(responseTemplates).map((name) => <option key={name}>{name}</option>)}</select></label><textarea value={templateText} onChange={(event) => setTemplateText(event.target.value)} rows={4} aria-label="Edit negotiation response template" /><button className="small-button" onClick={() => { if(!access.fresh('FUN-046').allowed){onToast('Export unavailable.');return} navigator.clipboard?.writeText(templateText); onToast('Editable negotiation template copied.') }}><Copy size={13} /> Copy response</button></div></section>
    </>}</FeatureSection>
  </>

  const renderMoney = () => {
    const monthly = ['Sep', 'Oct', 'Nov', 'Dec'].map((month, index) => ({ month, total: professional.invoices.filter((invoice) => new Date(`${invoice.date}T12:00:00`).getMonth() === index + 8).reduce((sum, invoice) => sum + invoice.paid, 0) }))
    const maxMonth = Math.max(1, ...monthly.map((item) => item.total))
    const totalExpenses = professional.expenses.reduce((sum, item) => sum + item.amount, 0)
    const estimatedProfit = paidRevenue - totalExpenses
    const expectedDealValue = avgCompletedDeal || professional.rateCard.target
    const expectedExpense = professional.deals.length ? professional.deals.reduce((sum, item) => sum + item.expenses, 0) / professional.deals.length : 0
    const requiredDeals = expectedDealValue > 0 ? Math.ceil(Math.max(0, plannerTarget - paidRevenue) / expectedDealValue) : 0
    const invoiceable = deals.filter((deal) => deal.agreed > 0 && !professional.invoices.some((invoice) => invoice.dealId === deal.id && invoice.status !== 'Paid'))
    return <>
      <section className="toolkit-metric-grid"><MetricCard label="Agreed value" value={formatINR(agreedValue)} note="Agreements Â· not cash received" /><MetricCard label="Actually received" value={formatINR(paidRevenue)} note="Recorded invoice payments" tone="teal" /><MetricCard label="Pending invoices" value={formatINR(pendingPayments)} note="Outstanding balance" tone="blue" /><MetricCard label="Overdue balance" value={formatINR(overduePayments)} note="Simulated ledger Â· follow up" tone="orange" /></section>
      <div className="toolkit-grid two"><section className="panel"><SectionHeading title="Cash received by month" description="Derived from payment records; quoted and pending amounts are excluded." /><div className="toolkit-column-chart" role="img" aria-label="Actual simulated invoice receipts by month">{monthly.map((item) => <div className="toolkit-column" key={item.month}><strong>{formatINR(item.total)}</strong><span className="toolkit-column-track"><i className="teal" style={{ height: `${item.total / maxMonth * 100}%` }} /></span><small>{item.month}</small></div>)}</div><FeatureSection id="FUN-014">{()=><div className="toolkit-profit-summary"><span>Estimated gross profit after recorded expenses</span><strong>{formatINR(estimatedProfit)}</strong><small>Simulated records only Â· not tax accounting</small></div>}</FeatureSection></section>
        <FeatureSection id="FUN-014">{()=><section className="panel"><SectionHeading title="Monthly monetization planner" description="Adjust your target and available workload. Scenarios are estimates, not guaranteed income." /><div className="toolkit-planner-controls"><label>Monthly income target<input type="number" min="0" value={plannerTarget} onChange={(event) => { const value = Number(event.target.value); setPlannerTarget(value); setProfessional((current) => ({ ...current, revenueTarget: value })) }} /></label><label>Available work days<input type="number" min="1" max="31" value={plannerDays} onChange={(event) => { const value = Number(event.target.value); setPlannerDays(value); setProfessional((current) => ({ ...current, monthlyWorkDays: value })) }} /></label><label>Max collaborations<input type="number" min="1" max="20" value={plannerDeals} onChange={(event) => { const value = Number(event.target.value); setPlannerDeals(value); setProfessional((current) => ({ ...current, maxMonthlyDeals: value })) }} /></label></div><div className="toolkit-planner-scenarios">{[{ label: 'Conservative', rate: expectedDealValue * 0.8, expense: expectedExpense * 1.2 }, { label: 'Expected', rate: expectedDealValue, expense: expectedExpense }, { label: 'Optimistic', rate: expectedDealValue * 1.2, expense: expectedExpense * 0.9 }].map((scenario) => { const count = Math.min(plannerDeals, Math.ceil(Math.max(0, plannerTarget - paidRevenue) / Math.max(scenario.rate, 1))); const profit = count * (scenario.rate - scenario.expense); return <div key={scenario.label}><span>{scenario.label}</span><strong>{count} deals</strong><small>{formatINR(profit)} estimated profit Â· {Math.ceil(plannerDays * count / Math.max(plannerDeals, 1))} workdays</small></div> })}</div><p className="field-hint">Current gap {formatINR(Math.max(0, plannerTarget - paidRevenue))} Â· at expected average {formatINR(expectedDealValue)}, about {requiredDeals} collaborations are needed before expense estimates.</p></section>}</FeatureSection></div>
      <section className="panel panel-spaced"><SectionHeading title="Invoice management" description="Manual payment tracking only. This demo does not collect money and does not guarantee tax compliance." action={<span className="data-badge">Simulated ledger</span>} /><details className="toolkit-disclosure"><summary><Plus size={14} /> Generate invoice</summary><form className="toolkit-inline-form" onSubmit={addInvoice}><label>Agreed collaboration<select name="dealId" required><option value="">Choose a deal</option>{invoiceable.map((deal) => <option key={deal.id} value={deal.id}>{deal.title} Â· {formatINR(deal.agreed)}</option>)}</select></label><label>Due date<input name="dueDate" type="date" required /></label><Button type="submit" size="sm"><ReceiptText data-icon="inline-start" />Create invoice</Button></form></details><div className="table-wrap"><table className="data-table"><thead><tr><th>Invoice</th><th>Client</th><th>Issued / due</th><th>Invoiced</th><th>Received</th><th>Balance / payment</th><th>Status</th></tr></thead><tbody>{professional.invoices.map((invoice) => <tr key={invoice.id}><td><strong>{invoice.number}</strong><span className="table-subline">{invoice.items}</span></td><td>{invoice.client}</td><td>{dateLabel(invoice.date)}<span className="table-subline">Due {dateLabel(invoice.dueDate)}</span></td><td className="numeric-cell">{formatINR(invoice.amount + invoice.tax)}</td><td className="numeric-cell">{formatINR(invoice.paid)}</td><td><span className="numeric-cell">{formatINR(Math.max(0, invoice.amount + invoice.tax - invoice.paid))}</span><PaymentEntry invoice={invoice} onPayment={updateInvoice} /></td><td><span className={`status-pill ${invoice.status === 'Paid' ? 'approved' : invoice.status === 'Overdue' ? 'revision-requested' : ''}`}>{invoice.status}</span></td></tr>)}</tbody></table></div><p className="field-hint">Invoice templates are planning documents only. Confirm billing details and applicable tax treatment with a qualified professional.</p></section>
    <FeatureSection id="FUN-014">{()=><>
      <section className="panel panel-spaced"><SectionHeading title="Expenses and profitability" description="Direct expenses stay creator-private in this prototype and are linked to a collaboration where available." /><details className="toolkit-disclosure"><summary><Plus size={14} /> Add production expense</summary><form className="toolkit-form-grid" onSubmit={addExpense}><label>Expense name<input name="title" required /></label><label>Category<select name="category">{['Equipment', 'Editing', 'Photography', 'Videography', 'Travel', 'Props', 'Software', 'Freelancers', 'Studio', 'Other'].map((item) => <option key={item}>{item}</option>)}</select></label><label>Amount (â‚¹)<input name="amount" type="number" min="1" required /></label><label>Associated collaboration<select name="dealId"><option value="">General / not linked</option>{deals.map((deal) => <option key={deal.id} value={deal.id}>{deal.title} Â· {deal.brand}</option>)}</select></label><Button type="submit" size="sm"><Plus data-icon="inline-start" />Save expense</Button></form></details><div className="toolkit-expense-list">{professional.expenses.map((expense) => <div key={expense.id}><span><strong>{expense.title}</strong><small>{expense.category} Â· {deals.find((deal) => deal.id === expense.dealId)?.brand ?? 'General'} Â· {dateLabel(expense.date)}</small></span><strong>{formatINR(expense.amount)}</strong></div>)}</div><div className="insight-callout"><CircleHelp size={15} /><span>Profit estimates equal recorded cash received minus recorded production expenses; they are not tax or accounting records. Quoted and pending amounts are excluded.</span></div></section>
    </>}</FeatureSection>
    </>
  }

  const renderReports = () => <>
    <FeatureSection id="FUN-017">{()=><>
    <CampaignReports records={professional.deals} ownerId={verifiedCreatorProfile.id} studio={studio} timezone={professional.availability.timezone} campaigns={campaigns} />
    </>}</FeatureSection>
    <FeatureSection id="FUN-051">{()=><>
    <section className="toolkit-metric-grid"><MetricCard label="Portfolio visits" value={number(professional.portfolioViewsByWeek.reduce((sum, value) => sum + value, 0))} note="Simulated aggregate Â· 8 weeks" /><MetricCard label="Unique visitors" value="Not measured" note="No visitor identity tracking" tone="blue" /><MetricCard label="Enquiry submissions" value="Simulated" note="Creator inbox stores local demo messages" tone="teal" /><MetricCard label="Visit-to-enquiry rate" value="Not measured" note="No conversion tracking script" tone="orange" /></section>
    <div className="toolkit-grid two"><section className="panel"><SectionHeading title="Private portfolio activity" description="Weekly visits are simulated aggregates; no third-party tracker or individual profile is used." /><div className="toolkit-column-chart" role="img" aria-label="Simulated weekly creator portfolio visits">{professional.portfolioViewsByWeek.map((value, index) => <div className="toolkit-column" key={`${index}-${value}`}><strong>{value}</strong><span className="toolkit-column-track"><i style={{ height: `${value / Math.max(...professional.portfolioViewsByWeek) * 100}%` }} /></span><small>W{index + 1}</small></div>)}</div><div className="toolkit-funnel"><div><span>Portfolio views</span><strong>{number(professional.portfolioViewsByWeek.reduce((sum, value) => sum + value, 0))}</strong></div><ArrowRight size={15} /><div><span>Enquiry clicks</span><strong>Unavailable</strong></div><ArrowRight size={15} /><div><span>Submitted enquiries</span><strong>Tracked locally</strong></div></div></section>
    </div>
    </>}</FeatureSection>
    <FeatureSection id="FUN-016">{()=><>
    <section className="panel panel-spaced"><SectionHeading title="Creator case studies" description="Creator-reported external history remains clearly labeled. Public inclusion requires explicit creator approval." /><div className="toolkit-case-list">{professional.caseStudies.map((study) => <article key={study.id} className="toolkit-case-card"><div><span className="toolkit-eyebrow">{study.brand} Â· {study.approved ? 'Approved demo record' : 'Draft'}</span><h3>{study.title}</h3><p>{study.objective}</p><div className="toolkit-case-results"><span>{study.deliverables}</span><strong>{study.outcomes}</strong></div><p className="field-hint">{study.creatorNotes}</p>{study.brandFeedback && <p className="field-hint">Brand feedback: {study.brandFeedback}</p>}</div><div className="toolkit-case-controls"><label><input type="checkbox" checked={study.approved} onChange={(event) => updateCaseStudy(study.id, { approved: event.target.checked, public: event.target.checked ? study.public : false })} /> Approve record</label><label><input type="checkbox" checked={study.public} disabled={!study.approved} onChange={(event) => updateCaseStudy(study.id, { public: event.target.checked })} /> Include in media kit</label></div></article>)}</div><div className="insight-callout"><ShieldCheck size={15} /><span>Detailed audience intelligence, private earnings and negotiations are never part of public portfolio metrics. Public case studies show only approved creator-selected summaries.</span></div></section>
    </>}</FeatureSection>
  </>

  const renderPartnership = () => <>
    <FeatureSection id="FUN-034">{()=><>
    <section className="panel"><SectionHeading title="Partnership advertising permissions" description="Simulated authorization only. No Meta API, ad account, paid campaign or media binary is connected." /><div className="toolkit-ad-intro"><div><Sparkles size={17} /><span><strong>Content authorization flow</strong>Brand request â†’ creator review â†’ simulated amplification. Authorization scope and expiry are visible before approval.</span></div><span className="data-badge">Demo workflow</span></div><div className="toolkit-authorization-list">{professional.authorizations.filter((item) => item.creator === 'Wealthcrafter').map((item) => <article className="toolkit-authorization" key={item.id}><div className="toolkit-report-head"><div><span className="toolkit-eyebrow">{item.brand} Â· {item.campaign}</span><h3>{item.contentTitle}</h3></div><span className={`status-pill ${item.status === 'Approved' ? 'approved' : item.status === 'Pending' ? 'open' : 'revision-requested'}`}>{item.status}</span></div><a className="toolkit-text-link" href={item.contentUrl} target="_blank" rel="noreferrer"><Link2 size={13} />Permitted content reference</a><div className="toolkit-authorization-meta"><span>Rights <strong>{item.rights}</strong></span><span>Authorization expires <strong>{dateLabel(item.expiresAt)}</strong></span><span>Spend cap <strong>{formatINR(item.spendCap)}</strong></span></div>{item.status === 'Pending' && <div className="toolkit-report-actions"><button className="small-button primary" onClick={() => { setProfessional((current) => ({ ...current, authorizations: current.authorizations.map((request) => request.id === item.id ? { ...request, status: 'Approved' } : request) })); onToast('Simulated authorization approved. No advertising account was accessed.') }}>Approve demo request</button><button className="small-button" onClick={() => setProfessional((current) => ({ ...current, authorizations: current.authorizations.map((request) => request.id === item.id ? { ...request, status: 'Declined' } : request) }))}>Decline</button></div>}</article>)}</div></section>
    </>}</FeatureSection>
    <section className="panel panel-spaced"><SectionHeading title="Upcoming creator work" description="Current actions are calculated from the same source services as the Action Center." /><div className="toolkit-center-footer"><span>{actionCounts.actionable} items need attention</span><span>{actionCounts.awaiting} awaiting responses</span><button className="small-button primary" onClick={() => onNavigate('Notifications')}>Open Action Center <ArrowRight size={13} /></button></div></section>
  </>

  const renderOp = () => <>
    <PageTitle title={tab} description={tab === 'Passport' ? 'An explainable collaboration profile, separate from Instagram audience quality.' : 'Your professional creator workspace, powered by shared demo records and transparent calculations.'} page={page} onNavigate={onNavigate} onExport={onExport} />
    <WorkspaceTabs items={creatorBusinessTabs} label="Creator professional toolkit" active={tab} onSelect={setTab}/>
    {tab === 'Passport' && <FeatureSection id="FUN-015">{renderPassport}</FeatureSection>}
    {tab === 'Growth & experiments' && renderGrowth()}
    {tab === 'Opportunities' && <FeatureSection id="FUN-009">{renderOpportunities}</FeatureSection>}
    {tab === 'Deals & availability' && renderDeals()}
    {tab === 'Pricing & quotes' && renderPricing()}
    {tab === 'Earnings & invoices' && renderMoney()}
    {tab === 'Reports & portfolio' && renderReports()}
    {releaseScope.advertising && tab === 'Partnership ads & actions' && renderPartnership()}
    <div className="sync-line">Creator business toolkit Â· browser-local demo state Â· no external account actions are taken</div>
  </>

  return renderOp()
}

function PageTitle({ title, description, page, onNavigate, onExport }: { title: string; description: string; page: string; onNavigate: (page: string) => void; onExport: () => void }) {
  return <div className="page-title-row toolkit-page-title"><div><div className="breadcrumb">Creator workspace / Business / {page}</div><h1 className="page-title">{title}</h1><p className="page-subtitle">{description}</p><div className="data-source"><BadgeCheck size={12} /> Business records are simulated; verified account metrics remain separately labeled</div></div><div className="title-actions">{page === 'Reports' && <Button variant="outline" size="sm" onClick={onExport}><Download data-icon="inline-start" />Export CSV</Button>}<Button variant="outline" size="sm" onClick={() => onNavigate('Content Studio')}><Plus data-icon="inline-start" />Create content</Button></div></div>
}

function brandCountsForCreator(deals: CollaborationRecord[]) {
  return Object.entries(deals.reduce<Record<string, number>>((acc, deal) => ({ ...acc, [deal.brand]: (acc[deal.brand] ?? 0) + 1 }), {})).filter(([, count]) => count > 1).map(([brand, count]) => ({ brand, count })).sort((a, b) => b.count - a.count)
}


