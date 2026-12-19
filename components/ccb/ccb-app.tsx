'use client'

import {BrandLogo} from './brand'
import { releaseScope, isReleasedWorkspacePage } from '@/lib/release-scope'
import { useEffect, useMemo, useRef, useState } from 'react'
import { parsePeriod, periods } from '@/lib/growth/contracts'
import dynamic from 'next/dynamic'
import { Bell, CalendarDays, Check, ChevronDown, Download, Menu, Plus, Search, Sparkles, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { surfaceFeature, SubscriptionContext, SubscriptionPage, useWorkspaceSubscription, Locked } from './subscription'
import {CampaignPayments} from './campaign-payments'
import {NotificationBell,NotificationInbox,useNotifications} from './notifications'
import {enabled as notificationsEnabled,type Destination as NotificationDestination} from '@/lib/notifications/policy'
import {notifyWorkspaceCommit} from '@/lib/notifications/local'
import {obligationFor} from '@/lib/campaign-payments/agreement'
import {profileAccess} from '@/lib/entitlements/disclosure'
import {engine} from '@/lib/entitlements/local'
import type { Feature } from '@/lib/entitlements/catalog'
import { workspacePage } from '@/lib/participants/commercial-navigation'
import { ViewAsBrand } from './view-as-brand'
import { ReportProvider, SafetyReports } from './reporting'
import { ReviewActivity, ReviewProvider } from './reputation'
import { notifyReviewCompletion } from '@/lib/reputation/local'
import { OpenMessages } from './message-entry'
import { conversationId } from '@/lib/messaging/model'
import { Connections, NetworkContext, useRelationshipNetwork } from './connections'
import { organizationForWorkspace, commercialAllowed } from '@/lib/connections/local'
import { CreatorDashboard } from './creator-dashboard'
import { fixtureWorkspace, sessionActor, subscribe, switchSession, workspaceAccess } from '@/lib/trust-access/browser'
import { canAccessCreatorWorkspace } from '@/lib/trust-access/policy'
import { fixtureDirectory, accounts } from '@/lib/trust-access/fixtures'
import {agentOrg,agentName,peerUser} from '@/lib/trust-access/fixtures'
import {projectAgentTools,emptyAgentTools,type AgentTools} from '@/lib/participants/commercial'
import { DemoLogin } from './demo-login'
import { PostComposer, type NewPostPayload } from './action-dialogs'
import { CampaignComposer } from './campaign-composer'
import { WorkspaceFrame } from './workspace-frame'
import { WorkspaceAccountMenu, type DemoAccountId } from './account-entry'
import { agentEmail, agentPassword, enterAgentFixture } from '@/lib/trust-access/agent'
import { localDemo } from '@/lib/entitlements/local'
import { Sidebar } from './sidebar'
import { CommandPalette } from './command-palette'
import { ExecutionWorkspace } from './execution-workspace'
import { applyExecution, type ExecutionAction } from '@/lib/collaborations/execution'
import { completeExecutionCampaign, executionContext, indexExecution, projectExecution } from '@/lib/collaborations/execution-view'
import { localDateAt } from '@/lib/collaborations/scheduling'

const Messaging = dynamic(() => import('./messaging').then(module => module.Messaging))
const WorkspacePages = dynamic(
  () => import('./workspace-pages').then((module) => module.WorkspacePages),
  { loading: () => <div className="workspace-loading" role="status">Loading workspace…</div> },
)
import { creators, initialApplications, initialBrandContentByBrand, initialCampaigns, initialContent, verifiedCreatorProfile, type Application, type ApplicationStatus, type Campaign, type ContentItem, type CreatorProfile, type WorkspaceRole } from '@/lib/ccb-data'
import { nextPortfolioDayMs, portfolioDay } from '@/lib/portfolio-analytics'
import { relationshipPortfolio } from '@/lib/connections/projection'
import { portfolioOwner } from '@/lib/portfolio-consumers'
import { discoveryRows } from '@/lib/discovery/projection'
import { ownedEvaluationRecords } from '@/lib/brand-dashboard'
import { indexDeliveries } from '@/lib/creator-evaluation/delivery'
import { comparisonDirectory } from '@/lib/creator-comparison/model'
import { changeComparison, comparisonIds, comparisonLimit } from '@/lib/creator-comparison/selection'
import { readPortfolioDraft, PORTFOLIO_STORAGE_KEY, savePortfolioDraft } from '@/lib/portfolio-storage'
import { DEMO_STORAGE_KEY, initialPortfolio, PORTFOLIO_ENQUIRIES_KEY, type PortfolioProfile } from '@/lib/portfolio-data'
import { initialProfessionalState, type CollaborationRecord, type DealStatus, type ProfessionalDemoState } from '@/lib/professional-data'
import { addCreatorApplication, canAccountChangeApplication } from '@/lib/opportunity-applications'
import { restoreApplicationRecords, restoreCampaignRecords, restoreSavedOpportunityIds } from '@/lib/opportunity-persistence'
import { kolkataToday } from './insight-kit'
import { studioAccounts } from '@/lib/content-studio/contracts'
import { brandDashboardShortlistIds, cleanShortlists, createShortlist, addToShortlist, removeFromShortlist, deleteShortlist, removeGeneralCreators, resolveMemberships, saveGeneralCreator, type CreatorShortlist } from '@/lib/creator-shortlists/model'
import { professionalChangeAllowed } from '@/lib/entitlements/mutations'
import type { Activity } from '@/lib/content-studio/publisher'
import { emptyStudio, readStudio, saveActivity, type StudioState } from '@/lib/content-studio/storage'
import { restoreC13ProfessionalState } from '@/lib/collaborations/persistence'
import { emptyWorkflow, reviewInternalDeliverable, transitionCollaboration } from '@/lib/collaborations/workflow'
import { acceptCurrentOffer, campaignCommitmentAssessment, createCampaignInvitation, declineNegotiation, indexCampaignApplications, indexCampaignRecords, indexRecordsByApplication, projectNegotiationRecord, respondToInvitation, submitOffer, withdrawCampaignInvitation } from '@/lib/collaborations/negotiation'
import { formatCampaignMoney } from '@/lib/campaigns/money'
import { extractCreatorActions } from '@/lib/action-center/adapters'
import { emptyActionState, prioritizeActions, reconcileActions, recordReminder, updateAction, type ActionOperation } from '@/lib/action-center/engine'
import type { ActionPreferences, ActionState, ActionSummaryCounts } from '@/lib/action-center/contracts'
import { defaultActionPreferences, updateActionPreferences, updateCreatorTimezone, type PreferencePatch } from '@/lib/action-center/settings'
import { actionPreferencesKey, actionStateKey, readActionPreferences, readActionState, saveActionPreferences, saveActionState } from '@/lib/action-center/persistence'
import { restoreReports, settingsKey, type ReportSettings } from '@/lib/campaign-reporting/settings'
import { assessCampaign, prepareDirectory } from '@/lib/planning/prepare'
import { applyReviewedDecision, reviewRevision, validateDecision, type DecisionRequest, type PlanReference } from '@/lib/application-review'
import { creatorApplicationView,recordApplicationStage } from '@/lib/opportunity-applications'
import { projectBrandDashboard } from '@/lib/brand-dashboard'
import { campaignIsEditable, saveCampaignDraft, transitionCampaign } from '@/lib/campaigns/lifecycle'
type DemoState = {
  role: WorkspaceRole
  brandName: string
  loggedIn: boolean
  dateRange: string
  campaigns: Campaign[]
  applications: Application[]
  content: ContentItem[]
  brandContentByBrand: Record<string, ContentItem[]>
  savedCreatorsByBrand: Record<string, string[]>
  shortlistsByBrand: Record<string, CreatorShortlist[]>
  comparedCreatorIdsByBrand: Record<string, string[]>
  portfolio: PortfolioProfile
  professional: ProfessionalDemoState
  studio: StudioState
  agentTools?:AgentTools
}

const localDate = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const dealStatusFromApplication: Partial<Record<ApplicationStatus, DealStatus>> = {
  Accepted: 'Negotiating',
  Negotiating: 'Negotiating',
  'Agreement sent': 'Agreement sent',
  'In progress': 'In production',
  Submitted: 'Submitted for review',
  'Revision requested': 'Revision requested',
  Approved: 'Approved',
  Published: 'Published',
  Completed: 'Completed',
  Rejected: 'Cancelled',
}

const initialState: DemoState = {
  role: 'creator',
  brandName: 'FinEdge India',
  loggedIn: true,
  dateRange: '30 days',
  campaigns: initialCampaigns,
  applications: initialApplications,
  content: initialContent,
  brandContentByBrand: initialBrandContentByBrand,
  savedCreatorsByBrand: { 'FinEdge India': ['creator-2', 'creator-6'], 'UrbanLeaf Studio': [] },
  shortlistsByBrand: { 'FinEdge India': [], 'UrbanLeaf Studio': [] },
  comparedCreatorIdsByBrand: { 'FinEdge India': ['creator-2', 'creator-6'], 'UrbanLeaf Studio': [] },
  portfolio: initialPortfolio,
  professional: initialProfessionalState,
  studio: emptyStudio,
}

function downloadCsv(filename: string, rows: string[][]) {
  const csv = rows.map((row) => row.map((value) => {
    const text = String(value)
    const safeText = /^[\t\r\n ]*[=+\-@]/.test(text) ? `'${text}` : text
    return `"${safeText.replaceAll('"', '""')}"`
  }).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function getAssistantResponse(question: string, page: string, role: WorkspaceRole) {
  const normalized = question.toLowerCase()
  if (role === 'brand') return 'Open Discover Creators to see published profiles and their shared analytics. Campaign Analytics and Applications show records for your Brand workspace.'
  if (normalized.includes('audience') || normalized.includes('where')) return 'Verified reach demographics show India as the leading reached country (1,460 recorded accounts). Follower country data is led by Bangladesh (1,361). Treat this as a targeting observation—not evidence of fraudulent followers.'
  if (normalized.includes('post') || normalized.includes('time')) return 'A suggested 6–9 PM posting window is a modeled recommendation from the supplied hourly activity snapshot. The weekly heatmap is illustrative, not a verified day-by-day measurement.'
  if (normalized.includes('growth') || normalized.includes('follower')) return 'The verified snapshot contains 1,794 followers. Daily follows, unfollows, momentum and forecasts are simulated for the prototype; no verified history or unusual-growth claim is available.'
  if (normalized.includes('conversion') || normalized.includes('click') || normalized.includes('referral')) return 'The sample includes 74 profile visits. Profile-link taps, website clicks, tracked referrals and conversions were not supplied, so CCB does not infer a person-level conversion journey.'
  if (normalized.includes('caption') || normalized.includes('hook') || normalized.includes('idea')) return 'Try a useful, specific opening and one clear takeaway. Preview your media and check your caption before saving your draft.'
  if (normalized.includes('benchmark') || normalized.includes('percentile')) return 'Creator comparisons use fictional marketplace profiles and modeled metrics, not industry-wide benchmarks. Treat match scores and cohort averages as directional demo examples.'
  if (normalized.includes('view') || normalized.includes('perform')) return 'The top observed Reel has 39,746 lifetime views, while the verified median Reel view count is 168.5. The difference suggests a strong outlier; compare median performance when planning typical results.'
  if (normalized.includes('campaign') || normalized.includes('creator')) return 'Your open opportunities are in Brand Opportunities. Applications update the shared brand demo inbox and do not send external messages.'
  return `For ${page}, use the verified account snapshot as the baseline and treat comparisons, recommendations and forecasts as simulated. I can help summarize audience fit, content performance, posting windows or campaign options using the demo records.`
}

const peerPages = ['Connections', 'Messages', 'Reviews', 'Safety reports', 'Notifications', 'Subscription', 'Settings'] as const
const peerPageAllowed = (page: string) => peerPages.some(name => name === page)

export function CcbApp({ peer = false }: { peer?: boolean }) {
  const [demo, setDemo] = useState<DemoState>(initialState)
  const isAgent=demo.role==='brand'&&organizationForWorkspace(demo.brandName)===agentOrg
  const participantSide=isAgent?'agent':demo.role
  const relationships = useRelationshipNetwork(participantSide, organizationForWorkspace(demo.brandName))
  const [ready, setReady] = useState(false)
  const access=useWorkspaceSubscription(participantSide,organizationForWorkspace(demo.brandName),ready)
  const network=useMemo(()=>relationships?{...relationships,profileAccess:profileAccess(engine,access.scope)}:null,[relationships,access])
  const sharedNotifications=useNotifications(network?.actor)
  const [actionState, setActionState] = useState<ActionState>(() => emptyActionState(verifiedCreatorProfile.id))
  const [actionPreferences, setActionPreferences] = useState<ActionPreferences>(() => defaultActionPreferences(verifiedCreatorProfile.id))
  const [actionNow, setActionNow] = useState(() => new Date().toISOString())
  const [reportSettings, setReportSettings] = useState<ReportSettings[]>([])
  const [portfolioDate, setPortfolioDate] = useState(() => portfolioDay())
  const [messageId,setMessageId]=useState('')
  const [page, setPage] = useState(peer ? 'Connections' : 'Overview')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [showCopilot, setShowCopilot] = useState(false)
  const [copilotQuestion, setCopilotQuestion] = useState('')
  const [copilotMessages, setCopilotMessages] = useState<{ role: 'user' | 'assistant'; text: string }[]>([])
  const [dialog, setDialog] = useState<'post' | 'campaign' | null>(null)
  const [editingCampaign, setEditingCampaign] = useState<Campaign | null>(null)
  const [editingPost, setEditingPost] = useState<ContentItem | null>(null)
  const [composerDate, setComposerDate] = useState(() => localDate())
  const [toastMessage, setToastMessage] = useState('')
  const [commandOpen, setCommandOpen] = useState(false)
  const [recentPages, setRecentPages] = useState<string[]>([])
  const [pendingSearchQuery, setPendingSearchQuery] = useState('')
  const [planningReference,setPlanningReference]=useState<PlanReference|null>(null)
  const [studioStart, setStudioStart] = useState(0)
  const pendingApplicationKeys = useRef(new Set<string>())

  useEffect(() => {
    try {
      const stored = localStorage.getItem(DEMO_STORAGE_KEY)
      if (!stored) {
        if (!sessionActor()) switchSession(accounts[0].id)
        const owner = accounts.find(a=>a.id===sessionActor())
        const legacy = owner && fixtureDirectory().organization(owner.org)?.legacyWorkspace
        if (owner && legacy && workspaceAccess(owner.id,owner.org).allowed) setDemo({...initialState,role:'brand',brandName:legacy})
        else if (owner?.id!==accounts[0].id) setDemo({...initialState,loggedIn:false})
      }
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<DemoState>
        const campaigns = Array.isArray(parsed.campaigns) ? restoreCampaignRecords(parsed.campaigns) : initialCampaigns
        const applications = Array.isArray(parsed.applications) ? restoreApplicationRecords(parsed.applications) : initialApplications
        const storedProfessional = parsed.professional && typeof parsed.professional === 'object' && !Array.isArray(parsed.professional)
          ? parsed.professional
          : null
        const mergedProfessional = storedProfessional ? { ...initialProfessionalState, ...storedProfessional } : initialProfessionalState
        const baseProfessional: ProfessionalDemoState = {
          ...mergedProfessional,
          deals: Array.isArray(storedProfessional?.deals) ? storedProfessional.deals : initialProfessionalState.deals,
          quotations: Array.isArray(storedProfessional?.quotations) ? storedProfessional.quotations : initialProfessionalState.quotations,
          invoices: Array.isArray(storedProfessional?.invoices) ? storedProfessional.invoices : initialProfessionalState.invoices,
          expenses: Array.isArray(storedProfessional?.expenses) ? storedProfessional.expenses : initialProfessionalState.expenses,
          campaignReports: Array.isArray(storedProfessional?.campaignReports) ? storedProfessional.campaignReports : initialProfessionalState.campaignReports,
          caseStudies: Array.isArray(storedProfessional?.caseStudies) ? storedProfessional.caseStudies : initialProfessionalState.caseStudies,
          goals: Array.isArray(storedProfessional?.goals) ? storedProfessional.goals : initialProfessionalState.goals,
          experiments: Array.isArray(storedProfessional?.experiments) ? storedProfessional.experiments : initialProfessionalState.experiments,
          weeklyActions: Array.isArray(storedProfessional?.weeklyActions) ? storedProfessional.weeklyActions : initialProfessionalState.weeklyActions,
          authorizations: Array.isArray(storedProfessional?.authorizations) ? storedProfessional.authorizations : initialProfessionalState.authorizations,
          amplificationCampaigns: Array.isArray(storedProfessional?.amplificationCampaigns) ? storedProfessional.amplificationCampaigns : initialProfessionalState.amplificationCampaigns,
          budgetPlans: Array.isArray(storedProfessional?.budgetPlans) ? storedProfessional.budgetPlans : initialProfessionalState.budgetPlans,
          savedOpportunityIds: restoreSavedOpportunityIds(mergedProfessional.savedOpportunityIds, campaigns),
        }
        const professional = restoreC13ProfessionalState({
          professional: baseProfessional,
          ownerCreatorId: verifiedCreatorProfile.id,
          applications,
          campaigns,
          fallbackAvailability: initialProfessionalState.availability,
          at: new Date().toISOString(),
        })
        if (!sessionActor() && parsed.role === 'creator' && parsed.loggedIn) switchSession(accounts[0].id)
        const session = sessionActor()
        const tenant = accounts.find(a=>a.id===session)
        const legacy = tenant && fixtureDirectory().organization(tenant.org)?.legacyWorkspace
        const restored = legacy && workspaceAccess(tenant!.id,tenant!.org).allowed
          ? { role: 'brand' as const, brandName: legacy, loggedIn: true }
          : session === accounts[0].id && canAccessCreatorWorkspace(fixtureDirectory().user(session)).allowed
            ? { role: 'creator' as const, loggedIn: true }
            : { loggedIn: false }
        setDemo({
          ...initialState,
          ...parsed,
          ...restored,
          studio: readStudio(parsed.studio),
          dateRange: parsePeriod(parsed.dateRange) + ' days',
          campaigns,
          applications,
          content: Array.isArray(parsed.content) ? [
            ...parsed.content.map((item) => item.id === 'post-5' && !item.approvalStatus ? { ...item, approvalStatus: 'Pending review' as const } : item),
            ...initialContent.filter((seed) => !parsed.content?.some((item) => item.id === seed.id)),
          ] : initialContent,
          brandContentByBrand: parsed.brandContentByBrand && typeof parsed.brandContentByBrand === 'object' ? parsed.brandContentByBrand : initialBrandContentByBrand,
          savedCreatorsByBrand: parsed.savedCreatorsByBrand && typeof parsed.savedCreatorsByBrand === 'object' ? parsed.savedCreatorsByBrand : { 'FinEdge India': initialState.savedCreatorsByBrand['FinEdge India'], 'UrbanLeaf Studio': [] },
          shortlistsByBrand: cleanShortlists(parsed.shortlistsByBrand, ['FinEdge India','UrbanLeaf Studio',agentName], campaigns),
          comparedCreatorIdsByBrand: parsed.comparedCreatorIdsByBrand && typeof parsed.comparedCreatorIdsByBrand === 'object' ? parsed.comparedCreatorIdsByBrand : initialState.comparedCreatorIdsByBrand,
          portfolio: readPortfolioDraft(localStorage, parsed.portfolio),
          professional,
        })
      }
    } catch {
      localStorage.removeItem(DEMO_STORAGE_KEY)
    }
    if (!peer) {
      setActionState(readActionState(localStorage, verifiedCreatorProfile.id))
      setActionPreferences(readActionPreferences(localStorage, verifiedCreatorProfile.id))
    }
    setActionNow(new Date().toISOString())
    // The portfolio has a dedicated record so unrelated demo saves cannot resurrect old permissions.
    try {
      if (localStorage.getItem(PORTFOLIO_STORAGE_KEY) !== null) {
        const portfolio = readPortfolioDraft(localStorage)
        setDemo(current => ({ ...current, portfolio }))
      }
    } catch { /* Existing browser storage status is surfaced by the save effect. */ }
    if (peer) setDemo(current => ({ ...current, role: 'creator', loggedIn: true }))
    if (new URLSearchParams(location.search).get('sign-in') === '1') setDemo(current => ({ ...current, loggedIn: false }))
    setReady(true)
  }, [peer])

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== PORTFOLIO_STORAGE_KEY && event.key !== null) return
      const portfolio = readPortfolioDraft(localStorage)
      setDemo(current => ({ ...current, portfolio }))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    if (!ready || peer) return
    try {
      const { portfolio, ...workspace } = demo
      const payload = localStorage.getItem(PORTFOLIO_STORAGE_KEY) === null ? { ...workspace, portfolio } : workspace
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(payload))
      if(notificationsEnabled)notifyWorkspaceCommit()
      notifyReviewCompletion()
    } catch { setToastMessage('Demo state could not be saved in this browser.') }
  }, [demo, peer, ready])

  useEffect(() => {
    if (!ready || peer || demo.role !== 'creator') return
    try {
      const latest = readActionState(localStorage, verifiedCreatorProfile.id)
      if (latest.revision > actionState.revision) { setActionState(latest); return }
      const result = saveActionState(localStorage, verifiedCreatorProfile.id, latest.revision, actionState)
      if (!result.ok && result.reason === 'storage-failure') setToastMessage('Action Center state could not be saved in this browser.')
    } catch { setToastMessage('Action Center state could not be saved in this browser.') }
  }, [actionState, demo.role, peer, ready])

  useEffect(() => {
    if (!ready || peer || demo.role !== 'creator') return
    try {
      const latest = readActionPreferences(localStorage, verifiedCreatorProfile.id)
      if (latest.updatedAt !== actionPreferences.updatedAt && Date.parse(latest.updatedAt) > Date.parse(actionPreferences.updatedAt)) { setActionPreferences(latest); return }
      const result = saveActionPreferences(localStorage, verifiedCreatorProfile.id, actionPreferences.updatedAt, actionPreferences)
      if (!result.ok && result.reason === 'stale-write') { setActionPreferences(result.latest); return }
      if (!result.ok && result.reason === 'storage-failure') setToastMessage('Account preferences could not be saved in this browser.')
    } catch { setToastMessage('Account preferences could not be saved in this browser.') }
  }, [actionPreferences, demo.role, peer, ready])

  useEffect(() => {
    if (!ready || peer || demo.role !== 'creator') return
    const reportKey = settingsKey(verifiedCreatorProfile.id, verifiedCreatorProfile.id)
    const refresh = () => {
      try { setReportSettings(restoreReports(localStorage.getItem(reportKey), verifiedCreatorProfile.id, verifiedCreatorProfile.id)) }
      catch { setReportSettings([]) }
    }
    refresh()
    const onStorage = (event: StorageEvent) => { if (event.key === reportKey || event.key === null) refresh() }
    window.addEventListener('storage', onStorage)
    window.addEventListener('ccb:campaign-report-settings', refresh)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('ccb:campaign-report-settings', refresh)
    }
  }, [demo.role, peer, ready])

  useEffect(() => {
    if (!ready || peer) return
    const stateKey = actionStateKey(verifiedCreatorProfile.id)
    const preferenceKey = actionPreferencesKey(verifiedCreatorProfile.id)
    const onStorage = (event: StorageEvent) => {
      if (event.key === stateKey || event.key === null) setActionState(readActionState(localStorage, verifiedCreatorProfile.id))
      if (event.key === preferenceKey || event.key === null) setActionPreferences(readActionPreferences(localStorage, verifiedCreatorProfile.id))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [ready])

  useEffect(() => {
    if (!ready) return
    const refresh = () => setActionNow(new Date().toISOString())
    const timer = window.setInterval(refresh, 60_000)
    window.addEventListener('focus', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [ready])

  useEffect(() => {
    for (const key of pendingApplicationKeys.current) {
      const [creatorId, campaignId] = key.split('\u0000')
      if (demo.applications.some((application) => application.creatorId === creatorId && application.campaignId === campaignId)) {
        pendingApplicationKeys.current.delete(key)
      }
    }
  }, [demo.applications])

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (!peer && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])

  const toast = (message: string) => {
    setToastMessage(message)
    window.setTimeout(() => setToastMessage(''), 3200)
  }
  const permit=(id:Feature)=>{const result=access.fresh(id);if(!result.allowed){toast('Feature access unavailable. Review your subscription.');access.refresh()}return result.allowed}
  useEffect(()=>{
    if (!ready || !demo.loggedIn)return
    const restore = () => {
      const params = new URLSearchParams(window.location.search)
      const requested = workspacePage(participantSide, params.get('workspace'), params.get('page'))
      const restored = peer && !peerPageAllowed(requested) ? 'Connections' : requested
      if (restored === 'Access requests' && participantSide !== 'creator') {
        window.location.replace(participantSide === 'agent' ? '/agent-access' : '/brand-access')
        return
      }
      setPage(restored === 'Copilot' ? 'Overview' : restored)
      setShowCopilot(restored === 'Copilot')
      setDialog(null)
      setPendingSearchQuery('')
    }
    restore();window.addEventListener('popstate',restore);return ()=>window.removeEventListener('popstate',restore)
  },[ready,demo.loggedIn,participantSide,demo.brandName,peer])
  const navigate = (nextPage: string, searchQuery?: string) => { if (!isReleasedWorkspacePage(nextPage) || (peer && !peerPageAllowed(nextPage))) return; const url=new URL(window.location.href);url.searchParams.set('workspace',participantSide);url.searchParams.set('page',nextPage);window.history.pushState(null,'',url);setMessageId(''); setPage(nextPage); setMobileOpen(false); setPendingSearchQuery(searchQuery ?? ''); setRecentPages((current) => [nextPage, ...current.filter((item) => item !== nextPage)].slice(0, 5)) }
  const openNotification = (destination: NotificationDestination, resource: string) => {
    if (destination === 'Brand access') { window.location.assign('/brand-access'); return }
    if (!access.page(destination).allowed) { toast('This notification destination is unavailable.'); return }
    if (destination === 'Applications') {
      const application=demo.applications.find(row=>row.id===resource)
      if(!application)return
      navigate(destination,application.campaignId)
    } else if(destination==='My Applications') {
      const application=demo.applications.find(row=>row.id===resource)
      if(!application)return
      navigate(destination,application.campaign)
    } else if(destination==='Collaborations'||destination==='Content Approvals') {
      const record=resource.startsWith('[') ? (JSON.parse(resource) as [string,string])[0] : resource
      navigate(destination,record)
    } else navigate(destination)
    if (destination === 'Messages') setMessageId(resource)
  }
  const switchWorkspace = (role: WorkspaceRole, brandName = 'FinEdge India') => {
    const actor = role === 'brand' ? fixtureWorkspace(brandName) : accounts[0]
    if (!actor || actor.org===agentOrg || (role === 'brand' ? !workspaceAccess(actor.id,actor.org).allowed : !canAccessCreatorWorkspace(fixtureDirectory().user(actor.id)).allowed)) {toast('Workspace access unavailable.');return}
    window.history.replaceState(null,'',window.location.pathname)
    switchSession(actor.id)
    const accountMenu = document.querySelector<HTMLDetailsElement>('.account-menu')
    if (accountMenu) accountMenu.open = false
    setDialog(null)
    setEditingPost(null)
    setCopilotMessages([])
    setCopilotQuestion('')
    pendingApplicationKeys.current.clear()
    setDemo((current) => ({ ...current, role, brandName, loggedIn: true }))
    setMessageId('')
    setPage('Overview')
    setRecentPages(['Overview'])
    setMobileOpen(false)
    toast(role === 'creator' ? 'Switched to the Wealthcrafter creator demo.' : `Switched to ${brandName} brand demo.`)
  }
  const selectDemo = (id: DemoAccountId) => {
    if (id === 'agent' || id === 'peer') {
      try {
        if (!localDemo || !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) throw Error('Controlled local access required.')
        const actor = id === 'agent'
          ? enterAgentFixture(fixtureDirectory(), localStorage, agentEmail, agentPassword, true)
          : peerUser
        if (id === 'peer' && !canAccessCreatorWorkspace(fixtureDirectory().user(actor)).allowed) throw Error('Creator workspace unavailable.')
        switchSession(actor)
        location.assign(id === 'agent' ? '/?workspace=agent&page=Overview' : '/?workspace=creator&page=Connections')
      } catch (error) { toast(error instanceof Error ? error.message : 'Workspace access unavailable.') }
      return
    }
    switchWorkspace(id === 'creator' ? 'creator' : 'brand', id === 'urbanleaf' ? 'UrbanLeaf Studio' : 'FinEdge India')
    if (peer) location.assign('/')
  }
  useEffect(() => {
    if(!ready || !demo.loggedIn || demo.role!=='brand')return
    const validate=()=>{
      const owner=fixtureWorkspace(demo.brandName)
      if(!owner || sessionActor()!==owner.id || !workspaceAccess(owner.id,owner.org).allowed)
        setDemo(current=>current.role==='brand' && current.brandName===demo.brandName ? {...current,loggedIn:false}:current)
    }
    const onChange=()=>queueMicrotask(validate)
    window.addEventListener('pageshow',onChange)
    const unsubscribe=subscribe(onChange)
    return ()=>{unsubscribe();window.removeEventListener('pageshow',onChange)}
  },[ready,demo.loggedIn,demo.role,demo.brandName])
  const exportData = () => {
    if (!permit('FUN-046') || !permit(demo.role==='creator'?'FUN-001':'FUN-025')) return
    if (demo.role === 'creator') {
      downloadCsv('wealthcrafter-performance.csv', [['Metric', 'Value', 'Source'], ['Followers', '1794', 'Verified test data'], ['Views', '5374', 'Verified test data'], ['Reach', '489', 'Verified test data'], ['Interactions', '75', 'Verified test data'], ['Profile visits', '74', 'Verified test data'], ['Engagement by reach', '15.34%', 'Verified test data']])
    } else {
      downloadCsv(`${demo.brandName.toLowerCase().replaceAll(' ', '-')}-campaigns.csv`, [['Campaign', 'Category', 'City', 'Budget INR', 'Status'], ...demo.campaigns.filter((campaign) => campaign.brand === demo.brandName).map((campaign) => [campaign.title, campaign.category, campaign.city, String(campaign.budget), campaign.status])])
    }
    toast('CSV export downloaded from the current demo workspace.')
  }
  const openPostComposer = (date?: string, post?: ContentItem) => {
    if (!permit('FUN-008')) return 
    setComposerDate(date ?? post?.date ?? composerDate)
    setEditingPost(post ?? null)
    setDialog('post')
  }
  const startStudio = () => {
    if (!permit('FUN-008')) return 
    setStudioStart(value => value + 1)
    navigate('Content Studio')
  }
  const updateStudio = (change: (current: StudioState) => StudioState) => {
    if (!permit('FUN-008')) return 
    setDemo(current => {if(isAgent){const tools=current.agentTools??emptyAgentTools();return {...current,agentTools:{...tools,studio:change(tools.studio)}}}return { ...current, studio: change(current.studio) }})
  }
  const recordStudioPublication = (record: Activity) => {
    if (!releaseScope.instagramPublishing) return
    if (!permit('FUN-008')) return 
    if(isAgent){updateStudio(s=>saveActivity(s,record));return}
    setDemo(current => {
      const studio = saveActivity(current.studio, record)
      if (studio === current.studio) return current
      if (record.status !== 'published' || !record.source.legacy || record.accountId !== studioAccounts[0].id) return { ...current, studio }
      const linkedPost = current.content.find(item => item.id === record.source.id)
      if (!linkedPost || (linkedPost.applicationId && linkedPost.approvalStatus !== 'Approved')) return { ...current, studio }
      const at = record.publishedAt ?? record.updatedAt
      const content = current.content.map(item => item !== linkedPost ? item : { ...item, title: record.title, caption: record.caption, format: record.format,
        date: localDate(new Date(at)), status: 'Published' as const, mediaName: undefined, time: undefined, mediaId: undefined })
      const linkedApplication = current.applications.find(application => application.id === linkedPost.applicationId)
      if (!linkedApplication || linkedApplication.status !== 'Approved') return { ...current, studio, content }
      const applications = current.applications.map(application => application !== linkedApplication ? application : {
        ...application, status: 'Published' as const, stageHistory: [...(application.stageHistory ?? []), { status: 'Published' as const, at, note: 'Creator simulated publication from Content Studio.' }],
      })
      const professional = { ...current.professional, deals: current.professional.deals.map(deal => deal.applicationId === linkedApplication.id ? { ...deal, status: 'Published' as const } : deal) }
      return { ...current, studio, content, applications, professional }
    })
  }
  const createPost = (payload: NewPostPayload) => {
    if (!releaseScope.instagramPublishing && payload.status !== 'Draft') return
    if (!permit('FUN-008')) return 
    setDemo((current) => {
      const isCreator = current.role === 'creator'
      if (isCreator && payload.status === 'Published') return current
      const source = isCreator ? current.content : current.brandContentByBrand[current.brandName] ?? initialBrandContentByBrand[current.brandName] ?? []
      const next = editingPost
        ? source.map((item) => item.id === editingPost.id ? { ...item, ...payload, status: releaseScope.instagramPublishing ? payload.status : item.status } : item)
        : [{ ...payload, id: `post-${Date.now()}` }, ...source]
      return isCreator
        ? { ...current, content: next }
        : { ...current, brandContentByBrand: { ...current.brandContentByBrand, [current.brandName]: next } }
    })
    setDialog(null)
    setEditingPost(null)
    toast(!releaseScope.instagramPublishing && editingPost ? 'Content plan updated.' : payload.status === 'Published' ? 'Simulated publication added to your history. No Instagram post was sent.' : payload.status === 'Scheduled' ? 'Post scheduled in the demo calendar.' : 'Draft saved to your content workspace. Temporary media previews have been cleared.')
  }
  const updateContent = (id: string, updates: Partial<ContentItem>) => {
    if (!releaseScope.instagramPublishing && (updates.status === 'Published' || updates.status === 'Scheduled')) return
    if (!permit('FUN-008')) return 
    setDemo((current) => {
      const isCreatorContent = current.role === 'creator'
      const source = isCreatorContent ? current.content : current.brandContentByBrand[current.brandName] ?? []
      const sourceItem = source.find((item) => item.id === id)
      if (!sourceItem) return current
      const at = new Date().toISOString()
      const authorizedUpdates = { ...updates }
      if (current.role === 'creator' && authorizedUpdates.approvalStatus && authorizedUpdates.approvalStatus !== 'Pending review') delete authorizedUpdates.approvalStatus
      if (current.role === 'brand' && authorizedUpdates.approvalStatus === 'Pending review') delete authorizedUpdates.approvalStatus
      const changedReviewStatus = Boolean(authorizedUpdates.approvalStatus && authorizedUpdates.approvalStatus !== sourceItem.approvalStatus)
      const updatedItem: ContentItem = {
        ...sourceItem,
        ...authorizedUpdates,
        ...(changedReviewStatus ? { approvalHistory: [...(sourceItem.approvalHistory ?? []), { status: authorizedUpdates.approvalStatus!, at, note: `${current.role === 'brand' ? 'Brand' : 'Creator'} workspace set status to ${authorizedUpdates.approvalStatus!.toLowerCase()}.` }] } : {}),
      }
      const next = source.map((item) => item.id === id ? updatedItem : item)
      let applications = current.applications
      let professional = current.professional
      const linkedApplication = sourceItem.applicationId ? current.applications.find((application) => application.id === sourceItem.applicationId) : undefined
      const applicationStatusFromApproval: Partial<Record<NonNullable<ContentItem['approvalStatus']>, ApplicationStatus>> = {
        'Pending review': 'Submitted',
        'Revision requested': 'Revision requested',
        Approved: 'Approved',
      }
      const linkedStatus = authorizedUpdates.approvalStatus ? applicationStatusFromApproval[authorizedUpdates.approvalStatus] : undefined
      const linkedAccountId = current.role === 'brand' ? current.brandName : verifiedCreatorProfile.id
      const linkedTransitionAllowed = linkedApplication && linkedStatus && canAccountChangeApplication(current.role, linkedAccountId, linkedApplication, linkedStatus)
      if (linkedApplication && linkedStatus && linkedTransitionAllowed && linkedApplication.status !== linkedStatus) {
        applications = current.applications.map((application) => application.id === linkedApplication.id ? {
          ...application,
          status: linkedStatus,
          stageHistory: [...(application.stageHistory ?? []), { status: linkedStatus, at, note: `${current.role === 'brand' ? 'Brand' : 'Creator'} content review set the linked application to ${linkedStatus.toLowerCase()}.` }],
        } : application)
        const dealStatus = dealStatusFromApplication[linkedStatus]
        if (dealStatus && linkedApplication.creatorId === 'creator-owner') {
          professional = { ...current.professional, deals: current.professional.deals.map((deal) => deal.applicationId === linkedApplication.id ? { ...deal, status: dealStatus } : deal) }
        }
      }
      return isCreatorContent
        ? { ...current, content: next, applications, professional }
        : { ...current, brandContentByBrand: { ...current.brandContentByBrand, [current.brandName]: next }, applications, professional }
    })
  }
  const duplicateContent = (item: ContentItem) => {
    if (!permit('FUN-008')) return 
    setDemo((current) => {
      const isCreator = current.role === 'creator'
      const source = isCreator ? current.content : current.brandContentByBrand[current.brandName] ?? []
      const next = [{ ...item, id: `post-${Date.now()}`, title: `${item.title} (copy)`, status: 'Draft' as const, date: composerDate, mediaName: undefined, mediaId: undefined, applicationId: undefined, campaignId: undefined, approvalStatus: undefined, approvalHistory: undefined }, ...source]
      return isCreator
        ? { ...current, content: next }
        : { ...current, brandContentByBrand: { ...current.brandContentByBrand, [current.brandName]: next } }
    })
    toast('A duplicate draft was added to your content backlog.')
  }
  const updatePortfolio = (portfolio: PortfolioProfile) => {
    if (demo.role !== 'creator' || portfolio === demo.portfolio) return
    try {
      const result = savePortfolioDraft(localStorage, demo.portfolio, portfolio)
      if (!result.ok) {
        setDemo(current => ({ ...current, portfolio: result.latest }))
        toast('The portfolio changed in another tab. Your view has been refreshed.')
        return
      }
      setDemo(current => ({ ...current, portfolio }))
    } catch { toast('The portfolio could not be saved in this browser.') }
  }
  const updateProfessional = (update: (current: ProfessionalDemoState) => ProfessionalDemoState) => {
    setDemo((current) => {
      if(!access.fresh('FUN-039').allowed || current.role!==demo.role || current.brandName!==demo.brandName)return current
      if(isAgent){const tools=current.agentTools??emptyAgentTools(),before=projectAgentTools(tools),next=update(before)
        if(!professionalChangeAllowed(before,next,id=>access.fresh(id).allowed))return current
        return {...current,agentTools:{...tools,budgetPlans:next.budgetPlans,relationshipNotes:next.relationshipNotes,authorizations:next.authorizations,amplificationCampaigns:next.amplificationCampaigns}}
      }
      const professional = update(current.professional)
      if(!professionalChangeAllowed(current.professional,professional,id=>access.fresh(id).allowed))return current
      return professional === current.professional ? current : { ...current, professional }
    })
  }
  const applyActionOperation = (id: string, operation: ActionOperation) => {
    const now = new Date().toISOString()
    const result = updateAction({ state: actionState, ownerId: verifiedCreatorProfile.id, id, operation, now })
    if (!result.ok) { toast(result.reason === 'snooze-past-deadline' ? 'This action cannot be snoozed beyond its deadline.' : 'That inbox action is no longer available.'); return }
    try {
      const saved = saveActionState(localStorage, verifiedCreatorProfile.id, actionState.revision, result.state)
      if (!saved.ok) { setActionState(saved.latest); toast('The Action Center changed in another tab. Its latest state was restored.'); return }
      setActionState(saved.value)
    } catch { toast('Action Center state could not be saved in this browser.') }
  }
  const saveNotificationPreferences = (patch: PreferencePatch) => {
    const updated = updateActionPreferences({ ownerId: verifiedCreatorProfile.id, actorId: verifiedCreatorProfile.id, current: actionPreferences,
      patch: patch as Record<string, unknown>, now: new Date().toISOString() })
    if (!updated.ok) { toast('Check the notification preferences and try again.'); return false }
    if (!updated.changedFields.length) return true
    try {
      const saved = saveActionPreferences(localStorage, verifiedCreatorProfile.id, actionPreferences.updatedAt, updated.value)
      if (!saved.ok) { setActionPreferences(saved.latest); toast('Preferences changed in another tab. The latest values were restored.'); return false }
      setActionPreferences(saved.value)
      toast('Notification preferences saved.')
      return true
    } catch { toast('Notification preferences could not be saved in this browser.'); return false }
  }
  const saveCreatorTimezone = (timezone: string) => {
    const updated = updateCreatorTimezone({ ownerId: verifiedCreatorProfile.id, actorId: verifiedCreatorProfile.id,
      current: demo.professional.availability, timezone })
    if (!updated.ok) { toast('Choose a supported timezone before saving.'); return false }
    if (updated.changed) updateProfessional(current => ({ ...current, availability: updated.value }))
    toast(updated.changed ? 'Timezone updated in your collaboration availability settings.' : 'Your timezone is already up to date.')
    return true
  }
  const collaborationApplicationIds = (professional: ProfessionalDemoState) => new Set(
    professional.deals.filter((deal) => !['Completed', 'Cancelled', 'Paid'].includes(deal.status))
      .map((deal) => deal.applicationId).filter((id): id is string => typeof id === 'string' && Boolean(id.trim())),
  )
  const openCampaignEditor = (campaign?: Campaign) => {
    if (!permit('FUN-025')) return 
    if (demo.role !== 'brand') { toast('Switch to the owning Brand workspace to manage this campaign.'); return }
    if (campaign && !campaignIsEditable(campaign, demo.brandName, demo.applications, collaborationApplicationIds(demo.professional))) {
      toast('This campaign has dependent applications or collaboration work and is locked for editing.')
      return
    }
    setEditingCampaign(campaign ?? null)
    setDialog('campaign')
  }
  const submitCampaign = (campaign: Campaign, mode: 'draft'|'publish'): boolean => {
    if (!permit('FUN-025')) return false
    if (demo.role !== 'brand') { toast('Switch to the owning Brand workspace before saving this campaign.'); return false }
    const today = kolkataToday()
    const now = new Date().toISOString()
    const dependencies = collaborationApplicationIds(demo.professional)
    const saved = access.operations.saveCampaign({ campaigns: demo.campaigns, campaign, requesterBrand: demo.brandName, today, now,
      applications: demo.applications, collaborationApplicationIds: dependencies })
    if (!saved.ok) {
      toast(saved.reason === 'dependencies-exist' ? 'This published campaign has applications or active collaboration work, so its requirements cannot be edited.'
        : saved.reason === 'invalid-owner' ? 'Only the owning Brand workspace can save this campaign.'
          : saved.reason === 'not-editable' ? 'Only drafts and dependency-free opportunities can be edited.'
            : saved.issues?.[0]?.message ?? 'Campaign details could not be saved. Review the fields and try again.')
      return false
    }
    let nextCampaigns = saved.campaigns
    let published = false
    if (mode === 'publish' && saved.campaign.status === 'Draft') {
      const result = transitionCampaign({ campaigns: nextCampaigns, campaignId: saved.campaign.id, requesterBrand: demo.brandName,
        nextStatus: 'Open', today, now, applications: demo.applications, collaborationApplicationIds: dependencies })
      if (!result.ok) {
        toast(result.issues?.[0]?.message ?? (result.reason === 'not-ready' ? 'Complete the required campaign details before publishing.' : 'This campaign is not ready to publish.'))
        return false
      }
      nextCampaigns = result.campaigns
      published = result.changed
    }
    setDemo((current) => access.fresh('FUN-025').allowed && current.campaigns === demo.campaigns ? { ...current, campaigns: nextCampaigns } : current)
    setEditingCampaign(null)
    setDialog(null)
    toast(published ? 'Campaign published to Creator opportunities.' : saved.campaign.status === 'Open' ? 'Campaign changes saved.' : 'Campaign draft saved. Review it again before publishing.')
    return true
  }
  const applyCampaign = (campaignId: string, proposedFee: number, creatorId = verifiedCreatorProfile.id): boolean => {
    if (!permit('FUN-009')) return false
    if (demo.role !== 'creator' || creatorId !== verifiedCreatorProfile.id) {
      toast('Switch back to the same creator workspace before submitting this application.')
      return false
    }
    const campaign = demo.campaigns.find((item) => item.id === campaignId)
    if (!campaign) { toast('This opportunity is no longer available. Refresh the list and review another listing.'); return false }
    const now = new Date().toISOString()
    if (!commercialAllowed('creator',creatorId,campaign.brand,campaign.ownerBrandId)) { toast('This opportunity is unavailable.'); return false }
    const attempt = addCreatorApplication({ campaigns: demo.campaigns, applications: demo.applications, campaignId, creator: verifiedCreatorProfile, proposedFee, today: kolkataToday(), submittedAt: now })
    if (attempt.status !== 'added') {
      const messages = {
        duplicate: 'You have already applied to this opportunity.',
        expired: 'This opportunity has expired.',
        'deadline-unverified': 'This opportunity’s deadline cannot be verified, so applications are paused.',
        unavailable: 'This opportunity is no longer open for applications.',
        'unknown-opportunity': 'This opportunity is no longer available. Refresh the list and review another listing.',
        'invalid-rate': 'Enter a valid proposed fee before submitting.',
      }
      toast(messages[attempt.status])
      return false
    }
    const key = `${creatorId}\u0000${campaignId}`
    if (pendingApplicationKeys.current.has(key)) {
      toast('You have already applied to this opportunity.')
      return false
    }
    pendingApplicationKeys.current.add(key)
    setDemo((current) => {
      if (current.role !== 'creator' || creatorId !== verifiedCreatorProfile.id) return current
      const listing=current.campaigns.find(row=>row.id===campaignId)
      if(!listing || !commercialAllowed('creator',creatorId,listing.brand,listing.ownerBrandId))return current
      const currentAttempt = addCreatorApplication({ campaigns: current.campaigns, applications: current.applications, campaignId, creator: verifiedCreatorProfile, proposedFee, today: kolkataToday(), submittedAt: now })
      return currentAttempt.status === 'added' ? { ...current, applications: currentAttempt.applications } : current
    })
    window.setTimeout(() => pendingApplicationKeys.current.delete(key), 2_000)
    toast(`Application sent to ${campaign.brand} in the shared demonstration workspace.`)
    return true
  }
  const changeCampaignStatus = (campaignId: string, status: Campaign['status']) => {
    if (!permit(status==='Completed'?'FUN-049':'FUN-025')) return
    if (demo.role !== 'brand') { toast('Only the owning Brand workspace can change campaign status.'); return }
    const now = new Date().toISOString()
    const apply = (state: DemoState) => {
      const campaign = state.campaigns.find(item => item.id === campaignId)
      const input = { campaigns: state.campaigns, campaignId, requesterBrand: state.brandName,
        today: localDateAt(now, campaign?.timezone ?? 'Asia/Kolkata') ?? kolkataToday(), now, applications: state.applications,
        collaborationApplicationIds: collaborationApplicationIds(state.professional) }
      return status === 'Completed' ? completeExecutionCampaign(input, state.professional.deals) : transitionCampaign({ ...input, nextStatus: status })
    }
    const result = apply(demo)
    if (!result.ok) {
      toast(result.reason === 'agreed-work-incomplete' ? 'Complete the agreed collaborations before closing this campaign.'
        : result.reason === 'invalid-owner' ? 'Only the owning Brand workspace can change campaign status.'
        : result.reason === 'dependencies-exist' ? 'Resolve the related application and collaboration work before this transition.'
          : result.reason === 'campaign-not-ended' ? 'A campaign can be completed after its end date.'
            : result.issues?.[0]?.message ?? 'That campaign status transition is not available.')
      return
    }
    if (result.changed) setDemo(current => {
      if (current.role !== 'brand' || current.brandName !== demo.brandName) return current
      const latest = current === demo ? result : apply(current)
      return latest.ok && latest.changed ? { ...current, campaigns: latest.campaigns } : current
    })
    toast(result.changed ? `Campaign moved to ${status}. Related application and collaboration records were retained.` : 'Campaign already has that status.')
  }
  const applyApplicationStatus = (current:DemoState,selected:Application,status:ApplicationStatus,at:string):DemoState => {
      const currentAccountId = current.role === 'brand' ? current.brandName : verifiedCreatorProfile.id
      const campaign = current.campaigns.find((item) => item.id === selected.campaignId)
      const applicationId=selected.id
      const includesDeliverable = ['Submitted', 'Revision requested', 'Approved', 'Published'].includes(status)
      const deliverableContentId = includesDeliverable ? selected.deliverableContentId ?? `campaign-content-${selected.id}` : selected.deliverableContentId
      const updatedApplication: Application = {
        ...recordApplicationStage(selected,status,at,current.role,campaign),
        deliverableContentId,
      }
      let professional = current.professional
      const dealStatus = dealStatusFromApplication[status]
      if (selected.creatorId === 'creator-owner' && dealStatus) {
        const existingDeal = current.professional.deals.find((deal) => deal.applicationId === selected.id)
        if (existingDeal || status !== 'Rejected') {
          const format = campaign?.requiredFormats?.join(' + ') ?? existingDeal?.format ?? ''
          const agreedAmount = existingDeal?.workflow?.negotiation?.agreement?.terms.amount
          const agreed = agreedAmount ? agreedAmount.minorUnits / 100 : existingDeal?.agreed ?? 0
          const negotiated = existingDeal?.negotiated ?? 0
          let nextDeal: CollaborationRecord = {
            id: existingDeal?.id ?? `deal-${selected.id}`,
            applicationId: selected.id,
            campaignId: selected.campaignId,
            title: existingDeal?.title ?? selected.campaign,
            description: existingDeal?.description ?? campaign?.description ?? '',
            brand: selected.brand,
            contact: existingDeal?.contact ?? 'Campaign contact',
            contactEmail: existingDeal?.contactEmail ?? '',
            category: campaign?.category ?? existingDeal?.category ?? 'Creator campaign',
            deliverables: existingDeal?.deliverables ?? (campaign?.deliverableCount && campaign.requiredFormats?.length ? `Proposed scope: ${campaign.deliverableCount} ${format} deliverable${campaign.deliverableCount === 1 ? '' : 's'} · confirmation pending` : ''),
            format,
            source: 'CCB India',
            status: dealStatus,
            proposed: selected.rate,
            negotiated,
            agreed,
            paid: existingDeal?.paid ?? 0,
            expenses: existingDeal?.expenses ?? 0,
            hours: existingDeal?.hours ?? 0,
            paymentTerms: existingDeal?.paymentTerms ?? 'To be agreed',
            startDate: existingDeal?.startDate ?? '',
            endDate: existingDeal?.endDate ?? '',
            draftDue: existingDeal?.draftDue ?? '',
            publishDue: existingDeal?.publishDue ?? '',
            reportingDue: existingDeal?.reportingDue ?? '',
            usageRights: existingDeal?.usageRights ?? 'To be agreed',
            exclusivity: existingDeal?.exclusivity ?? 'None',
            revisionLimit: existingDeal?.revisionLimit ?? 1,
            notes: existingDeal?.notes ?? 'Synchronized from the shared demo application. No legal agreement or payment is created.',
            creatorReported: false,
            workflow: existingDeal?.workflow ?? emptyWorkflow({ ownerCreatorId: selected.creatorId, sourceKind: 'internal', brandId: selected.brand, opportunityId: campaign?.id, provenance: 'accepted-application', at }),
          }
          if (status === 'In progress' && nextDeal.workflow?.negotiation?.agreement && nextDeal.workflow.lifecycle === 'awaiting-agreement') {
            const confirmed = transitionCollaboration(nextDeal, { role: 'creator', id: selected.creatorId }, 'confirmed', `b10-start:${selected.id}:${at}`, at, 'In progress')
            if (confirmed.ok) nextDeal = { ...confirmed.value, status: dealStatus ?? confirmed.value.status }
          }
          if (status === 'Rejected' && nextDeal.workflow && nextDeal.workflow.lifecycle !== 'cancelled' && nextDeal.workflow.lifecycle !== 'completed') {
            const cancelled = transitionCollaboration(nextDeal, { role: current.role, id: currentAccountId }, 'cancelled', `application:${selected.id}:${status}:${at}`, at)
            if (cancelled.ok) nextDeal = cancelled.value
          }
          const nextDeals = existingDeal
            ? current.professional.deals.map((deal) => deal.applicationId === selected.id ? nextDeal : deal)
            : [nextDeal, ...current.professional.deals]
          if (current.role === 'brand' && (status === 'Revision requested' || status === 'Approved') && nextDeal.workflow) {
            const reviewTargets = nextDeal.workflow.deliverables.filter((item) => item.state === 'submitted' || item.state === 'resubmitted')
            if (reviewTargets.length === 1) {
              const reviewed = reviewInternalDeliverable(nextDeal, { role: 'brand', id: selected.brand }, reviewTargets[0].id, status === 'Approved' ? 'approved' : 'changes-requested', `Recorded in the existing shared application review workflow: ${status}.`, `application-review:${selected.id}:${status}:${at}`, at)
              if (reviewed.ok) {
                nextDeal = reviewed.value
                const reviewIndex = nextDeals.findIndex((deal) => deal.id === nextDeal.id)
                if (reviewIndex >= 0) nextDeals[reviewIndex] = nextDeal
              }
            }
          }
          professional = {
            ...current.professional,
            deals: nextDeals,
          }
        }
      }
      let content = current.content
      if (selected.creatorId === 'creator-owner' && deliverableContentId && includesDeliverable) {
        const existingContent = current.content.find((item) => item.id === deliverableContentId)
        const format = campaign?.requiredFormats?.[0] ?? 'Reel'
        const approvalStatus = status === 'Submitted' ? 'Pending review' : status === 'Revision requested' ? 'Revision requested' : 'Approved'
        const approvalChanged = existingContent?.approvalStatus !== approvalStatus
        const deliverable: ContentItem = {
          id: deliverableContentId,
          applicationId: selected.id,
          campaignId: selected.campaignId,
          title: `${selected.campaign} · ${format} deliverable`,
          caption: existingContent?.caption ?? 'Simulated campaign deliverable. Media is not stored and no Instagram post was sent.',
          format,
          date: existingContent?.date ?? localDate(),
          status: status === 'Published' ? 'Published' : existingContent?.status ?? 'Draft',
          approvalStatus,
          approvalHistory: approvalChanged ? [...(existingContent?.approvalHistory ?? []), { status: approvalStatus, at, note: `Shared application workflow changed to ${status.toLowerCase()}.` }] : existingContent?.approvalHistory ?? [],
        }
        content = existingContent
          ? current.content.map((item) => item.id === deliverable.id ? deliverable : item)
          : [deliverable, ...current.content]
      }
      return {
        ...current,
        applications: current.applications.map((application) => application.id === applicationId ? updatedApplication : application),
        professional,
        content,
      }
  }
  const evaluateDecision = (state:DemoState,request:DecisionRequest) => {
    const day=kolkataToday()
    const reuse=day===portfolioDate && state.brandName===demo.brandName && state.portfolio===demo.portfolio &&
      state.studio===demo.studio && state.professional.deals===demo.professional.deals
    const published=reuse?brandPortfolio:relationshipPortfolio(network,{portfolio:state.portfolio,studio:state.studio,collaborations:state.professional.deals},new Date(day+'T00:00:00+05:30'))
    const directory=reuse?compareDirectory:comparisonDirectory(discoveryRows(state.brandName,network?.samples ?? [],published,portfolioOwner,day),portfolioOwner.id,published)
    const linkedApplicationIds=new Set(state.professional.deals.flatMap(deal=>deal.applicationId?[deal.applicationId]:[]))
    return validateDecision({brand:state.brandName,campaigns:state.campaigns,applications:state.applications,day,directory,published,linkedApplicationIds,preparedPool:reuse?reviewPool:undefined},request)
  }
  const decideApplications = (request:DecisionRequest,confirmed=false) => {
    if (!permit('FUN-026')) return {ok:false as const,message:'Selection unavailable.'}
    if(demo.role!=='brand')return {ok:false as const,message:'Switch to the owning Brand workspace.'}
    const decision=evaluateDecision(demo,request)
    if(decision.ok && request.next!=='Rejected' && decision.targets.some(a=>!commercialAllowed('brand',a.creatorId,demo.brandName)))return {ok:false as const,message:'This selection is unavailable.'}
    if(!decision.ok || !confirmed)return decision
    const at=new Date().toISOString()
    setDemo(current=>{
      if(current.role!=='brand'||current.brandName!==demo.brandName)return current
      const latest=evaluateDecision(current,request)
      if(!latest.ok || latest.basis!==decision.basis || request.next!=='Rejected' && latest.targets.some(a=>!commercialAllowed('brand',a.creatorId,current.brandName)))return current
      if(!latest.targets.length)return current
      const linked=request.next==='Accepted'?latest.targets.find(row=>row.creatorId===verifiedCreatorProfile.id):undefined
      const updated=linked?applyApplicationStatus(current,linked,request.next,at):current
      const others=linked?{...latest,targets:latest.targets.filter(row=>row.id!==linked.id)}:latest
      return {...updated,applications:applyReviewedDecision(updated.applications,others,request.next,at)}
    })
    toast(decision.targets.length?'Application decision recorded.':'These decisions were already recorded.')
    return decision
  }
  const changeApplicationStatus = (applicationId: string, status: ApplicationStatus) => {
    if (!releaseScope.instagramPublishing && status === 'Published') return
    if (!permit(demo.role==='brand'?'FUN-026':'FUN-009')) return 
    const selectedInView = demo.applications.find(application=>application.id===applicationId)
    if (demo.professional.deals.some(deal => deal.applicationId === applicationId && deal.workflow?.negotiation?.agreement)) {
      toast('Manage agreed work and reviews in Campaign execution.')
      return
    }
    if (selectedInView && ['Accepted','Negotiating','Shortlisted'].includes(status) && !commercialAllowed(demo.role,selectedInView.creatorId,selectedInView.brand)) {
      toast('This proposal is unavailable.')
      return
    }
    if (status === 'Agreement sent') {
      toast('B10 records agreed terms on the shared collaboration record. A separate agreement-sending stage is not available here.')
      return
    }
    if (status === 'In progress' && selectedInView?.status === 'Agreement sent') {
      const matching = demo.professional.deals.filter((deal) => deal.applicationId === selectedInView.id)
      if (matching.length !== 1 || !matching[0].workflow?.negotiation?.agreement) {
        toast('Execution cannot begin without the canonical mutually accepted B10 agreement snapshot.')
        return
      }
    }
    if(demo.role==='brand' && (status==='Accepted'||status==='Shortlisted'||status==='Rejected')){
      const campaign=demo.campaigns.find(row=>row.id===selectedInView?.campaignId)
      if(!campaign||!selectedInView){toast('The application is unavailable.');return}
      const request:DecisionRequest={campaignId:campaign.id,revision:reviewRevision(campaign),targets:[selectedInView],next:status}
      const decision=decideApplications(request)
      if(!decision.ok){toast(decision.message);return}
      if(!window.confirm(status==='Accepted'?'Select this applicant and record the decision? Commercial or booking confirmation may still be needed.':'Record this application decision?'))return
      decideApplications(request,true)
      return
    }
    const accountId = demo.role === 'brand' ? demo.brandName : verifiedCreatorProfile.id
    if (!selectedInView || !canAccountChangeApplication(demo.role, accountId, selectedInView, status)) {
      toast('That application stage is not available from this workspace.')
      return
    }
    const at = new Date().toISOString()
    setDemo((current) => {
      const selected = current.applications.find(application=>application.id===applicationId)
      const currentAccountId = current.role === 'brand' ? current.brandName : verifiedCreatorProfile.id
      if(!selected||!canAccountChangeApplication(current.role,currentAccountId,selected,status))return current
      return applyApplicationStatus(current,selected,status,at)
    })
    toast(status === 'Published' ? 'Publication simulated and added to creator history. No Instagram post was sent.' : `Application marked ${status.toLowerCase()}. The creator and brand workspaces share this lifecycle stage.`)
  }
  const inviteCreator = (creator: Pick<CreatorProfile, 'id' | 'name' | 'rate'>, campaignId?: string) => {
    if (!permit('FUN-026')) return 
    if (demo.role !== 'brand') { toast('Only the owning Brand can create a campaign invitation.'); return }
    const campaign = demo.campaigns.find((item) => item.brand === demo.brandName && (!campaignId || item.id === campaignId) && (item.status === 'Open' || item.status === 'Active'))
    if (!campaign) { toast('Choose one of your published campaigns before inviting a creator.'); return }
    const at = new Date().toISOString()
    if (!commercialAllowed('brand',creator.id,demo.brandName)) { toast('This creator is unavailable.'); return }
    let incompatibleRequirements = false
    let requirementsNeedConfirmation = false
    if (compareDirectory.has(creator.id)) {
      try {
        const pool = prepareDirectory(compareDirectory, brandPortfolio, portfolioDate)
        const match = assessCampaign(campaign, compareDirectory, pool, new Set([creator.id]), portfolioDate).matches.find((item) => item.id === creator.id)
        incompatibleRequirements = !!match && (match.group === 'excluded' || match.checks.some((check) => check.status === 'FAIL'))
        requirementsNeedConfirmation = !match || match.group === 'confirmation' || match.checks.some((check) => check.status === 'UNKNOWN')
      } catch { requirementsNeedConfirmation = true }
    } else requirementsNeedConfirmation = true
    const invitationOptions = { brandId: demo.brandName, campaign, creator, applications: demo.applications, applicationIndex: campaignApplicationIndex, now: at, expiresAt: new Date(Date.parse(at) + 7 * 24 * 60 * 60 * 1000).toISOString(), discoverable: compareDirectory.has(creator.id), incompatibleRequirements, requirementsNeedConfirmation }
    const result = createCampaignInvitation(invitationOptions)
    if (!result.ok) { toast(result.reason === 'relationship-already-exists' ? `${creator.name} already has a record for this campaign.` : 'The current campaign or creator is not eligible for an invitation.'); return }
    if (result.changed) setDemo((current) => {
      if (current.role !== 'brand' || current.brandName !== demo.brandName) return current
      const latestCampaign = current.campaigns.find((item) => item.id === campaign.id)
      if (!latestCampaign) return current
      if ((latestCampaign.revision ?? 1) !== (campaign.revision ?? 1) || (latestCampaign.requirementsRevision ?? 1) !== (campaign.requirementsRevision ?? 1)) return current
      if(!commercialAllowed('brand',creator.id,latestCampaign.brand,latestCampaign.ownerBrandId))return current
      const latest = createCampaignInvitation({ ...invitationOptions, brandId: current.brandName, campaign: latestCampaign, applications: current.applications, applicationIndex: current.applications === demo.applications ? campaignApplicationIndex : indexCampaignApplications(current.applications) })
      return latest.ok && latest.changed ? { ...current, applications: [latest.value, ...current.applications] } : current
    })
    toast(result.changed ? `Invitation to ${creator.name} saved for ${campaign.title}. It expires in seven days; no external message was sent.` : `An active invitation for ${creator.name} already exists.`)
  }

  const b10FailureCopy: Record<string, string> = {
    'negotiation-participant-required': 'This collaboration is not available to the current participant.',
    'stale-negotiation-revision': 'The negotiation changed. Reload the current offer and try again.',
    'campaign-requirements-unavailable': 'Add explicit deliverable requirements in B07 before negotiating.',
    'mandatory-deliverable-reduced': 'The proposal reduces a required campaign deliverable.',
    'mandatory-format-missing': 'The proposal is missing a required campaign format.',
    'mandatory-deadline-changed': 'The proposed delivery date conflicts with a mandatory campaign deadline.',
    'per-creator-cap-exceeded': 'The proposed amount exceeds the campaign per-creator cap.',
    'per-deliverable-cap-exceeded': 'A unit amount exceeds the campaign per-deliverable cap.',
    'campaign-currency-conflict': 'The offer currency does not match the campaign budget currency.',
    'budget-exceeded': 'This offer exceeds the remaining campaign budget. No commitment was created.',
    'campaign-budget-unavailable': 'Current campaign budget is unavailable, so agreement cannot be confirmed.',
    'invalid-existing-commitment': 'An existing campaign commitment is malformed, so the new agreement was not recorded.',
    'creator-capacity-confirmation-required': 'The Creator must explicitly confirm the proposed delivery dates.',
    'creator-requirement-confirmation-required': 'The Creator must explicitly review and confirm the unresolved campaign requirements.',
    'offer-expired': 'This offer has expired. Create a new offer version.',
    'terminal-negotiation': 'This negotiation is closed and cannot be reopened.',
    'agreed-terms-immutable': 'Agreed terms are immutable. An amendment workflow is not available in this demo.',
    'counterparty-response-required': 'The other participant must respond before you can submit a counteroffer.',
  }

  const submitB10Offer = (applicationId: string, terms: unknown, expectedRevision: number): boolean => {
    if (!permit(demo.role==='brand'?'FUN-026':'FUN-009')) return false
    const now = new Date().toISOString()
    const operationId = `b10-offer:${crypto.randomUUID()}`
    const actor = { role: demo.role, id: demo.role === 'brand' ? demo.brandName : verifiedCreatorProfile.id } as const
    const application = campaignApplicationIndex.byId.get(applicationId) ?? undefined
    const match = applicationRecordIndex.get(applicationId)
    const matches = match ? [match] : []
    const campaignMatches = demo.campaigns.filter((item) => item.id === application?.campaignId)
    if (!application || matches.length !== 1 || campaignMatches.length !== 1) { toast('The invitation, campaign or canonical C13 record is unavailable or ambiguous.'); return false }
    if (!commercialAllowed(demo.role,application.creatorId,campaignMatches[0].brand)) { toast('This proposal is unavailable.'); return false }
    const check = submitOffer({ record: matches[0], application, campaign: campaignMatches[0], actor, expectedRevision, operationId, offerId: `offer-${crypto.randomUUID()}`, terms, now })
    if (!check.ok) { toast(b10FailureCopy[check.reason] ?? 'The offer could not be saved. Review the current participants, campaign and terms.'); return false }
    if (!check.changed) { toast('This offer action was already recorded.'); return false }
    setDemo((current) => {
      if (current.role !== actor.role || (actor.role === 'brand' && current.brandName !== actor.id)) return current
      const currentIndex = current.applications === demo.applications ? campaignApplicationIndex : indexCampaignApplications(current.applications)
      const currentApp = currentIndex.byId.get(applicationId) ?? undefined
      const currentCampaign = current.campaigns.find((item) => item.id === currentApp?.campaignId)
      const currentRecordIndex = current.professional.deals === demo.professional.deals ? applicationRecordIndex : indexRecordsByApplication(current.professional.deals)
      const currentMatch = currentRecordIndex.get(applicationId)
      const currentMatches = currentMatch ? [currentMatch] : []
      if (!currentApp || !currentCampaign || currentMatches.length !== 1 || !commercialAllowed(current.role,currentApp.creatorId,currentCampaign.brand,currentCampaign.ownerBrandId)) return current
      const latest = submitOffer({ record: currentMatches[0], application: currentApp, campaign: currentCampaign, actor, expectedRevision, operationId, offerId: check.value.workflow!.negotiation!.offers.at(-1)!.id, terms, now })
      if (!latest.ok || !latest.changed) return current
      const updatedApplication = currentApp.status === 'Accepted'
        ? recordApplicationStage(currentApp, 'Negotiating', now, actor.role, currentCampaign)
        : currentApp
      return { ...current, applications: current.applications.map((item) => item.id === applicationId ? updatedApplication : item), professional: { ...current.professional, deals: current.professional.deals.map((item) => item.id === latest.value.id ? latest.value : item) } }
    })
    toast(`Offer version ${check.value.workflow?.negotiation?.offers.at(-1)?.version ?? ''} saved. It is a proposal until both participants accept the same current version.`)
    return true
  }

  const acceptB10Offer = (applicationId: string, expectedRevision: number, availabilityConfirmed: boolean, requirementsConfirmed: boolean) => {
    if (!permit(demo.role==='brand'?'FUN-026':'FUN-009')) return false
    const now = new Date().toISOString()
    const operationId = `b10-accept:${crypto.randomUUID()}`
    const actor = { role: demo.role, id: demo.role === 'brand' ? demo.brandName : verifiedCreatorProfile.id } as const
    const application = campaignApplicationIndex.byId.get(applicationId) ?? undefined
    const match = applicationRecordIndex.get(applicationId)
    const matches = match ? [match] : []
    const campaignMatches = demo.campaigns.filter((item) => item.id === application?.campaignId)
    if (!application || matches.length !== 1 || campaignMatches.length !== 1) { toast('The negotiation context is unavailable or ambiguous.'); return }
    if (!commercialAllowed(demo.role,application.creatorId,campaignMatches[0].brand)) { toast('This proposal is unavailable.'); return }
    const check = acceptCurrentOffer({ record: matches[0], application, campaign: campaignMatches[0], records: demo.professional.deals, recordsByCampaign: recordsByCampaign, actor, expectedRevision, operationId, now, creatorAvailabilityConfirmed: availabilityConfirmed, creatorRequirementsConfirmed: requirementsConfirmed })
    if (!check.ok) {
      if (check.reason === 'budget-exceeded') {
        const currentOffer = matches[0].workflow?.negotiation?.offers.at(-1)
        const assessment = currentOffer && campaignCommitmentAssessment({ campaign: campaignMatches[0], terms: currentOffer.terms, records: demo.professional.deals, recordsByCampaign, currentApplicationId: application.id })
        toast(assessment?.remainingMinorUnits !== null && assessment?.remainingMinorUnits !== undefined && currentOffer
          ? `This offer needs ${formatCampaignMoney(currentOffer.terms.amount)} but ${formatCampaignMoney({ currency: currentOffer.terms.currency, minorUnits: assessment.remainingMinorUnits })} remains in this campaign budget. No acceptance or agreement was recorded.`
          : 'The proposed terms exceed the available campaign budget. No acceptance or agreement was recorded.')
      } else toast(b10FailureCopy[check.reason] ?? 'The current offer could not be accepted. Check its revision and campaign context.')
      return
    }
    if (!check.changed) { toast(check.value.workflow?.negotiation?.agreement ? 'These terms are already mutually agreed.' : 'This acceptance was already recorded.'); return }
    const currentOffer = matches[0].workflow?.negotiation?.offers.at(-1)
    if (currentOffer && !window.confirm(`Accept current offer revision ${currentOffer.version} for ${formatCampaignMoney(currentOffer.terms.amount)}? This records your explicit demo acceptance. If both participants accept this same version and all validations pass, agreed demo terms are recorded. No legal signature or payment is created.`)) return
    setDemo((current) => {
      if (current.role !== actor.role || (actor.role === 'brand' && current.brandName !== actor.id)) return current
      const currentIndex = current.applications === demo.applications ? campaignApplicationIndex : indexCampaignApplications(current.applications)
      const currentApp = currentIndex.byId.get(applicationId) ?? undefined
      const currentCampaign = current.campaigns.find((item) => item.id === currentApp?.campaignId)
      const currentRecordIndex = current.professional.deals === demo.professional.deals ? applicationRecordIndex : indexRecordsByApplication(current.professional.deals)
      const currentMatch = currentRecordIndex.get(applicationId)
      const currentMatches = currentMatch ? [currentMatch] : []
      if (!currentApp || !currentCampaign || currentMatches.length !== 1 || !commercialAllowed(current.role,currentApp.creatorId,currentCampaign.brand,currentCampaign.ownerBrandId)) return current
       const latestRecordsByCampaign = current.professional.deals === demo.professional.deals ? recordsByCampaign : indexCampaignRecords(current.professional.deals)
       const latest = acceptCurrentOffer({ record: currentMatches[0], application: currentApp, campaign: currentCampaign, records: current.professional.deals, recordsByCampaign: latestRecordsByCampaign, actor, expectedRevision, operationId, now, creatorAvailabilityConfirmed: availabilityConfirmed, creatorRequirementsConfirmed: requirementsConfirmed })
      if (!latest.ok || !latest.changed) return current
      return { ...current, professional: { ...current.professional, deals: current.professional.deals.map((item) => item.id === latest.value.id ? latest.value : item) } }
    })
    toast(check.value.workflow?.negotiation?.agreement ? 'Both participants accepted the same current offer. Agreed demo terms were recorded; no legal signature or payment was created.' : 'Your acceptance of this exact offer revision was recorded. The other participant must also accept it.')
  }

  const actOnExecution = (id: string, revision: number, action: ExecutionAction) => {
    if (!permit('FUN-049')) return false
    const actor = { role: demo.role, id: demo.role === 'brand' ? demo.brandName : verifiedCreatorProfile.id }
    const request = { revision, operationId: `b11:${crypto.randomUUID()}`, now: new Date().toISOString() }
    const context = executionContext(executionIndex, id, actor)
    const result = context ? applyExecution(context, action, request) : { ok: false as const, reason: 'agreement-unavailable' }
    if (!result.ok) {
      const messages: Record<string, string> = {
        'stale-execution': 'The collaboration changed. Review the current version and try again.',
        'stale-submission': 'The submission changed. Open the current version before reviewing.',
        'invalid-content-url': 'Use a public HTTPS reference without credentials, query parameters or a fragment.',
        'feedback-required': 'Enter feedback for the Creator before requesting a revision.',
        'revision-unavailable': 'No agreed revision rounds remain.',
        'reference-already-assigned': 'This reference is already assigned to another deliverable.',
        'unchanged-submission': 'Change the reference or description before resubmitting.',
        'delivery-incomplete': 'Resolve the remaining deliverables and dependencies first.',
      }
      toast(messages[result.reason] ?? 'This action is unavailable. Check the agreement and current deliverable state.')
      return false
    }
    const prompt = action.kind === 'review' ? action.decision === 'approved' ? 'Approve the current submission?' : 'Request a revision and use one agreed revision round?'
      : action.kind === 'finish' ? 'Mark this collaboration complete?'
        : action.kind === 'publication' ? 'Record this public link as creator-reported publication?' : null
    if (prompt && !window.confirm(prompt)) return false
    setActionNow(request.now)
    setDemo(current => {
      if (current.role !== actor.role || current.role === 'brand' && current.brandName !== actor.id) return current
      const unchanged = current.professional.deals === demo.professional.deals && current.applications === demo.applications && current.campaigns === demo.campaigns
      const latest = unchanged ? context : executionContext(indexExecution(current.campaigns, current.applications, current.professional.deals), id, actor)
      const update = unchanged ? result : latest && applyExecution(latest, action, request)
      if (!update?.ok || update.value.record === latest?.record) return current
      return { ...current, applications: current.applications.map(item => item.id === update.value.application.id ? update.value.application : item),
        professional: { ...current.professional, deals: current.professional.deals.map(item => item.id === id ? update.value.record : item) } }
    })
    toast(action.kind === 'review' ? action.decision === 'approved' ? 'Current submission approved.' : 'Revision requested for the current submission.'
      : action.kind === 'finish' ? 'Collaboration completed.' : action.kind === 'publication' ? 'Creator-reported publication reference recorded.'
        : action.kind === 'submit' ? 'Submission recorded.' : action.kind === 'start' ? 'Execution started.' : 'Delivery confirmed.')
    return true
  }

  const declineB10Negotiation = (applicationId: string, expectedRevision: number) => {
    const now = new Date().toISOString()
    const operationId = `b10-decline:${crypto.randomUUID()}`
    const actor = { role: demo.role, id: demo.role === 'brand' ? demo.brandName : verifiedCreatorProfile.id } as const
    const application = demo.applications.find((item) => item.id === applicationId)
    const record = demo.professional.deals.find((item) => item.applicationId === applicationId)
    const campaign = demo.campaigns.find((item) => item.id === application?.campaignId)
    if (!application || !record || !campaign) { toast('The negotiation is unavailable.'); return }
    const check = declineNegotiation({ record, application, campaign, actor, expectedRevision, operationId, now })
    if (!check.ok) { toast(b10FailureCopy[check.reason] ?? 'The negotiation could not be declined.'); return }
    if (!check.changed) return
    setDemo((current) => ({ ...current, professional: { ...current.professional, deals: current.professional.deals.map((item) => item.id === check.value.id ? check.value : item) } }))
    toast('Negotiation declined. Its offers and decisions remain in the historical record.')
  }

  const respondB10Invitation = (applicationId: string, decision: 'accept' | 'decline') => {
    if (demo.role !== 'creator') { toast('Only the invited Creator can respond to an invitation.'); return }
    const now = new Date().toISOString()
    const selected = campaignApplicationIndex.byId.get(applicationId) ?? undefined
    const campaign = demo.campaigns.find((item) => item.id === selected?.campaignId)
    if (!selected || !campaign) { toast('The invitation or campaign is unavailable.'); return }
    const actor = { role: 'creator' as const, id: verifiedCreatorProfile.id }
    if (decision==='accept' && !commercialAllowed('creator',selected.creatorId,campaign.brand)) { toast('This invitation is unavailable.'); return }
    const result = respondToInvitation({ application: selected, applications: demo.applications, applicationIndex: campaignApplicationIndex, campaign, actor, decision, now, expectedCampaignRevision: campaign.revision ?? 1, expectedRequirementsRevision: campaign.requirementsRevision ?? 1 })
    if (!result.ok) { toast(result.reason === 'invitation-expired' ? 'This invitation expired and cannot be accepted.' : result.reason === 'campaign-slots-full' ? 'The campaign has no remaining creator slots. This invitation cannot reserve a place.' : 'The invitation is no longer current for this Creator.'); return }
    if (!result.changed) { toast('This invitation response is already recorded.'); return }
    if (!window.confirm(decision === 'accept' ? `Accept the invitation to ${selected.campaign}? This begins negotiation only. No rate or collaboration terms are accepted.` : `Decline the invitation to ${selected.campaign}? The decision will remain in the relationship history.`)) return
    setDemo((current) => {
      if (current.role !== 'creator') return current
      const currentIndex = current.applications === demo.applications ? campaignApplicationIndex : indexCampaignApplications(current.applications)
      const currentApplication = currentIndex.byId.get(applicationId) ?? undefined
      const currentCampaign = current.campaigns.find((item) => item.id === currentApplication?.campaignId)
      if (!currentApplication || !currentCampaign) return current
      if(decision==='accept' && !commercialAllowed('creator',currentApplication.creatorId,currentCampaign.brand,currentCampaign.ownerBrandId))return current
       const latest = respondToInvitation({ application: currentApplication, applications: current.applications, applicationIndex: currentIndex, campaign: currentCampaign, actor, decision, now, expectedCampaignRevision: currentCampaign.revision ?? 1, expectedRequirementsRevision: currentCampaign.requirementsRevision ?? 1 })
      if (!latest.ok || !latest.changed) return current
      const base = { ...currentApplication, invitation: latest.value.invitation }
      const applied = applyApplicationStatus(current, base, latest.value.status, now)
      const lastEvent = latest.value.stageHistory?.at(-1)
      return { ...applied, applications: applied.applications.map((item) => item.id === applicationId ? { ...item, invitation: latest.value.invitation, stageHistory: item.stageHistory?.map((event, index, values) => index === values.length - 1 && lastEvent ? { ...event, note: lastEvent.note } : event) } : item) }
    })
    toast(decision === 'accept' ? 'Invitation accepted. Commercial terms remain unconfirmed.' : 'Invitation declined. The relationship history is retained.')
  }

  const withdrawB10Invitation = (applicationId: string) => {
    if (demo.role !== 'brand') { toast('Only the owning Brand can withdraw this invitation.'); return }
    const now = new Date().toISOString()
    const application = demo.applications.find((item) => item.id === applicationId)
    const campaign = demo.campaigns.find((item) => item.id === application?.campaignId)
    if (!application || !campaign) { toast('The invitation or campaign is unavailable.'); return }
    const actor = { role: 'brand' as const, id: demo.brandName }
    const check = withdrawCampaignInvitation({ application, campaign, actor, now, expectedCampaignRevision: campaign.revision ?? 1, expectedRequirementsRevision: campaign.requirementsRevision ?? 1 })
    if (!check.ok) { toast(check.reason === 'invitation-expired' ? 'This invitation has expired and cannot be withdrawn as pending.' : 'This invitation is no longer current for this Brand.'); return }
    if (!check.changed) { toast('This invitation was already withdrawn.'); return }
    setDemo((current) => {
      if (current.role !== 'brand' || current.brandName !== actor.id) return current
      const latestApplication = current.applications.find((item) => item.id === applicationId)
      const latestCampaign = current.campaigns.find((item) => item.id === latestApplication?.campaignId)
      if (!latestApplication || !latestCampaign) return current
      const latest = withdrawCampaignInvitation({ application: latestApplication, campaign: latestCampaign, actor, now, expectedCampaignRevision: latestCampaign.revision ?? 1, expectedRequirementsRevision: latestCampaign.requirementsRevision ?? 1 })
      return latest.ok && latest.changed ? { ...current, applications: current.applications.map((item) => item.id === applicationId ? latest.value : item) } : current
    })
    toast('Pending invitation withdrawn. No external message was sent.')
  }
  const saveCreator = (creatorId: string) => {
    if (!permit('FUN-023')) return 
    if (demo.role !== 'brand') return
    const creator = creators.find((item) => item.id === creatorId)
    const currentSaved = demo.savedCreatorsByBrand?.[demo.brandName] ?? []
    const result = saveGeneralCreator(currentSaved, creatorId, demo.brandName, compareDirectory)
    if (result.status !== 'applied' || result.added === 0) return
    const ownerBrand = demo.brandName
    setDemo((current) => {
      if (current.role !== 'brand' || current.brandName !== ownerBrand) return current
      const savedByBrand = current.savedCreatorsByBrand ?? initialState.savedCreatorsByBrand
      const latest = saveGeneralCreator(savedByBrand[current.brandName] ?? [], creatorId, current.brandName, compareDirectory)
      if (latest.status !== 'applied' || latest.added === 0) return current
      return { ...current, savedCreatorsByBrand: { ...savedByBrand, [current.brandName]: latest.creatorIds } }
    })
    toast(`${creator?.name ?? 'Creator'} saved to your shortlist.`)
  }
  const removeSavedCreators = (creatorIds: string[]) => {
    if (!permit('FUN-023')) return false
    if (demo.role !== 'brand') return false
    const ownerBrand = demo.brandName
    const currentSaved = demo.savedCreatorsByBrand?.[ownerBrand] ?? []
    const result = removeGeneralCreators(currentSaved, creatorIds, ownerBrand)
    if (result === null) return false
    setDemo((current) => {
      if (current.role !== 'brand' || current.brandName !== ownerBrand) return current
      const savedByBrand = current.savedCreatorsByBrand ?? initialState.savedCreatorsByBrand
      const latest = removeGeneralCreators(savedByBrand[current.brandName] ?? [], creatorIds, current.brandName)
      if (latest === null) return current
      return { ...current, savedCreatorsByBrand: { ...savedByBrand, [current.brandName]: latest } }
    })
    return true
  }
  const createBrandShortlist = (name:string,campaignId:string|null) => {
    if (!permit('FUN-023')) return false
    if (demo.role!=='brand') return false
    const current=demo.shortlistsByBrand?.[demo.brandName] ?? []
    const created=createShortlist({brand:demo.brandName,name,campaignId,campaigns:demo.campaigns,current})
    if (!created) return false
    setDemo(state=>state.role==='brand' && state.brandName===demo.brandName
      ? {...state,shortlistsByBrand:{...state.shortlistsByBrand,[state.brandName]:[...(state.shortlistsByBrand[state.brandName]??[]),created]}} : state)
    return true
  }
  const updateBrandShortlist = (shortlistId:string,creatorIds:string[],operation:'add'|'remove') => {
    if (!permit('FUN-023')) return false
    if (demo.role!=='brand') return false
    const lists=demo.shortlistsByBrand?.[demo.brandName] ?? []
    const list=lists.find(item=>item.id===shortlistId)
    if (!list) return false
    if (operation==='add') {
      const outcome=addToShortlist(list,creatorIds,demo.brandName,lists,compareDirectory,demo.campaigns)
      if (outcome.status!=='applied') return false
      setDemo(state=>{
        if(state.role!=='brand'||state.brandName!==demo.brandName)return state
        const currentLists=state.shortlistsByBrand?.[state.brandName]??[]
        const currentList=currentLists.find(item=>item.id===shortlistId)
        if(!currentList)return state
        const current=addToShortlist(currentList,creatorIds,state.brandName,currentLists,compareDirectory,state.campaigns)
        if(current.status!=='applied')return state
        return {...state,shortlistsByBrand:{...state.shortlistsByBrand,[state.brandName]:currentLists.map(item=>item.id===shortlistId?{...item,creatorIds:current.creatorIds}:item)}}
      })
      return outcome.added
    }
    const remaining=removeFromShortlist(list,creatorIds,demo.brandName,lists)
    if (!remaining) return false
    setDemo(state=>{
      if(state.role!=='brand'||state.brandName!==demo.brandName)return state
      const currentLists=state.shortlistsByBrand?.[state.brandName]??[]
      const currentList=currentLists.find(item=>item.id===shortlistId)
      if(!currentList)return state
      const current=removeFromShortlist(currentList,creatorIds,state.brandName,currentLists)
      if(!current)return state
      return {...state,shortlistsByBrand:{...state.shortlistsByBrand,[state.brandName]:currentLists.map(item=>item.id===shortlistId?{...item,creatorIds:current}:item)}}
    })
    return true
  }
  const deleteBrandShortlist = (shortlistId:string) => {
    if (!permit('FUN-023')) return false
    if (demo.role!=='brand') return false
    const lists=demo.shortlistsByBrand?.[demo.brandName] ?? []
    if (!deleteShortlist(lists,shortlistId,demo.brandName)) return false
    setDemo(state=>{
      if(state.role!=='brand'||state.brandName!==demo.brandName)return state
      const currentLists=state.shortlistsByBrand?.[state.brandName]??[]
      const current=deleteShortlist(currentLists,shortlistId,state.brandName)
      return current ? {...state,shortlistsByBrand:{...state.shortlistsByBrand,[state.brandName]:current}} : state
    })
    return true
  }
  const toggleCompare = (creatorId: string, replace?: string) => {
    if (!permit('FUN-023')) return 
    if (demo.role !== 'brand' || !compareDirectory.has(creatorId)) return
    if (!replace && !comparedCreatorIds.includes(creatorId) && comparedCreatorIds.length >= comparisonLimit) {
      toast('Compare up to four creators at a time. Remove one to add another.')
      return
    }
    setDemo(current => {
      if (current.role !== 'brand' || current.brandName !== demo.brandName) return current
      const byBrand = current.comparedCreatorIdsByBrand
      const next = changeComparison(byBrand[current.brandName],compareDirectory,creatorId,replace)
      return { ...current, comparedCreatorIdsByBrand:{...byBrand,[current.brandName]:next} }
    })
  }
  const compareSelected = (creatorIds:string[], keepExisting=false) => {
    if (!permit('FUN-023')) return false
    if(demo.role!=='brand')return false
    const ids=[...new Set(creatorIds)]
    if(ids.some(id=>!compareDirectory.has(id))||new Set([...comparedCreatorIds,...ids]).size>comparisonLimit)return false
    setDemo(state=>{
      if(state.role!=='brand'||state.brandName!==demo.brandName)return state
      let selected=state.comparedCreatorIdsByBrand[state.brandName]
      for(const id of ids) if(!keepExisting||!comparisonIds(selected,compareDirectory).includes(id))selected=changeComparison(selected,compareDirectory,id)
      return {...state,comparedCreatorIdsByBrand:{...state.comparedCreatorIdsByBrand,[state.brandName]:selected}}
    })
    return true
  }
  const resetDemo = () => {
    if(isAgent){toast('Workspace-wide reset is unavailable for Agencies.');return}
    if (!window.confirm('Reset demo campaigns, applications, content, portfolio and saved creators to the original sample state?')) return
    try { localStorage.setItem(PORTFOLIO_STORAGE_KEY, JSON.stringify(initialPortfolio)) }
    catch { toast('Browser storage is unavailable. The demo could not be reset.'); return }
    setDemo({ ...initialState, role: demo.role, brandName: demo.brandName })
    localStorage.removeItem(PORTFOLIO_ENQUIRIES_KEY)
    window.dispatchEvent(new Event('ccb:portfolio-enquiry'))
    toast('Demo data reset to its original sample state.')
  }
  const sendCopilot = (question = copilotQuestion) => {
    if (!permit('SH-COPILOT')) return
    const text = question.trim()
    if (!text) return
    setCopilotMessages((current) => [...current, { role: 'user', text }, { role: 'assistant', text: isAgent ? 'Open Discover Creators for eligible professional profiles, or Connections to find Brands and Creators. Campaign Analytics and Applications show records for your Agency workspace.' : demo.role==='creator' && !(['FUN-003','FUN-005','FUN-002','FUN-004','CR04'] as const).every(id=>access.fresh(id).allowed) ? 'Open an available workspace feature for current information.' : getAssistantResponse(text, page, demo.role) }])
    setCopilotQuestion('')
  }
  const subscriptionStamp=[access.scope.principal.actor,access.scope.principal.owner.id,access.scope.state?.revision,access.feature('FUN-017').reason,access.feature('FUN-025').reason].join('|')
  useEffect(()=>{setDialog(null);setCopilotMessages([]);setPlanningReference(null)},[subscriptionStamp])
  const pageLabel = useMemo(() => page === 'Overview' ? demo.role === 'creator' ? 'Performance Overview' : `${demo.brandName} overview` : page, [demo.brandName, demo.role, page])
  const copilotSuggestions = demo.role === 'creator'
    ? ['Where is my reached audience located?', 'Which content performs best?', 'When should I post?', 'Suggest a hook for my next Reel']
    : ['Find finance creators in Hyderabad', 'What attribution data is available?', 'Compare campaign costs', 'Explain my creator match score']

  useEffect(() => {
    if (demo.role !== 'brand') return
    let timer: number
    const refresh = () => {
      setPortfolioDate(portfolioDay())
      window.clearTimeout(timer)
      timer = window.setTimeout(refresh, nextPortfolioDayMs())
    }
    refresh()
    window.addEventListener('focus', refresh)
    return () => { window.clearTimeout(timer); window.removeEventListener('focus', refresh) }
  }, [demo.role])
  const portfolioInput = useMemo(() => ({ portfolio: demo.portfolio, studio: demo.studio, collaborations: demo.professional.deals }),
    [demo.portfolio, demo.studio, demo.professional.deals])
  const brandPortfolio = useMemo(() => demo.role === 'brand' ? relationshipPortfolio(network, portfolioInput,
    new Date(portfolioDate + 'T00:00:00+05:30')) : null, [network, demo.role, portfolioInput, portfolioDate])
  const compareDirectory = useMemo(() => comparisonDirectory(
    demo.role === 'brand' ? discoveryRows(demo.brandName,network?.samples ?? [],brandPortfolio,portfolioOwner,portfolioDate) : [],
    portfolioOwner.id,brandPortfolio,
  ),[network,demo.role,demo.brandName,brandPortfolio,portfolioDate])
  const savedCreatorIds=useMemo(()=>resolveMemberships(demo.savedCreatorsByBrand?.[demo.brandName],compareDirectory),[demo.savedCreatorsByBrand,demo.brandName,compareDirectory])
  const brandShortlists=useMemo(()=>(demo.shortlistsByBrand?.[demo.brandName]??[]).map(list=>({...list,creatorIds:resolveMemberships(list.creatorIds,compareDirectory)})),[demo.shortlistsByBrand,demo.brandName,compareDirectory])
  const needsReviewPool=access.feature('FUN-026').allowed && demo.role==='brand' && page==='Applications'
  const reviewPool=useMemo(()=>needsReviewPool?prepareDirectory(compareDirectory,brandPortfolio,portfolioDate):undefined,[needsReviewPool,compareDirectory,brandPortfolio,portfolioDate])
  const agentCampaignIds=useMemo(()=>new Set(isAgent?demo.campaigns.filter(c=>c.ownerBrandId===agentOrg && c.brand===agentName).map(c=>c.id):[]),[isAgent,demo.campaigns])
  const visibleApplications=useMemo(()=>demo.role==='creator'
    ?creatorApplicationView(demo.applications,verifiedCreatorProfile.id):isAgent?demo.applications.filter(a=>agentCampaignIds.has(a.campaignId)):demo.applications,[demo.role,demo.applications,agentCampaignIds,isAgent])
  const opportunityCampaigns = useMemo(()=>demo.role==='creator'?demo.campaigns.filter(c=>{
    const org=organizationForWorkspace(c.brand)
    return !org || network?.inspect(org).initiateCommercial
  }):isAgent?demo.campaigns.filter(c=>c.ownerBrandId===agentOrg&&c.brand===agentName):demo.campaigns,[network,demo.role,demo.campaigns,isAgent])
  const executionPage = page === 'Collaborations' || demo.role === 'brand' && page === 'Content Approvals'
  const executionIndex = useMemo(() => indexExecution(demo.campaigns, demo.applications, demo.professional.deals),
    [demo.campaigns, demo.applications, demo.professional.deals])
  const paymentCandidates=useMemo(()=>{
    if(demo.role!=='brand'||page!=='Campaign Payments')return []
    return demo.professional.deals.flatMap(record=>{
      if(record.brand!==demo.brandName||!record.workflow?.negotiation?.agreement)return []
      const context=executionContext(executionIndex,record.id,{role:'brand',id:demo.brandName})
      const commitment=context&&obligationFor(context)
      return commitment?[commitment]:[]
    })
  },[demo.role,demo.brandName,demo.professional.deals,executionIndex,page])
  const executionViews = useMemo(() => {
    if (!executionPage) return []
    const actor = { role: demo.role, id: demo.role === 'brand' ? demo.brandName : verifiedCreatorProfile.id }
    return [...executionIndex.records.values()].flatMap(record => {
      if (!record?.workflow?.negotiation?.agreement) return []
      const context = executionContext(executionIndex, record.id, actor)
      const view = context && projectExecution(context, actionNow)
      return view ? [view] : []
    })
  }, [executionPage, executionIndex, demo.role, demo.brandName, actionNow])
  const negotiationRecords=useMemo(()=>demo.professional.deals.flatMap(record=>{
    const projection=projectNegotiationRecord(record,demo.role,demo.role==='brand'?demo.brandName:verifiedCreatorProfile.id)
    return projection?[projection]:[]
  }),[demo.brandName,demo.professional.deals,demo.role])
  const campaignApplicationIndex = useMemo(() => indexCampaignApplications(demo.applications), [demo.applications])
  const applicationRecordIndex = useMemo(() => indexRecordsByApplication(demo.professional.deals), [demo.professional.deals])
  const recordsByCampaign = useMemo(() => indexCampaignRecords(demo.professional.deals), [demo.professional.deals])
  const storedCompareIds = Object.hasOwn(demo.comparedCreatorIdsByBrand,demo.brandName) ? demo.comparedCreatorIdsByBrand[demo.brandName] : undefined
  const comparedCreatorIds = useMemo(() => comparisonIds(storedCompareIds,compareDirectory),[storedCompareIds,compareDirectory])
  useEffect(()=>{
    if (!ready || !network || network.index.forParticipant(network.actor.side,network.actor.participant).some(r=>r.brandBlock||r.creatorBlock) || demo.role!=='brand') return
    const saved=resolveMemberships(demo.savedCreatorsByBrand?.[demo.brandName],compareDirectory)
    const lists=demo.shortlistsByBrand?.[demo.brandName] ?? []
    const nextLists=lists.map(list=>({...list,creatorIds:resolveMemberships(list.creatorIds,compareDirectory)}))
    if (saved.length===(demo.savedCreatorsByBrand?.[demo.brandName]??[]).length
      && lists.every((list,index)=>nextLists[index].creatorIds.length===list.creatorIds.length)) return
    setDemo(state=>state.role==='brand' && state.brandName===demo.brandName ? {
      ...state,
      savedCreatorsByBrand:{...state.savedCreatorsByBrand,[state.brandName]:saved},
      shortlistsByBrand:{...state.shortlistsByBrand,[state.brandName]:nextLists},
    } : state)
  },[ready,demo.role,demo.brandName,demo.savedCreatorsByBrand,demo.shortlistsByBrand,compareDirectory])
  useEffect(() => {
    if (!ready || !network || network.index.forParticipant(network.actor.side,network.actor.participant).some(r=>r.brandBlock||r.creatorBlock) || demo.role !== 'brand' || storedCompareIds===undefined ||
        Array.isArray(storedCompareIds) && storedCompareIds.length===comparedCreatorIds.length &&
        storedCompareIds.every((id,index)=>id===comparedCreatorIds[index])) return
    setDemo(current => current.role==='brand' && current.brandName===demo.brandName && current.comparedCreatorIdsByBrand[current.brandName]===storedCompareIds
      ? {...current,comparedCreatorIdsByBrand:{...current.comparedCreatorIdsByBrand,[current.brandName]:comparedCreatorIds}} : current)
  },[ready,demo.role,demo.brandName,storedCompareIds,comparedCreatorIds])
  const evaluationDeliveries = useMemo(() => {
    if (!access.feature('B05').allowed || demo.role !== 'brand' || page !== 'Creator Evaluation') return new Map()
    const records = ownedEvaluationRecords({brandId:demo.brandName, asOfDate:portfolioDate, campaigns:demo.campaigns,
      applications:demo.applications, collaborations:demo.professional.deals})
    return indexDeliveries(records,demo.brandName,portfolioDate)
  },[access,demo.role,page,demo.brandName,demo.campaigns,demo.applications,demo.professional.deals,portfolioDate])
  const brandDashboard = useMemo(() => access.feature('B01').allowed && demo.role === 'brand' ? projectBrandDashboard({
    brandId: demo.brandName,
    asOfDate: portfolioDate,
    campaigns: demo.campaigns,
    applications: demo.applications,
    collaborations: demo.professional.deals,
    savedCreatorIds: !access.feature('FUN-023').allowed?[]:brandDashboardShortlistIds(demo.brandName, demo.savedCreatorsByBrand?.[demo.brandName] ?? [], brandShortlists),
    knownCreatorIds: [...compareDirectory.keys()],
  }) : null, [access, compareDirectory, brandShortlists, demo.applications, demo.brandName, demo.campaigns, demo.professional.deals, demo.role, demo.savedCreatorsByBrand, portfolioDate])
  const actionCandidates = useMemo(() => !peer && demo.role === 'creator' ? extractCreatorActions({ ownerId: verifiedCreatorProfile.id, now: actionNow,
    professional: demo.professional, applications: demo.applications, campaigns: demo.campaigns, content: demo.content, studio: demo.studio,
    portfolio: demo.portfolio, reportSettings }) : [],
  [actionNow, demo.applications, demo.campaigns, demo.content, demo.portfolio, demo.professional, demo.role, demo.studio, reportSettings])
  const reconciledActionState = useMemo(() => !peer && demo.role === 'creator' ? reconcileActions({ ownerId: verifiedCreatorProfile.id,
    candidates: actionCandidates, previous: actionState, now: actionNow }) : actionState,
  [actionCandidates, actionNow, actionState, demo.role])
  const actionAccess=(a:{source:string;entityType:string;destination:string})=>{
    const id:Feature|undefined=a.source==='C08'?(a.entityType==='growth-goal'?'FUN-006':'C08-CR09-CR10'):a.source==='C09'?'FUN-007':a.entityType==='weekly-capacity'?'FUN-050':undefined
    return id?access.feature(id).allowed:access.page(a.destination).allowed
  }
  const actionItems = useMemo(() => demo.role === 'creator' ? prioritizeActions({ state: reconciledActionState, preferences: actionPreferences, now: actionNow }).filter(row=>actionAccess(row.action)) : [],
    [access,actionNow, actionPreferences, demo.role, reconciledActionState])
  const actionCounts = useMemo<ActionSummaryCounts>(() => ({
    actionable: actionItems.filter(item => item.visible && ['creator-action', 'blocked'].includes(item.action.actionability)).length,
    unread: actionItems.filter(item => item.visible && item.notificationEligible && !item.action.readAt).length,
    awaiting: actionItems.filter(item => item.visible && item.group === 'awaiting-response').length,
  }), [actionItems])
  useEffect(() => {
    if (ready && !peer && demo.role === 'creator' && reconciledActionState !== actionState) setActionState(reconciledActionState)
  }, [actionState, demo.role, ready, reconciledActionState])
  useEffect(() => {
    if (!ready || peer || demo.role !== 'creator' || page !== 'Notifications') return
    const due = actionItems.filter(item => item.reminderDue)
    if (!due.length) return
    setActionState(current => due.reduce((state, item) => recordReminder(state, item.action.id, actionNow), current))
  }, [actionItems, actionNow, demo.role, page, ready])
  if (!ready) return <main className="app-loading" aria-label="Loading CCB India"><BrandLogo/>Loading your workspace…</main>

  if (!demo.loggedIn) return <><DemoLogin onLogin={switchWorkspace} onSelect={selectDemo} />{toastMessage && <div className="toast" role="status">{toastMessage}</div>}</>

  const displayHandle = peer ? 'Ananya Rao' : demo.role === 'creator' ? '@askwealthcrafter' : demo.brandName
  const displayLabel = peer ? 'Creator workspace' : demo.role === 'creator' ? 'Wealthcrafter' : isAgent?'Agency workspace':'Brand workspace'
  const accountId: DemoAccountId = peer ? 'peer' : isAgent ? 'agent' : demo.role === 'creator' ? 'creator' : demo.brandName === 'UrbanLeaf Studio' ? 'urbanleaf' : 'finedge'
  const quickNav = peer ? [['Connections', 'Connections'], ['Messages', 'Messages'], ['Reviews', 'Reviews'], ['Settings', 'Settings']] : demo.role === 'creator' ? [['Overview', 'Overview'], ['Audience Intelligence', 'Audience'], ['Content Studio', 'Content'], ['Brand Opportunities', 'Opportunities'], ['Copilot', 'Copilot']] : [['Overview', 'Overview'], ['Discover Creators', 'Discover'], ['Campaigns', 'Campaigns'], ['Applications', 'Applications'], ['Copilot', 'Copilot']]

  return <SubscriptionContext.Provider value={access}><NetworkContext.Provider value={network}><ReportProvider actor={network?.actor}><ReviewProvider actor={network?.actor}><OpenMessages.Provider value={pair=>{navigate('Messages');setMessageId(conversationId(pair))}}><WorkspaceFrame side={participantSide} avatar={peer ? 'AR' : demo.role === 'creator' ? 'WC' : demo.brandName.slice(0, 2).toUpperCase()}
    name={displayHandle} label={<>{displayLabel}<Check className="connected-check" aria-label="Simulated account connection" /></>}
    crumb={peer ? 'Creator workspace' : 'Workspace'} page={pageLabel} activePage={page} open={mobileOpen} toggle={()=>setMobileOpen(open=>!open)}
    quick={quickNav.map(([target,label])=>[target,label])} onNavigate={navigate} onCopilot={()=>setShowCopilot(true)}
    sidebar={<Sidebar allowedPages={peer ? peerPages : undefined} side={participantSide} brandName={demo.brandName} activePage={page} mobileOpen={mobileOpen} onNavigate={navigate} onClose={() => setMobileOpen(false)} />}
    toolbar={<>
          {!peer && <><button className="global-search-trigger" type="button" aria-label="Search creators, campaigns, reports and content" onClick={() => setCommandOpen(true)}><Search aria-hidden="true" /><span>Search creators, campaigns, reports and content</span><kbd>Ctrl K</kbd></button>
          <label className="top-select date"><CalendarDays size={15} /><span className="sr-only">Reporting period</span><select aria-label="Reporting period" value={demo.dateRange} onChange={(event) => setDemo((current) => ({ ...current, dateRange: event.target.value }))}>{periods.map(n => <option key={n} value={n+' days'}>Last {n} days</option>)}</select><ChevronDown size={13} /></label>
          <Button variant="outline" size="sm" className="export-action" aria-label="Export workspace data as CSV" onClick={exportData}><Download data-icon="inline-start" /><span className="top-action-label">Export</span></Button>
          {demo.role === 'creator' ? <Button size="sm" aria-label="Create post" onClick={startStudio}><Plus data-icon="inline-start" /><span className="top-action-label">Create Post</span></Button> : <Button size="sm" aria-label="Create campaign" onClick={() => openCampaignEditor()}><Plus data-icon="inline-start" /><span className="top-action-label">Create Campaign</span></Button>}
          </>}
          {notificationsEnabled ? <NotificationBell controller={sharedNotifications} navigate={openNotification} inbox={()=>navigate('Notifications')}/> : <button className="icon-button c16-notification-trigger" aria-label={`Open notifications${demo.role === 'creator' && actionCounts.unread ? `, ${actionCounts.unread} unread` : ''}`} title="Notifications" onClick={() => navigate('Notifications')}><Bell size={17} />{demo.role === 'creator' && actionCounts.unread > 0 && <span className="c16-nav-badge" aria-hidden="true">{actionCounts.unread > 99 ? '99+' : actionCounts.unread}</span>}</button>}
          {!peer && <button className="icon-button topbar-copilot" aria-label="Open CCB AI Copilot" title="Open CCB AI Copilot" onClick={() => setShowCopilot(true)}><Sparkles size={16} /></button>}
          <WorkspaceAccountMenu current={accountId} name={peer ? 'Ananya Rao' : demo.role === 'creator' ? 'Wealthcrafter' : demo.brandName}
            role={participantSide === 'creator' ? 'Creator' : isAgent ? 'Agency' : 'Brand'}
            onSelect={selectDemo} onSettings={() => navigate('Settings')} onLogout={() => { switchSession(''); setDemo(current => ({ ...current, loggedIn: false })); if (peer) location.assign('/?sign-in=1') }} />
    </>} guard={e=>{const id=surfaceFeature(access,page);if(id&&access.page(page).allowed&&!access.fresh(id).allowed){e.preventDefault();e.stopPropagation();access.refresh()}}} footer={<>
    {!peer && <CommandPalette brandPortfolio={access.feature('FUN-021').allowed?brandPortfolio:null} open={commandOpen} role={demo.role} brandName={demo.brandName} currentPage={page} campaigns={access.page(demo.role==='creator'?'Brand Opportunities':'Campaigns').allowed?opportunityCampaigns:[]} content={access.feature('FUN-008').allowed?(demo.role === 'creator' ? demo.content : demo.brandContentByBrand[demo.brandName] ?? []):[]} recentPages={recentPages} onClose={() => setCommandOpen(false)} onNavigate={navigate} />}
    {!peer && <button className="copilot-fab" onClick={() => setShowCopilot(true)} aria-label="Open CCB AI Copilot"><Sparkles size={17} /><span>Copilot</span></button>}
    {!peer && showCopilot && access.page('Copilot').allowed && <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowCopilot(false) }}><aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="copilot-title"><div className="drawer-head"><div><h2 id="copilot-title">CCB AI Copilot</h2><p className="panel-description">Simulated assistant · {participantSide} workspace · {page}</p></div><button className="drawer-close" aria-label="Close copilot" onClick={() => setShowCopilot(false)}><X size={16} /></button></div><div className="copilot-context"><Sparkles size={14} /><span>Responses use your current demo context. No external AI service is connected.</span></div>{copilotMessages.length === 0 ? <><div className="chat-message assistant">Hi! I can explain performance, audience fit, posting windows or the current campaign workflow using available demo data.</div><div className="suggestion-list">{copilotSuggestions.map((item) => <button className="suggestion-button" key={item} onClick={() => sendCopilot(item)}>{item}<span aria-hidden="true"> →</span></button>)}</div></> : <div className="chat-history">{copilotMessages.map((message, index) => <div className={`chat-message ${message.role}`} key={`${index}-${message.role}`}>{message.text}{message.role === 'assistant' && <button className="copy-link" onClick={() => { if(!permit('FUN-046') || !permit('SH-COPILOT'))return; navigator.clipboard?.writeText(message.text); toast('Copilot response copied.') }}>Copy</button>}</div>)}</div>}<form className="copilot-form" onSubmit={(event) => { event.preventDefault(); sendCopilot() }}><input className="drawer-input" aria-label="Ask the CCB Copilot" value={copilotQuestion} onChange={(event) => setCopilotQuestion(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault() }} placeholder="Ask about your workspace…" /><button className="small-button primary" type="submit">Send</button></form></aside></div>}
    {dialog === 'post' && access.feature('FUN-008').allowed && <PostComposer allowPublish={demo.role === 'brand'} initialDate={composerDate} post={editingPost ?? undefined} onClose={() => { setDialog(null); setEditingPost(null) }} onSubmit={createPost} />}
    {dialog === 'campaign' && access.feature('FUN-025').allowed && <CampaignComposer brandName={demo.brandName} existing={editingCampaign} onClose={() => { setDialog(null); setEditingCampaign(null) }} onSubmit={submitCampaign} />}
    {toastMessage && <div className="toast" role="status" aria-live="polite">{toastMessage}</div>}
  </>}>
        {notificationsEnabled && access.page(page).allowed && page==='Notifications' && <NotificationInbox key={'inbox:'+network?.actor.user+':'+network?.actor.participant} controller={sharedNotifications} navigate={openNotification}/>}
        {access.page(page).allowed && executionPage && <ExecutionWorkspace commercialSide={isAgent ? "agent" : "brand"} key={`${demo.role}:${demo.brandName}:${page}:${pendingSearchQuery}`} role={demo.role} records={executionViews} initialRecord={pendingSearchQuery}
          reviewFirst={page === 'Content Approvals'} onAction={actOnExecution} onCampaigns={() => navigate('Campaigns')}
          onPayments={() => navigate(demo.role==='creator'?'Earnings':'Campaign Payments')} />}
        {access.page(page).allowed && (page==='Campaign Payments'||page==='Earnings') && <CampaignPayments
          key={'payments:'+network?.actor.user+':'+network?.actor.participant} actor={network?.actor} candidates={paymentCandidates}/>}
        {!access.page(page).allowed ? <Locked result={access.page(page)} manage={()=>navigate('Subscription')}/> : page==='Campaign Payments' || (peer && page==='Notifications') ? null : page==='Subscription' ? <SubscriptionPage/> : page === 'View as Brand' && demo.role === 'creator' ? <ViewAsBrand
          key={network?.actor.user} actor={network?.actor} day={portfolioDate}
          input={portfolioInput}
          onExit={() => navigate('My Portfolio')} onSharing={() => navigate('My Portfolio','analytics-sharing')} /> : peer && page === 'Settings' ? <section className="panel settings-list"><div className="panel-head"><div><h1 className="panel-title">Account settings</h1><p className="panel-description">Ananya Rao · Creator account</p></div></div><div className="setting-row"><div><strong>Professional networking</strong><span>Manage your connections and blocked accounts.</span></div><Button variant="outline" size="sm" onClick={() => navigate('Connections')}>Connections</Button></div></section> : peer && !peerPageAllowed(page) ? null : page === 'Safety reports' ? <SafetyReports /> : page === 'Reviews' ? <ReviewActivity key={network?.actor.participant} /> : page === 'Messages' ? <Messaging selected={messageId} onSelect={setMessageId} portfolio={brandPortfolio}/> : page === 'Connections' ? <>{peer && <div className="page-title-row"><div><div className="breadcrumb">Creator workspace / Connections</div><h1 className="page-title">Connections</h1><p className="page-subtitle">Discover professionals and manage your connections.</p></div></div>}<Connections key={network?.actor.participant} portfolio={brandPortfolio}/></> : demo.role === 'creator' && page === 'Overview' ? <CreatorDashboard dateRange={demo.dateRange} onDateRangeChange={(value) => setDemo((current) => ({ ...current, dateRange: value }))} onCreatePost={startStudio} onExport={exportData} onNavigate={navigate} professional={demo.professional} /> : <WorkspacePages applicationPool={reviewPool} planningReference={access.feature('FUN-027').allowed?planningReference:null} onPlanningReference={setPlanningReference} onDecideApplications={decideApplications} shortlists={access.feature('FUN-023').allowed?brandShortlists:[]} onCreateShortlist={createBrandShortlist} onUpdateShortlist={updateBrandShortlist} onDeleteShortlist={deleteBrandShortlist} onCompareSelected={compareSelected} evaluationDeliveries={evaluationDeliveries} comparisonDirectory={compareDirectory} comparisonDate={portfolioDate} brandPortfolio={brandPortfolio} brandDashboard={brandDashboard} role={demo.role} page={page} brandName={demo.brandName} dateRange={demo.dateRange} onDateRangeChange={value => setDemo(current => ({...current,dateRange:value}))} searchQuery={pendingSearchQuery} onSearchHandled={() => setPendingSearchQuery('')} campaigns={isAgent?opportunityCampaigns:demo.campaigns} applications={visibleApplications} content={demo.role === 'creator' ? demo.content : demo.brandContentByBrand[demo.brandName] ?? []} savedCreatorIds={access.feature('FUN-023').allowed?savedCreatorIds:[]} comparedCreatorIds={access.feature('FUN-023').allowed?comparedCreatorIds:[]} onToggleCompare={toggleCompare} portfolio={demo.role === 'creator' ? demo.portfolio : undefined} onPortfolioChange={updatePortfolio} onCreatePost={openPostComposer} onUpdateContent={updateContent} onDuplicateContent={duplicateContent} onCreateCampaign={() => openCampaignEditor()} onEditCampaign={openCampaignEditor} onSaveCreator={saveCreator} onRemoveSavedCreators={removeSavedCreators} onApplyCampaign={applyCampaign} onCampaignStatus={changeCampaignStatus} onApplicationStatus={changeApplicationStatus} onInviteCreator={inviteCreator} onInvitationResponse={respondB10Invitation} onInvitationWithdraw={withdrawB10Invitation} onSubmitOffer={submitB10Offer} onAcceptOffer={acceptB10Offer} onDeclineNegotiation={declineB10Negotiation} negotiationRecords={negotiationRecords} onExport={exportData} onToast={toast} onNavigate={navigate} onReset={resetDemo} studio={isAgent?(demo.agentTools??emptyAgentTools()).studio:demo.studio} studioStart={studioStart} onStudioChange={updateStudio} onStudioRecord={recordStudioPublication} professional={demo.role === 'creator' ? demo.professional : isAgent?projectAgentTools(demo.agentTools??emptyAgentTools()):{
          ...initialProfessionalState, deals: [], caseStudies: [], availability: { ...initialProfessionalState.availability, status: demo.professional.availability.status },
          amplificationCampaigns: demo.professional.amplificationCampaigns, authorizations: demo.professional.authorizations,
          budgetPlans: demo.professional.budgetPlans, relationshipNotes: demo.professional.relationshipNotes,
        }} onProfessionalChange={updateProfessional} actionState={{...reconciledActionState,resolved:reconciledActionState.resolved.filter(actionAccess)}} actionItems={actionItems} actionNow={actionNow} actionPreferences={actionPreferences}
          onActionOperation={applyActionOperation} onSaveActionPreferences={saveNotificationPreferences} onSaveCreatorTimezone={saveCreatorTimezone} actionCounts={actionCounts} />}
  </WorkspaceFrame></OpenMessages.Provider></ReviewProvider></ReportProvider></NetworkContext.Provider></SubscriptionContext.Provider>
}
