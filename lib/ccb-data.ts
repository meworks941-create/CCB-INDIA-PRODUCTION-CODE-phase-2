import type { CreatorOpportunityEvidence, OpportunityCriteria } from './opportunity-contracts'
import { demoBrandId } from './campaigns/identity.ts'

export type WorkspaceRole = 'creator' | 'brand'
export type CampaignStatus = 'Open' | 'Draft' | 'Active' | 'Completed' | 'Cancelled' | 'Archived'
export type ApplicationStatus = 'Invited' | 'Under review' | 'Shortlisted' | 'Accepted' | 'Negotiating' | 'Agreement sent' | 'In progress' | 'Submitted' | 'Revision requested' | 'Approved' | 'Published' | 'Completed' | 'Rejected' | 'Withdrawn'

export type CampaignMoney = { currency: string; minorUnits: number }
export type CampaignDeliverableFormat = 'reel' | 'feed-post' | 'story' | 'carousel' | 'custom'
export type CampaignDeliverableRequirement = {
  id: string
  format: CampaignDeliverableFormat
  quantityPerCreator: number
  dueDate?: string
  description?: string
}

export type ApplicationStageEvent = { status: ApplicationStatus; at: string; note: string; campaignRevision?:number; requirementsRevision?:number }
/** An invitation is the existing application relationship in its pre-application state, not a second record. */
export type CampaignInvitation = {
  version: 1
  state: 'pending' | 'accepted' | 'declined' | 'withdrawn'
  eligibility: 'eligible' | 'confirmation-required'
  invitedAt: string
  expiresAt: string
  respondedAt?: string
  campaignRevision: number
  requirementsRevision: number
}

export type CreatorProfile = {
  id: string
  name: string
  handle: string
  city: string
  state: string
  category: string
  language: string
  followers: number
  engagement: number
  medianViews: number
  rate: number
  availability: string
  source?: 'verified-demo' | 'fictional-marketplace'
  /** Optional, account-bound match evidence assembled at runtime; never included in application payloads. */
  opportunityEvidence?: CreatorOpportunityEvidence
}

export type Campaign = {
  id: string
  title: string
  brand: string
  /** Stable only within the fixed named demo-account registry; production must use authenticated tenant identity. */
  ownerBrandId?: string
  category: string
  city: string
  /** Legacy major-unit view retained for existing consumers; totalBudget is authoritative when present. */
  budget: number
  totalBudget?: CampaignMoney
  maximumPerCreator?: CampaignMoney
  perDeliverableRate?: CampaignMoney
  creators: number
  status: CampaignStatus
  deadline: string
  description: string
  objective?: string
  targetCountry?: string
  targetAgeGroups?: string[]
  requiredLanguages?: string[]
  requiredFormats?: string[]
  deliverableCount?: number
  contentGuidelines?: string
  startDate?: string
  endDate?: string
  timezone?: string
  createdAt?: string
  updatedAt?: string
  statusHistory?: readonly {at:string;to:CampaignStatus;revision:number}[]
  revision?: number
  /** Advances only when normalized B03-relevant requirements change. */
  requirementsRevision?: number
  deliverableRequirements?: CampaignDeliverableRequirement[]
  /** Optional structured match requirements; existing campaigns need not provide these. */
  opportunityCriteria?: OpportunityCriteria
}

export type Application = {
  id: string
  campaignId: string
  campaign: string
  brand: string
  creatorId: string
  creator: string
  rate: number
  status: ApplicationStatus
  submittedRequirementsRevision?: number
  stageHistory?: ApplicationStageEvent[]
  deliverableContentId?: string
  invitation?: CampaignInvitation
}

