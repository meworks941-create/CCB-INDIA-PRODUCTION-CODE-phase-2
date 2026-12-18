import type { Campaign } from './ccb-data'
import type { Experiment } from './content-experiments/contracts'
import type { PlannerState } from './growth-planner/planner'
import type { CollaborationAvailability, CollaborationWorkflow } from './collaborations/contracts'

export type DealStatus = 'New enquiry' | 'In discussion' | 'Quotation sent' | 'Negotiating' | 'Agreement sent' | 'Confirmed' | 'In production' | 'Submitted for review' | 'Revision requested' | 'Approved' | 'Published' | 'Completed' | 'Payment pending' | 'Paid' | 'Cancelled'
export type DealSource = 'CCB India' | 'External'

export type CollaborationRecord = {
  id: string
  applicationId?: string
  campaignId?: string
  title: string
  description?: string
  brand: string
  contact: string
  contactEmail: string
  category: string
  deliverables: string
  format: string
  source: DealSource
  status: DealStatus
  proposed: number
  negotiated: number
  agreed: number
  paid: number
  expenses: number
  hours: number
  paymentTerms: string
  startDate: string
  endDate: string
  draftDue: string
  publishDue: string
  reportingDue: string
  usageRights: string
  exclusivity: string
  revisionLimit: number
  notes: string
  creatorReported: boolean
  deliveryOnTime?: boolean
  responseHours?: number
  satisfaction?: number
  revisionCount?: number
  performance?: { views: number; reach: number; interactions: number }
  /** C13 workflow metadata is authoritative for deliverable and scheduling work; legacy deal fields remain for existing business views. */
  workflow?: CollaborationWorkflow
}

export type QuotationStatus = 'Draft' | 'Sent' | 'Accepted' | 'Rejected'
export type Quotation = {
  id: string
  dealId: string
  title: string
  client: string
  date: string
  validUntil: string
  deliverables: string
  quantity: number
  unitPrice: number
  services: number
  discount: number
  usageRights: string
  paymentTerms: string
  taxRate: number
  notes: string
  status: QuotationStatus
}

export type InvoiceStatus = 'Draft' | 'Sent' | 'Partial' | 'Overdue' | 'Paid'
export type Invoice = {
  id: string
  dealId: string
  number: string
  client: string
  date: string
  dueDate: string
  amount: number
  paid: number
  tax: number
  status: InvoiceStatus
  items: string
  paymentInstructions: string
}

export type Expense = {
  id: string
  dealId: string
  title: string
  category: 'Equipment' | 'Editing' | 'Photography' | 'Videography' | 'Travel' | 'Props' | 'Software' | 'Freelancers' | 'Studio' | 'Other'
  amount: number
  date: string
}

export type GrowthGoal = {
  id: string
  metric: 'Followers' | 'Reach' | 'Views' | 'Engagement' | 'Publishing consistency' | 'Collaboration revenue' | 'Completed collaborations'
  startValue: number
  currentValue: number
  targetValue: number
  startDate: string
  targetDate: string
  period: 'Weekly' | 'Monthly' | 'Quarterly' | 'Custom'
}

export type ContentExperiment = {
  id: string
  name: string
  hypothesis: string
  metric: 'Median views' | 'Median reach' | 'Median interactions' | 'Saves' | 'Shares' | 'Watch time'
  sampleTarget: number
  associatedTitles: string[]
  baseline: number
  status: 'Planned' | 'In progress' | 'Collecting results' | 'Completed' | 'Insufficient data'
  conclusion: string
  createdAt: string
}