export type ContentItem = {
  id: string
  title: string
  caption: string
  format: string
  date: string
  time?: string
  status: 'Draft' | 'Scheduled' | 'Published' | 'Failed'
  mediaName?: string
  mediaId?: string
  studioShareToFeed?: boolean
  applicationId?: string
  campaignId?: string
  approvalStatus?: 'Pending review' | 'Revision requested' | 'Approved'
  approvalHistory?: { status: 'Pending review' | 'Revision requested' | 'Approved'; at: string; note: string }[]
}

export const verifiedMetrics = [
  { label: 'Followers', value: '1,794', change: '+4.2%', icon: 'users', tone: 'purple' },
  { label: 'Views', value: '5,374', change: '+68.9%', icon: 'play', tone: 'blue' },
  { label: 'Reach', value: '489', change: '+32.8%', icon: 'reach', tone: 'purple' },
  { label: 'Interactions', value: '75', change: '+27.1%', icon: 'heart', tone: 'blue' },
  { label: 'Profile visits', value: '74', change: '+15.6%', icon: 'profile', tone: 'purple' },
  { label: 'Engagement rate', value: '15.34%', change: '+2.9 pp', icon: 'percent', tone: 'blue' },
]

export const verifiedInteractions = [
  { label: 'Likes', value: 68 },
  { label: 'Comments', value: 1 },
  { label: 'Shares', value: 2 },
  { label: 'Saves', value: 1 },
  { label: 'Reposts', value: 1 },
  { label: 'Replies', value: 0 },
]

export const followerDemographics = {
  age: [
    { label: '13–17', value: 54 },
    { label: '18–24', value: 459 },
    { label: '25–34', value: 861 },
    { label: '35–44', value: 241 },
    { label: '45–54', value: 61 },
    { label: '55–64', value: 14 },
    { label: '65+', value: 12 },
  ],
  gender: [
    { label: 'Male', value: 110 },
    { label: 'Female', value: 30 },
    { label: 'Unknown', value: 1562 },
  ],
  countries: [
    { label: 'Bangladesh', value: 1361 },
    { label: 'India', value: 296 },
    { label: 'United States', value: 8 },
    { label: 'Indonesia', value: 6 },
    { label: 'Oman', value: 6 },
    { label: 'UAE', value: 3 },
    { label: 'Iraq', value: 3 },
    { label: 'Kuwait', value: 3 },
  ],
}

export const reachedDemographics = {
  age: [
    { label: '13–17', value: 46 },
    { label: '18–24', value: 174 },
    { label: '25–34', value: 629 },
    { label: '35–44', value: 399 },
    { label: '45–54', value: 240 },
    { label: '55–64', value: 79 },
    { label: '65+', value: 23 },
  ],
  gender: [
    { label: 'Male', value: 639 },
    { label: 'Female', value: 362 },
    { label: 'Unknown', value: 589 },
  ],
  countries: [
    { label: 'India', value: 1460 },
    { label: 'United States', value: 59 },
    { label: 'Kuwait', value: 14 },
    { label: 'United Kingdom', value: 11 },
    { label: 'Canada', value: 9 },
    { label: 'Bahrain', value: 4 },
    { label: 'Qatar', value: 4 },
    { label: 'UAE', value: 4 },
    { label: 'Bangladesh', value: 1 },
  ],
  cities: [
    { label: 'Chanda Nagar', value: 131 },
    { label: 'Hyderabad', value: 101 },
    { label: 'Visakhapatnam', value: 88 },
    { label: 'Bengaluru', value: 72 },
    { label: 'Vijayawada', value: 63 },
    { label: 'Rajahmundry', value: 42 },
    { label: 'Guntur', value: 41 },
    { label: 'Hayatnagar', value: 35 },
    { label: 'Dulapalli', value: 26 },
    { label: 'Upal', value: 25 },
  ],
}

const creatorNames = [
  'Ananya Rao', 'Rahul Mehta', 'Sana Iyer', 'Vikram Shah', 'Aarav Nair', 'Meera Joshi',
  'Ishaan Reddy', 'Diya Kapoor', 'Kabir Das', 'Nisha Menon', 'Arjun Verma', 'Tara Kulkarni',
  'Rohan Pillai', 'Zoya Khan', 'Karthik Rao', 'Maya Singh', 'Dev Patel', 'Aditi Bose',
  'Neil Thomas', 'Kiara Sethi', 'Manav Gupta', 'Pooja Shetty', 'Reyansh Roy', 'Ira Krishnan',
]
const creatorCities = [
  ['Hyderabad', 'Telangana'], ['Bengaluru', 'Karnataka'], ['Chennai', 'Tamil Nadu'], ['Mumbai', 'Maharashtra'],
  ['Pune', 'Maharashtra'], ['Visakhapatnam', 'Andhra Pradesh'], ['Vijayawada', 'Andhra Pradesh'], ['Kochi', 'Kerala'],
  ['Delhi', 'Delhi'], ['Kolkata', 'West Bengal'], ['Ahmedabad', 'Gujarat'], ['Jaipur', 'Rajasthan'],
]
const creatorCategories = ['Finance', 'Lifestyle', 'Technology', 'Food', 'Fitness', 'Education', 'Fashion', 'Travel']
const creatorLanguages = ['Telugu', 'English', 'Hindi', 'Tamil', 'Kannada', 'Malayalam', 'Bengali', 'Marathi']

export const marketplaceCreators: CreatorProfile[] = creatorNames.map((name, index) => {
  const [city, state] = creatorCities[index % creatorCities.length]
  const followers = 8200 + ((index * 7193) % 118000)
  return {
    id: `creator-${index + 1}`,
    name,
    handle: `@${name.toLowerCase().replaceAll(' ', '.')}`,
    city,
    state,
    category: creatorCategories[index % creatorCategories.length],
    language: creatorLanguages[index % creatorLanguages.length],
    followers,
    engagement: Number((3.1 + ((index * 17) % 56) / 10).toFixed(1)),
    medianViews: Math.round(followers * (0.16 + ((index * 7) % 25) / 100)),
    rate: 6000 + ((index * 2900) % 42000),
    availability: index % 5 === 0 ? 'Limited' : 'Available',
    source: 'fictional-marketplace',
  }
})

export const verifiedCreatorProfile: CreatorProfile = {
  id: 'creator-owner',
  name: 'Anil Kumar Reddy',
  handle: '@askwealthcrafter',
  city: 'Hyderabad',
  state: 'Telangana',
  category: 'Finance',
  language: 'Telugu',
  followers: 1794,
  engagement: 15.34,
  medianViews: 168.5,
  rate: 22000,
  availability: 'Available',
  source: 'verified-demo',
}

export const creators: CreatorProfile[] = [verifiedCreatorProfile, ...marketplaceCreators]

const campaignSeed = [
  ['Money habits that stick', 'FinEdge India', 'Finance', 'Hyderabad', 85000],
  ['Investing, made simple', 'FinEdge India', 'Finance', 'Bengaluru', 120000],
  ['Everyday wellness edit', 'UrbanLeaf Studio', 'Lifestyle', 'Mumbai', 64000],
  ['The mindful morning', 'UrbanLeaf Studio', 'Lifestyle', 'Pune', 52000],
  ['Smart home, smarter life', 'Nexa Living', 'Technology', 'Chennai', 98000],
  ['Local flavors, new stories', 'Curry Leaf Co.', 'Food', 'Hyderabad', 70000],
  ['Move more challenge', 'Stride India', 'Fitness', 'Bengaluru', 54000],
  ['Next-gen learning', 'BrightPath', 'Education', 'Delhi', 82000],
  ['Made for the weekend', 'Threadform', 'Fashion', 'Mumbai', 90000],
  ['Slow travel, South India', 'Roam Local', 'Travel', 'Kochi', 110000],
  ['Build your first portfolio', 'FinEdge India', 'Finance', 'Visakhapatnam', 76000],
  ['Conscious home essentials', 'UrbanLeaf Studio', 'Lifestyle', 'Pune', 68000],
] as const