export type WeeklyAction = { id: string; title: string; detail: string; category: string; complete: boolean; dueDate: string; source: 'Suggested' | 'Personal' }
export type AvailabilitySettings = CollaborationAvailability & { maxConcurrent: number; preferredFormats: string[]; preferredDuration: string; availableDays: string[]; unavailableDates: string[]; status: 'Available' | 'Limited' | 'Unavailable' }
export type PartnershipAuthorization = { id: string; brand: string; creator: string; campaign: string; contentTitle: string; contentUrl: string; status: 'Pending' | 'Approved' | 'Declined' | 'Expired'; requestedAt: string; expiresAt: string; rights: string; spendCap: number }
export type AmplificationCampaign = { id: string; authorizationId: string; brand: string; campaign: string; contentTitle: string; spend: number; impressions: number; clicks: number; conversions: number; attributedValue: number; status: 'Draft' | 'Active' | 'Completed' }
export type BudgetPlan = { id: string; brand: string; name: string; objective: string; budget: number; creatorIds: string[]; updatedAt: string }
export type CreatorRateCard = { Reel: number; Story: number; Carousel: number; Photo: number; UGC: number; Ambassador: number; longTermDiscount: number; minimum: number; target: number; premium: number; taxRate: number }
export type CampaignReport = { id: string; dealId: string; title: string; brand: string; period: string; objective: string; contentUrl: string; views: number; reach: number; likes: number; comments: number; saves: number; shares: number; watchTime: string | null; targetViews: number; creatorNotes: string; shared: boolean }
export type CreatorCaseStudy = { id: string; dealId: string; title: string; brand: string; objective: string; contribution: string; deliverables: string; outcomes: string; creatorNotes: string; brandFeedback: string; approved: boolean; public: boolean }

export type ProfessionalDemoState = {
  experimentLab?: { version: 1; records: Experiment[] }
  growthPlanner?: PlannerState
  deals: CollaborationRecord[]
  quotations: Quotation[]
  invoices: Invoice[]
  expenses: Expense[]
  campaignReports: CampaignReport[]
  caseStudies: CreatorCaseStudy[]
  goals: GrowthGoal[]
  experiments: ContentExperiment[]
  weeklyActions: WeeklyAction[]
  availability: AvailabilitySettings
  savedOpportunityIds: string[]
  relationshipNotes: Record<string, string>
  authorizations: PartnershipAuthorization[]
  amplificationCampaigns: AmplificationCampaign[]
  budgetPlans: BudgetPlan[]
  rateCard: CreatorRateCard
  revenueTarget: number
  monthlyWorkDays: number
  maxMonthlyDeals: number
  portfolioViewsByWeek: number[]
}

const baseDeal = {
  contactEmail: 'partnerships@example.test',
  category: 'Finance',
  source: 'CCB India' as DealSource,
  paymentTerms: '50% on confirmation · 50% within 15 days of approval',
  startDate: '2026-11-18',
  endDate: '2026-12-18',
  draftDue: '2026-12-10',
  publishDue: '2026-12-18',
  reportingDue: '2026-12-25',
  usageRights: 'Organic social · 90 days',
  exclusivity: 'None',
  revisionLimit: 2,
  creatorReported: false,
} satisfies Partial<CollaborationRecord>

export const initialProfessionalState: ProfessionalDemoState = {
  deals: [
    { ...baseDeal, id: 'deal-a1', title: 'Everyday money stories', brand: 'FinEdge India', contact: 'Maya Srinivasan', category: 'Finance', deliverables: '2 Reels · 1 Story set', format: 'Reel + Story', status: 'In production', proposed: 48000, negotiated: 44000, agreed: 44000, paid: 22000, expenses: 6800, hours: 14, startDate: '2026-11-20', draftDue: '2026-12-11', publishDue: '2026-12-18', notes: 'Simulated CCB collaboration record.', performance: { views: 18100, reach: 14300, interactions: 810 } },
    { ...baseDeal, id: 'deal-a2', title: 'A calmer first investment', brand: 'FinEdge India', contact: 'Maya Srinivasan', deliverables: '1 Reel · 1 carousel', format: 'Reel + Carousel', status: 'Confirmed', proposed: 52000, negotiated: 50000, agreed: 50000, paid: 25000, expenses: 7200, hours: 16, startDate: '2026-12-01', draftDue: '2026-12-14', publishDue: '2026-12-22', notes: 'Simulated CCB collaboration record.' },
    { ...baseDeal, id: 'deal-a3', title: 'Money habits, made human', brand: 'GrowWell Learning', contact: 'Rhea Nair', source: 'External', category: 'Education', deliverables: '3 short-form videos', format: 'UGC', status: 'Negotiating', proposed: 68000, negotiated: 62000, agreed: 0, paid: 0, expenses: 0, hours: 22, creatorReported: true, exclusivity: 'Financial education · 30 days', notes: 'Creator-reported direct email enquiry; not verified by CCB.' },
    { ...baseDeal, id: 'deal-a4', title: 'The monthly money reset', brand: 'The Everyday Wallet', contact: 'Aarav Shah', source: 'External', category: 'Finance', deliverables: '1 Reel · 3 frames', format: 'Reel + Story', status: 'Payment pending', proposed: 38000, negotiated: 36000, agreed: 36000, paid: 18000, expenses: 5400, hours: 12, creatorReported: true, draftDue: '2026-11-28', publishDue: '2026-12-03', notes: 'Creator-reported referral. Balance is simulated.' },
    { ...baseDeal, id: 'deal-a5', title: 'Simple savings challenge', brand: 'FinEdge India', contact: 'Maya Srinivasan', deliverables: '1 Reel · 1 Story set', format: 'Reel + Story', status: 'Submitted for review', proposed: 32000, negotiated: 30000, agreed: 30000, paid: 15000, expenses: 4200, hours: 10, draftDue: '2026-12-05', publishDue: '2026-12-16', notes: 'Simulated CCB collaboration record.' },
    { ...baseDeal, id: 'deal-a6', title: 'Small rituals, thoughtful living', brand: 'UrbanLeaf Studio', contact: 'Tara Menon', category: 'Lifestyle', deliverables: '1 UGC video · 4 stills', format: 'UGC + Photo', status: 'New enquiry', proposed: 28000, negotiated: 0, agreed: 0, paid: 0, expenses: 0, hours: 9, creatorReported: true, notes: 'Simulated external Instagram enquiry; no messages are sent.' },
    { ...baseDeal, id: 'deal-c1', deliveryOnTime: true, responseHours: 4.2, satisfaction: 4.8, revisionCount: 1, title: 'Investing basics, without the jargon', brand: 'FinEdge India', contact: 'Maya Srinivasan', deliverables: '2 Reels · 1 carousel', format: 'Reel + Carousel', status: 'Completed', proposed: 58000, negotiated: 54000, agreed: 54000, paid: 54000, expenses: 9800, hours: 18, startDate: '2026-09-01', endDate: '2026-10-01', draftDue: '2026-09-14', publishDue: '2026-09-28', reportingDue: '2026-10-10', performance: { views: 22700, reach: 18400, interactions: 1240 }, notes: 'Simulated completed CCB collaboration.' },
    { ...baseDeal, id: 'deal-c2', deliveryOnTime: true, responseHours: 6.5, satisfaction: 4.6, revisionCount: 1, title: 'Build your first emergency fund', brand: 'GrowWell Learning', contact: 'Rhea Nair', source: 'External', category: 'Education', deliverables: '2 short videos', format: 'UGC', status: 'Completed', proposed: 42000, negotiated: 40000, agreed: 40000, paid: 40000, expenses: 7600, hours: 15, creatorReported: true, startDate: '2026-08-02', endDate: '2026-08-28', performance: { views: 12100, reach: 9900, interactions: 720 }, notes: 'Creator-reported external collaboration; not verified by CCB.' },
    { ...baseDeal, id: 'deal-c3', deliveryOnTime: true, responseHours: 3.8, satisfaction: 4.7, revisionCount: 0, title: 'A practical monthly budget', brand: 'FinEdge India', contact: 'Maya Srinivasan', deliverables: '1 Reel · 1 carousel', format: 'Reel + Carousel', status: 'Completed', proposed: 38000, negotiated: 36000, agreed: 36000, paid: 36000, expenses: 6200, hours: 12, startDate: '2026-07-02', endDate: '2026-07-26', performance: { views: 15400, reach: 12300, interactions: 850 }, notes: 'Simulated completed CCB collaboration.' },
    { ...baseDeal, id: 'deal-c4', deliveryOnTime: false, responseHours: 8.1, satisfaction: 4.3, revisionCount: 2, title: 'Money confidence for first jobs', brand: 'The Everyday Wallet', contact: 'Aarav Shah', source: 'External', deliverables: '2 Reels', format: 'Reel', status: 'Completed', proposed: 46000, negotiated: 43000, agreed: 43000, paid: 43000, expenses: 8100, hours: 16, creatorReported: true, startDate: '2026-06-03', endDate: '2026-06-30', performance: { views: 9600, reach: 7900, interactions: 580 }, notes: 'Creator-reported referral; not verified by CCB.' },
    { ...baseDeal, id: 'deal-c5', deliveryOnTime: true, responseHours: 5.1, satisfaction: 4.9, revisionCount: 1, title: 'The long-term thinking series', brand: 'FinEdge India', contact: 'Maya Srinivasan', deliverables: '3 Reels · 1 carousel', format: 'Reel + Carousel', status: 'Completed', proposed: 72000, negotiated: 68000, agreed: 68000, paid: 68000, expenses: 12400, hours: 26, startDate: '2026-05-01', endDate: '2026-05-29', performance: { views: 34100, reach: 27900, interactions: 1940 }, notes: 'Simulated completed CCB collaboration.' },
    { ...baseDeal, id: 'deal-c6', deliveryOnTime: true, responseHours: 7.3, satisfaction: 4.5, revisionCount: 1, title: 'Investing terms in plain English', brand: 'GrowWell Learning', contact: 'Rhea Nair', source: 'External', category: 'Education', deliverables: '1 UGC explainer', format: 'UGC', status: 'Completed', proposed: 31000, negotiated: 30000, agreed: 30000, paid: 30000, expenses: 6800, hours: 13, creatorReported: true, startDate: '2026-04-01', endDate: '2026-04-24', performance: { views: 8400, reach: 7100, interactions: 440 }, notes: 'Creator-reported agency collaboration; not verified by CCB.' },
    { ...baseDeal, id: 'deal-c7', deliveryOnTime: true, responseHours: 4.9, satisfaction: 4.8, revisionCount: 0, title: 'A small step toward saving', brand: 'FinEdge India', contact: 'Maya Srinivasan', deliverables: '1 Reel · 1 Story set', format: 'Reel + Story', status: 'Completed', proposed: 34000, negotiated: 32000, agreed: 32000, paid: 32000, expenses: 5100, hours: 11, startDate: '2026-03-02', endDate: '2026-03-21', performance: { views: 11300, reach: 9400, interactions: 670 }, notes: 'Simulated completed CCB collaboration.' },
    { ...baseDeal, id: 'deal-c8', deliveryOnTime: false, responseHours: 9.2, satisfaction: 4.2, revisionCount: 2, title: 'A more confident money routine', brand: 'The Everyday Wallet', contact: 'Aarav Shah', source: 'External', category: 'Finance', deliverables: '2 Reels · 1 Story set', format: 'Reel + Story', status: 'Completed', proposed: 51000, negotiated: 48000, agreed: 48000, paid: 48000, expenses: 8900, hours: 19, creatorReported: true, startDate: '2026-02-01', endDate: '2026-02-24', performance: { views: 18600, reach: 15100, interactions: 1050 }, notes: 'Creator-reported external platform collaboration; not verified by CCB.' },
  ],
  quotations: [
    { id: 'quote-1', dealId: 'deal-a3', title: 'Money habits, made human', client: 'GrowWell Learning', date: '2026-12-02', validUntil: '2026-12-16', deliverables: '3 short-form videos', quantity: 3, unitPrice: 18500, services: 3500, discount: 0, usageRights: 'Organic social · 90 days', paymentTerms: '50% advance · balance on approval', taxRate: 0, notes: 'Scope and usage to be confirmed before agreement.', status: 'Sent' },
    { id: 'quote-2', dealId: 'deal-a6', title: 'Thoughtful living UGC package', client: 'UrbanLeaf Studio', date: '2026-11-27', validUntil: '2026-12-12', deliverables: 'UGC video + 4 stills', quantity: 1, unitPrice: 25000, services: 3000, discount: 0, usageRights: 'Organic social · 60 days', paymentTerms: '50% advance · 50% on delivery', taxRate: 0, notes: 'No paid media usage included.', status: 'Draft' },
    { id: 'quote-3', dealId: 'deal-c1', title: 'Investing basics series', client: 'FinEdge India', date: '2026-09-02', validUntil: '2026-09-16', deliverables: '2 Reels + carousel', quantity: 1, unitPrice: 50000, services: 4000, discount: 0, usageRights: 'Organic social · 90 days', paymentTerms: '50% advance · 50% on approval', taxRate: 0, notes: 'Demo quotation; not a tax document.', status: 'Accepted' },
    { id: 'quote-4', dealId: 'deal-c4', title: 'First-job money confidence', client: 'The Everyday Wallet', date: '2026-06-03', validUntil: '2026-06-17', deliverables: '2 Reels', quantity: 2, unitPrice: 19000, services: 5000, discount: 0, usageRights: 'Organic social · 30 days', paymentTerms: 'Net 15 after publication', taxRate: 0, notes: 'Creator-reported external deal.', status: 'Accepted' },
  ],
  invoices: [
    { id: 'invoice-1', dealId: 'deal-c1', number: 'WC-2026-004', client: 'FinEdge India', date: '2026-10-01', dueDate: '2026-10-16', amount: 54000, paid: 54000, tax: 0, status: 'Paid', items: '2 Reels · 1 carousel', paymentInstructions: 'Bank transfer details shared securely outside this demo.' },
    { id: 'invoice-2', dealId: 'deal-a1', number: 'WC-2026-009', client: 'FinEdge India', date: '2026-11-20', dueDate: '2026-12-20', amount: 44000, paid: 22000, tax: 0, status: 'Partial', items: '2 Reels · 1 Story set', paymentInstructions: 'Demo only. No payment is collected.' },
    { id: 'invoice-3', dealId: 'deal-a4', number: 'WC-2026-008', client: 'The Everyday Wallet', date: '2026-11-12', dueDate: '2026-11-27', amount: 36000, paid: 18000, tax: 0, status: 'Overdue', items: '1 Reel · 3 frames', paymentInstructions: 'Demo only. No payment is collected.' },
    { id: 'invoice-4', dealId: 'deal-a2', number: 'WC-2026-010', client: 'FinEdge India', date: '2026-12-01', dueDate: '2026-12-20', amount: 50000, paid: 0, tax: 0, status: 'Sent', items: '1 Reel · 1 carousel', paymentInstructions: 'Demo only. No payment is collected.' },
  ],
  expenses: [
    { id: 'expense-1', dealId: 'deal-a1', title: 'Video edit and captions', category: 'Editing', amount: 4200, date: '2026-11-24' },
    { id: 'expense-2', dealId: 'deal-a1', title: 'Props and set dressing', category: 'Props', amount: 2600, date: '2026-11-22' },
    { id: 'expense-3', dealId: 'deal-c1', title: 'Production assistant', category: 'Freelancers', amount: 6800, date: '2026-09-12' },
    { id: 'expense-4', dealId: 'deal-c1', title: 'Studio half-day', category: 'Studio', amount: 3000, date: '2026-09-08' },
    { id: 'expense-5', dealId: 'deal-c2', title: 'Local travel', category: 'Travel', amount: 1800, date: '2026-08-12' },
    { id: 'expense-6', dealId: 'deal-c2', title: 'Sound mix', category: 'Editing', amount: 5800, date: '2026-08-15' },
  ],
  campaignReports: [
    { id: 'report-1', dealId: 'deal-c1', title: 'Investing basics · close-out report', brand: 'FinEdge India', period: 'Sep 1–Oct 10, 2026', objective: 'Make beginner investing concepts approachable.', contentUrl: 'https://instagram.com/p/demo-investing-01', views: 22700, reach: 18400, likes: 1070, comments: 28, saves: 94, shares: 48, watchTime: null, targetViews: 20000, creatorNotes: 'Lifetime content views are shown per item; reach is not summed into a campaign unique reach.', shared: false },
    { id: 'report-2', dealId: 'deal-c2', title: 'Emergency fund education · report', brand: 'GrowWell Learning', period: 'Aug 2–Aug 28, 2026', objective: 'Encourage practical first-step saving habits.', contentUrl: 'https://instagram.com/p/demo-savings-02', views: 12100, reach: 9900, likes: 610, comments: 18, saves: 65, shares: 27, watchTime: null, targetViews: 12000, creatorNotes: 'Creator-reported external collaboration; figures are simulated for the demo.', shared: false },
  ],
  caseStudies: [
    { id: 'case-1', dealId: 'deal-c1', title: 'Plain-language investing education', brand: 'FinEdge India', objective: 'Translate first-investment concepts into practical short-form stories.', contribution: 'Creator-led concept, script and on-camera delivery.', deliverables: '2 Reels · 1 carousel', outcomes: '22,700 modeled lifetime views across selected assets; 18,400 reach on the featured asset.', creatorNotes: 'Demo case study. Individual content reach is not combined as unique campaign reach.', brandFeedback: 'Demo feedback: Clear, practical storytelling.', approved: true, public: false },
    { id: 'case-2', dealId: 'deal-c2', title: 'The first emergency fund', brand: 'GrowWell Learning', objective: 'Make a savings habit feel attainable for first-job professionals.', contribution: 'Creator-reported external collaboration with education-first content.', deliverables: '2 short videos', outcomes: '12,100 modeled lifetime views on selected content.', creatorNotes: 'Creator-reported case study; not independently verified by CCB.', brandFeedback: '', approved: false, public: false },
  ],
  goals: [
    { id: 'goal-1', metric: 'Followers', startValue: 1794, currentValue: 1794, targetValue: 2100, startDate: '2026-12-01', targetDate: '2027-02-28', period: 'Quarterly' },
    { id: 'goal-2', metric: 'Collaboration revenue', startValue: 0, currentValue: 156000, targetValue: 240000, startDate: '2026-12-01', targetDate: '2026-12-31', period: 'Monthly' },
    { id: 'goal-3', metric: 'Publishing consistency', startValue: 0, currentValue: 2, targetValue: 12, startDate: '2026-12-01', targetDate: '2026-12-31', period: 'Monthly' },
  ],
  experiments: [
    { id: 'experiment-1', name: 'Short educational Reels', hypothesis: '15–30 second explainers may increase median views for this audience.', metric: 'Median views', sampleTarget: 5, associatedTitles: ['3 investment rules I follow', 'Budgeting for beginners'], baseline: 168.5, status: 'Collecting results', conclusion: '', createdAt: '2026-11-18' },
    { id: 'experiment-2', name: 'Save-first carousel openings', hypothesis: 'Actionable first-slide framing may improve saves on finance carousels.', metric: 'Saves', sampleTarget: 4, associatedTitles: ['Emergency fund basics'], baseline: 1, status: 'In progress', conclusion: '', createdAt: '2026-11-22' },
    { id: 'experiment-3', name: 'Evening publishing window', hypothesis: 'Publishing between 6–9 PM may align with the modeled audience activity window.', metric: 'Median reach', sampleTarget: 4, associatedTitles: [], baseline: 489, status: 'Planned', conclusion: '', createdAt: '2026-12-01' },
  ],
  weeklyActions: [
    { id: 'action-1', title: 'Draft one practical savings Reel', detail: 'Reel outperformed carousel on views in the supplied sample; validate against median results.', category: 'Content', complete: false, dueDate: '2026-12-09', source: 'Suggested' },
    { id: 'action-2', title: 'Follow up on the pending balance', detail: 'WC-2026-008 shows a simulated balance past its due date.', category: 'Business', complete: false, dueDate: '2026-12-08', source: 'Suggested' },
    { id: 'action-3', title: 'Review the GrowWell quotation', detail: 'A creator-reported external opportunity is waiting on scope confirmation.', category: 'Business', complete: false, dueDate: '2026-12-12', source: 'Suggested' },
    { id: 'action-4', title: 'Compare experiment samples', detail: 'Record a conclusion only after the planned sample is collected.', category: 'Growth', complete: true, dueDate: '2026-12-07', source: 'Suggested' },
  ],
  availability: { maxConcurrent: 3, preferredFormats: ['Reel', 'Carousel', 'UGC'], preferredDuration: '2–4 weeks', availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday'], unavailableDates: ['2026-12-24', '2026-12-25'], status: 'Available', timezone: 'Asia/Kolkata' },
  savedOpportunityIds: ['campaign-11'],
  relationshipNotes: { 'FinEdge India': 'Strong recurring fit for practical financial education. Confirm scope before rights expansion.' },
  authorizations: [
    { id: 'authorization-1', brand: 'FinEdge India', creator: 'Wealthcrafter', campaign: 'Money habits that stick', contentTitle: 'How to build wealth in 2025', contentUrl: 'https://instagram.com/p/demo-wealth-01', status: 'Pending', requestedAt: '2026-12-04', expiresAt: '2026-12-31', rights: 'Paid social · 30 days · India', spendCap: 25000 },
  ],
  amplificationCampaigns: [],
  budgetPlans: [],
  rateCard: { Reel: 22000, Story: 8000, Carousel: 15000, Photo: 10000, UGC: 18000, Ambassador: 60000, longTermDiscount: 8, minimum: 18000, target: 26000, premium: 34000, taxRate: 0 },
  revenueTarget: 240000,
  monthlyWorkDays: 20,
  maxMonthlyDeals: 5,
  portfolioViewsByWeek: [88, 96, 113, 129, 151, 168, 182, 201],
}

export const adsPerformanceSeries = [
  { brand: 'FinEdge India', date: 'Nov 10', spend: 3200, impressions: 18200, reach: 14300, clicks: 294, conversions: 18, attributedValue: 22600 },
  { brand: 'FinEdge India', date: 'Nov 17', spend: 4100, impressions: 24600, reach: 18700, clicks: 368, conversions: 22, attributedValue: 29500 },
  { brand: 'FinEdge India', date: 'Nov 24', spend: 4600, impressions: 29200, reach: 21700, clicks: 421, conversions: 25, attributedValue: 33800 },
  { brand: 'FinEdge India', date: 'Dec 01', spend: 3900, impressions: 25800, reach: 20100, clicks: 389, conversions: 21, attributedValue: 30200 },
  { brand: 'UrbanLeaf Studio', date: 'Nov 10', spend: 2500, impressions: 17100, reach: 12900, clicks: 262, conversions: 13, attributedValue: 18400 },
  { brand: 'UrbanLeaf Studio', date: 'Nov 17', spend: 2900, impressions: 19800, reach: 15100, clicks: 307, conversions: 16, attributedValue: 22300 },
  { brand: 'UrbanLeaf Studio', date: 'Nov 24', spend: 3300, impressions: 22700, reach: 16900, clicks: 348, conversions: 19, attributedValue: 26900 },
  { brand: 'UrbanLeaf Studio', date: 'Dec 01', spend: 2800, impressions: 20300, reach: 15400, clicks: 314, conversions: 16, attributedValue: 24200 },
] as const

export const adsCampaignSeeds = [
  { id: 'meta-1', brand: 'FinEdge India', name: 'Money habits · creator Reel', creator: 'Wealthcrafter', spend: 5800, impressions: 39100, reach: 28600, clicks: 612, conversions: 38, attributedValue: 50800, status: 'Active' },
  { id: 'meta-2', brand: 'FinEdge India', name: 'Savings checklist · carousel', creator: 'Ananya Rao', spend: 4200, impressions: 26400, reach: 20500, clicks: 435, conversions: 27, attributedValue: 36400, status: 'Completed' },
  { id: 'meta-3', brand: 'UrbanLeaf Studio', name: 'Everyday wellness · UGC', creator: 'Aarav Nair', spend: 2900, impressions: 21800, reach: 17000, clicks: 286, conversions: 14, attributedValue: 19600, status: 'Completed' },
] as const

export const initialBudgetPlan: Omit<BudgetPlan, 'id' | 'updatedAt'> = { brand: 'FinEdge India', name: 'Q1 creator test', objective: 'Reach and qualified visits', budget: 125000, creatorIds: ['creator-owner', 'creator-1', 'creator-7'] }

export function getDealTotal(quotation: Pick<Quotation, 'quantity' | 'unitPrice' | 'services' | 'discount' | 'taxRate'>) {
  const subtotal = Math.max(0, quotation.quantity * quotation.unitPrice + quotation.services - quotation.discount)
  return Math.round(subtotal * (1 + Math.max(0, quotation.taxRate) / 100))
}

export function getInvoiceBalance(invoice: Invoice) {
  return Math.max(0, invoice.amount + invoice.tax - invoice.paid)
}

export function getCampaignApplications(campaign: Campaign, count: number) {
  return Math.max(0, count)
}