export const initialCampaigns: Campaign[] = campaignSeed.map(([title, brand, category, city, budget], index) => ({
  id: `campaign-${index + 1}`,
  title,
  brand,
  ownerBrandId: demoBrandId(brand) ?? undefined,
  category,
  city,
  budget,
  creators: 3 + (index % 5),
  status: index < 4 ? 'Open' : index < 9 ? 'Active' : 'Completed',
  deadline: new Date(Date.UTC(2026, 11, 12 + (index * 3) % 16)).toISOString().slice(0, 10),
  description: `A creator-led ${category.toLowerCase()} campaign built for audiences across ${city} and nearby communities.`,
}))

export const initialApplications: Application[] = [
  { id: 'application-owner', campaignId: 'campaign-1', campaign: 'Money habits that stick', brand: 'FinEdge India', creatorId: 'creator-owner', creator: 'Anil Kumar Reddy', rate: 22000, status: 'Under review' },
  { id: 'application-1', campaignId: 'campaign-1', campaign: 'Money habits that stick', brand: 'FinEdge India', creatorId: 'creator-1', creator: 'Ananya Rao', rate: 18000, status: 'Under review' },
  { id: 'application-2', campaignId: 'campaign-3', campaign: 'Everyday wellness edit', brand: 'UrbanLeaf Studio', creatorId: 'creator-5', creator: 'Aarav Nair', rate: 14500, status: 'Shortlisted' },
  { id: 'application-3', campaignId: 'campaign-2', campaign: 'Investing, made simple', brand: 'FinEdge India', creatorId: 'creator-7', creator: 'Ishaan Reddy', rate: 22000, status: 'Accepted' },
]

export const initialContent: ContentItem[] = [
  { id: 'post-1', title: 'How to build wealth in 2025', caption: 'Three habits I wish I started sooner. #personalfinance', format: 'Reel', date: '2025-01-22', status: 'Published', mediaName: 'wealth-reel.png' },
  { id: 'post-2', title: '3 investment rules I follow', caption: 'Simple rules, long-term thinking. #investing', format: 'Reel', date: '2025-01-15', status: 'Published', mediaName: 'investment-reel.png' },
  { id: 'post-3', title: 'Budgeting for beginners', caption: 'A calmer way to plan your month. #budgeting', format: 'Reel', date: '2025-01-08', status: 'Published', mediaName: 'budget-reel.png' },
  { id: 'post-4', title: 'How I plan my monthly budget', caption: 'A simple framework for spending with intention. #budgeting #personalfinance', format: 'Carousel', date: '2026-12-09', status: 'Scheduled' },
  { id: 'post-5', title: 'Emergency fund basics', caption: 'Start with a small, repeatable goal. #moneymindset', format: 'Reel', date: '2026-12-05', status: 'Draft', approvalStatus: 'Pending review' }
]

export const simulatedAffiliateRecords = [
  { id: 'affiliate-1', campaign: 'Money habits that stick', source: 'Creator link · demo', clicks: 28, conversions: 3, commission: 7500 },
  { id: 'affiliate-2', campaign: 'Investing, made simple', source: 'Story link · demo', clicks: 16, conversions: 1, commission: 3200 },
  { id: 'affiliate-3', campaign: 'Everyday wellness edit', source: 'Creator code · demo', clicks: 41, conversions: 4, commission: 9400 },
] as const

export const initialBrandContentByBrand: Record<string, ContentItem[]> = {
  'FinEdge India': [
    { id: 'finedge-post-1', title: 'Small steps, stronger savings', caption: 'A simple monthly habit can make the future feel more in reach. #MoneyHabits', format: 'Reel', date: '2026-12-02', status: 'Published' },
    { id: 'finedge-post-2', title: 'Investing terms in plain English', caption: 'Start with the basics. Save this for your next money check-in.', format: 'Carousel', date: '2026-12-10', status: 'Scheduled' },
    { id: 'finedge-post-3', title: 'A calmer way to set a budget', caption: 'Budgeting is a plan for what matters to you.', format: 'Photo', date: '2026-12-06', status: 'Draft' },
  ],
  'UrbanLeaf Studio': [
    { id: 'urbanleaf-post-1', title: 'A slower start to the day', caption: 'Make a little room for a morning ritual that feels like yours. #SlowLiving', format: 'Reel', date: '2026-12-01', status: 'Published' },
    { id: 'urbanleaf-post-2', title: 'Thoughtful details for a softer home', caption: 'Everyday objects, chosen with care.', format: 'Carousel', date: '2026-12-11', status: 'Scheduled' },
    { id: 'urbanleaf-post-3', title: 'Weekend reset ideas', caption: 'A few small ways to make home feel more restorative.', format: 'Story', date: '2026-12-05', status: 'Draft' },
  ],
}

export const chartSeries = Array.from({ length: 60 }, (_, index) => {
  const base = 90 + ((index * 31) % 115) + Math.round(Math.sin(index / 2.4) * 34)
  const date = new Date(Date.UTC(2026, 9, 7 + index))
  return {
    isoDate: date.toISOString().slice(0, 10),
    day: date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
    views: Math.max(42, base),
    reach: Math.max(18, Math.round(base * 0.28 + ((index * 11) % 20))),
    interactions: Math.max(4, Math.round(base * 0.04 + ((index * 3) % 8))),
  }
})

export const verifiedContentPerformance = [
  { id: 'post-1', title: 'How to build wealth in 2025', format: 'Reel', views: 39746, reach: 33599, interactionRate: 1.4 },
  { id: 'post-2', title: '3 investment rules I follow', format: 'Reel', views: 1892, reach: 1562, interactionRate: 4.7 },
  { id: 'post-3', title: 'Budgeting for beginners', format: 'Reel', views: 1463, reach: 1098, interactionRate: 6.0 },
] as const

export type LifecyclePoint = { interval: string; views: number }

const lifecycleIntervals = [
  { interval: 'Day 1', share: 0.19 },
  { interval: 'Day 3', share: 0.38 },
  { interval: 'Day 7', share: 0.62 },
  { interval: 'Day 14', share: 0.83 },
  { interval: 'Day 30', share: 1 },
]

export const simulatedContentLifecycles = verifiedContentPerformance.map((post) => ({
  id: post.id,
  title: post.title,
  points: lifecycleIntervals.map(({ interval, share }) => ({ interval, views: Math.round(post.views * share) })),
}))

export const simulatedFormatPerformance = [
  { format: 'Reel', avgReach: 8420, interactionRate: 4.8, shareEfficiency: 0.9, saveEfficiency: 1.3 },
  { format: 'Carousel', avgReach: 3180, interactionRate: 5.6, shareEfficiency: 0.5, saveEfficiency: 2.1 },
  { format: 'Photo', avgReach: 1850, interactionRate: 3.7, shareEfficiency: 0.3, saveEfficiency: 0.8 },
  { format: 'Story', avgReach: 920, interactionRate: 6.2, shareEfficiency: 0.7, saveEfficiency: 0.4 },
] as const


export const weeklyHeatmap = [
  [1, 2, 1, 2, 3, 4, 5, 3],
  [2, 1, 2, 3, 4, 5, 6, 4],
  [1, 2, 2, 3, 4, 5, 5, 3],
  [2, 2, 3, 3, 4, 6, 6, 4],
  [1, 2, 2, 4, 4, 5, 6, 3],
  [1, 2, 3, 4, 5, 5, 4, 3],
  [1, 1, 2, 3, 4, 5, 5, 3],
]

export const formatINR = (amount: number) => `₹${new Intl.NumberFormat('en-IN').format(amount)}`
