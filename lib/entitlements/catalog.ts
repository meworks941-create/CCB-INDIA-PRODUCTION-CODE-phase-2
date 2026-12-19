export type Workspace = 'creator' | 'brand' | 'agent'
export type Tier = 'free' | 'pro'
export type PlanId = `${Workspace}-${Tier}`
export const plans = {
  'creator-free': 'Creator Free', 'creator-pro': 'Creator Pro',
  'agent-free':'Agency Free','agent-pro':'Agency Pro',
  'brand-free': 'Brand Free', 'brand-pro': 'Brand Pro',
} as const satisfies Record<PlanId, string>

export type Definition = {name: string; kind: 'commercial' | 'protected'; pages: Partial<Record<Workspace, readonly string[]>>; dependencies: readonly string[]}
export const registry = {
  'SH-COPILOT': { name: 'Workspace copilot', kind: 'commercial', pages: {creator:['Copilot'],brand:['Copilot']}, dependencies: [] },
  'FUN-001': { name: 'Performance overview', kind: 'commercial', pages: {"creator":["Overview"]}, dependencies: [] },
  'FUN-002': { name: 'Growth analytics', kind: 'commercial', pages: {"creator":["Growth Analytics"]}, dependencies: [] },
  'FUN-003': { name: 'Audience demographics', kind: 'commercial', pages: {"creator":["Audience Intelligence"]}, dependencies: [] },
  'CR04': { name: 'Engagement intelligence', kind: 'commercial', pages: {"creator":["Engagement Analytics"]}, dependencies: [] },
  'FUN-004': { name: 'Content performance', kind: 'commercial', pages: {"creator":["Content Analytics"]}, dependencies: [] },
  'FUN-005': { name: 'Publishing intelligence', kind: 'commercial', pages: {"creator":["Posting Intelligence"]}, dependencies: [] },
  'CR07': { name: 'Audience quality', kind: 'commercial', pages: {"creator":["Audience Quality"]}, dependencies: [] },
  'CR08': { name: 'Growth forecast', kind: 'commercial', pages: {"creator":["Growth Forecast"]}, dependencies: [] },
  'FUN-006': { name: 'Growth goals', kind: 'commercial', pages: {"creator":["Goal planner"]}, dependencies: [] },
  'C08-CR09-CR10': { name: 'Weekly action planning', kind: 'commercial', pages: {"creator":["Weekly plan"]}, dependencies: [] },
  'FUN-007': { name: 'Content experiments', kind: 'commercial', pages: {"creator":["Experiment lab"]}, dependencies: [] },
  'FUN-008': { name: 'Content Studio', kind: 'commercial', pages: {"creator":["Content Studio","Drafts","Published Content","Content Calendar"],"brand":["Content Studio","Drafts","Published Content","Content Calendar"]}, dependencies: [] },
  'FUN-009': { name: 'Opportunity discovery and applications', kind: 'commercial', pages: {"creator":["Brand Opportunities","Campaigns","Opportunities"]}, dependencies: [] },
  'FUN-011': { name: 'Pricing intelligence', kind: 'commercial', pages: {"creator":["Pricing"]}, dependencies: [] },
  'FUN-012': { name: 'Quotation tools', kind: 'commercial', pages: {"creator":["Quotations"]}, dependencies: [] },
  'FUN-014': { name: 'Expense and profitability analysis', kind: 'commercial', pages: {"creator":["Profitability"]}, dependencies: [] },
  'FUN-015': { name: 'Collaboration passport', kind: 'commercial', pages: {"creator":["Passport"]}, dependencies: [] },
  'FUN-016': { name: 'Portfolio builder', kind: 'commercial', pages: {"creator":["Portfolio Builder"]}, dependencies: [] },
  'FUN-017': { name: 'Campaign performance reports', kind: 'commercial', pages: {"creator":["Reports","Reports & portfolio"]}, dependencies: [] },
  'FUN-018': { name: 'Media kit builder', kind: 'commercial', pages: {"creator":["Media Kit"]}, dependencies: [] },
  'FUN-020': { name: 'Negotiation templates', kind: 'commercial', pages: {"creator":["Templates"]}, dependencies: [] },
  'FUN-050': { name: 'Availability intelligence', kind: 'commercial', pages: {"creator":["Capacity"]}, dependencies: [] },
  'FUN-051': { name: 'Portfolio analytics', kind: 'commercial', pages: {"creator":["Portfolio activity"]}, dependencies: [] },
  'C17-CR-NEW01': { name: 'Potential market finder', kind: 'commercial', pages: {"creator":["Potential Market Finder"]}, dependencies: [] },
  'C18-CR-NEW02': { name: 'Private improvement plan', kind: 'commercial', pages: {"creator":["Areas to Improve"]}, dependencies: [] },
  'B01': { name: 'Brand dashboard', kind: 'commercial', pages: {"brand":["Overview"]}, dependencies: [] },
  'FUN-021': { name: 'Creator discovery', kind: 'commercial', pages: {"brand":["Discover Creators"]}, dependencies: [] },
  'FUN-022': { name: 'Recommended creator cards', kind: 'commercial', pages: {"brand":["Recommended Creators"]}, dependencies: ['FUN-024'] },
  'FUN-024': { name: 'Creator matching', kind: 'commercial', pages: {"brand":["Creator matching"]}, dependencies: [] },
  'FUN-023': { name: 'Shortlists and comparisons', kind: 'commercial', pages: {"brand":["Creator Comparison","Saved Creators"]}, dependencies: [] },
  'B05': { name: 'Creator evaluation', kind: 'commercial', pages: {"brand":["Creator Evaluation"]}, dependencies: [] },
  'FUN-025': { name: 'Campaign creation and management', kind: 'commercial', pages: {"brand":["Campaigns"]}, dependencies: [] },
  'FUN-026': { name: 'Application selection and invitations', kind: 'commercial', pages: {"brand":["Applications"]}, dependencies: [] },
  'FUN-027': { name: 'Campaign budget planning', kind: 'commercial', pages: {"brand":["Campaign Planner","Budget optimizer"]}, dependencies: [] },
  'FUN-028': { name: 'Budget forecasts', kind: 'commercial', pages: {"brand":["Forecasts"]}, dependencies: [] },
  'FUN-029': { name: 'Campaign health', kind: 'commercial', pages: {"brand":["Health monitor","Campaign Analytics"]}, dependencies: [] },
  'FUN-030': { name: 'Creator relationship intelligence', kind: 'commercial', pages: {"brand":["Relationships","Creator CRM"]}, dependencies: [] },
  'FUN-031': { name: 'Conflict analysis', kind: 'commercial', pages: {"brand":["Conflicts"]}, dependencies: [] },
  'FUN-033': { name: 'Advertising analytics', kind: 'commercial', pages: {"brand":["Meta ads"]}, dependencies: [] },
  'FUN-034': { name: 'Partnership advertising', kind: 'commercial', pages: {"creator":["Partnership ads & actions"],"brand":["Partnership ads"]}, dependencies: [] },
  'FUN-035': { name: 'Campaign reporting', kind: 'commercial', pages: {"brand":["Campaign reporting","Affiliate & Attribution"]}, dependencies: [] },
  'FUN-036': { name: 'Brand intelligence feed', kind: 'commercial', pages: {"brand":["Intelligence feed"]}, dependencies: [] },
  'FUN-037': { name: 'Rate intelligence', kind: 'commercial', pages: {"brand":["Rate intelligence"]}, dependencies: [] },
  'FUN-046': { name: 'Workspace export', kind: 'commercial', pages: {"creator":["Export"],"brand":["Export"]}, dependencies: [] },
  'FUN-039': { name: 'Workspace navigation', kind: 'protected', pages: {"creator":["Workspace","Growth & experiments","Pricing & quotes"],"brand":["Workspace"]}, dependencies: [] },
  'FUN-040': { name: 'Identity and account security', kind: 'protected', pages: {"creator":["Settings","Logout"],"brand":["Settings","Logout"]}, dependencies: [] },
  'FUN-019': { name: 'Account notifications', kind: 'protected', pages: {"creator":["Notifications"],"brand":["Notifications"]}, dependencies: [] },
  'E01': { name: 'Workspace access requests', kind: 'protected', pages: {"creator":["Access requests"],"brand":["Access requests"]}, dependencies: [] },
  'E02': { name: 'Connections and blocking', kind: 'protected', pages: {"creator":["Connections"],"brand":["Connections"]}, dependencies: [] },
  'E03': { name: 'Participant messaging', kind: 'protected', pages: {"creator":["Messages"],"brand":["Messages"]}, dependencies: [] },
  'E04': { name: 'Verified reviews', kind: 'protected', pages: {"creator":["Reviews"],"brand":["Reviews"]}, dependencies: [] },
  'E05': { name: 'Reporting and moderation notices', kind: 'protected', pages: {"creator":["Safety reports"],"brand":["Safety reports"]}, dependencies: [] },
  'E07': { name: 'Subscription management', kind: 'protected', pages: {"creator":["Subscription"],"brand":["Subscription"]}, dependencies: [] },
  'FUN-049': { name: 'Contractual fulfillment', kind: 'protected', pages: {"creator":["Collaborations","Deals & availability","Content Approvals"],"brand":["Collaborations","Deals & availability","Content Approvals","Campaign Payments"]}, dependencies: [] },
  'FUN-013': { name: 'Earnings and invoice obligations', kind: 'protected', pages: {"creator": ["Earnings", "Earnings & invoices"]}, dependencies: [] },
  'FUN-032': { name: 'Campaign financial records', kind: 'protected', pages: {"brand": ["Reports & Finance", "Campaign finance"]}, dependencies: [] },
  'E06': { name: 'Profile transparency', kind: 'protected', pages: {"creator": ["View as Brand"]}, dependencies: [] },
  'FUN-044': { name: 'Sharing and revocation', kind: 'protected', pages: {"creator": ["My Portfolio", "Sharing"]}, dependencies: [] },
  'FUN-010': { name: 'Application and deal history', kind: 'protected', pages: {"creator": ["My Applications"]}, dependencies: [] },
  'FUN-045': { name: 'Published media kit', kind: 'protected', pages: {"creator":["Published kit"],"brand":["Published kit"]}, dependencies: [] },
  'FUN-038': { name: 'Deliverable reviews', kind: 'protected', pages: {"creator":["Deliverable reviews"],"brand":["Deliverable reviews"]}, dependencies: [] },
} as const satisfies Record<string, Definition>
export type Feature = keyof typeof registry
export const features = Object.keys(registry) as Feature[]
const definitions=new Map<Feature,Definition>(features.map(id=>{const def:Definition=registry[id];return [id,{...def,pages:{...def.pages,agent:def.pages.brand}}]}))
export const definition = (id: Feature): Definition => definitions.get(id)!
type Commercial<W extends Workspace> = { [K in Feature]: typeof registry[K]['kind'] extends 'commercial'
  ? W extends keyof typeof registry[K]['pages'] ? K : never : never }[Feature]
export type Allocation = Readonly<{free: boolean; pro: boolean}>
export type Configuration = { [W in Workspace]: Readonly<Record<Commercial<W extends 'agent'?'brand':W>, Allocation>> }

// Working allocations for the development application. Commercial release requires owner review.
export const creatorFeatures = {
  'SH-COPILOT': {free:true, pro:true},
  'FUN-001': { free: true, pro: true },
  'FUN-002': { free: true, pro: true },
  'FUN-003': { free: true, pro: true },
  'CR04': { free: true, pro: true },
  'FUN-004': { free: true, pro: true },
  'FUN-005': { free: true, pro: true },
  'CR07': { free: true, pro: true },
  'CR08': { free: true, pro: true },
  'FUN-006': { free: true, pro: true },
  'C08-CR09-CR10': { free: true, pro: true },
  'FUN-007': { free: true, pro: true },
  'FUN-008': { free: true, pro: true },
  'FUN-009': { free: true, pro: true },
  'FUN-011': { free: true, pro: true },
  'FUN-012': { free: true, pro: true },
  'FUN-014': { free: true, pro: true },
  'FUN-015': { free: true, pro: true },
  'FUN-016': { free: true, pro: true },
  'FUN-017': { free: true, pro: true },
  'FUN-018': { free: true, pro: true },
  'FUN-020': { free: true, pro: true },
  'FUN-050': { free: true, pro: true },
  'FUN-051': { free: true, pro: true },
  'C17-CR-NEW01': { free: true, pro: true },
  'C18-CR-NEW02': { free: true, pro: true },
  'FUN-034': { free: true, pro: true },
  'FUN-046': { free: true, pro: true },
} satisfies Configuration['creator']
export const brandFeatures = {
  'SH-COPILOT': {free:true, pro:true},
  'FUN-008': { free: true, pro: true },
  'B01': { free: true, pro: true },
  'FUN-021': { free: true, pro: true },
  'FUN-022': { free: true, pro: true },
  'FUN-024': { free: true, pro: true },
  'FUN-023': { free: true, pro: true },
  'B05': { free: true, pro: true },
  'FUN-025': { free: true, pro: true },
  'FUN-026': { free: true, pro: true },
  'FUN-027': { free: true, pro: true },
  'FUN-028': { free: true, pro: true },
  'FUN-029': { free: true, pro: true },
  'FUN-030': { free: true, pro: true },
  'FUN-031': { free: true, pro: true },
  'FUN-033': { free: true, pro: true },
  'FUN-034': { free: true, pro: true },
  'FUN-035': { free: true, pro: true },
  'FUN-036': { free: true, pro: true },
  'FUN-037': { free: true, pro: true },
  'FUN-046': { free: true, pro: true },
} satisfies Configuration['brand']
// Each Agency allocation is an independent row, with the same initial development defaults.
export const agentFeatures = {
  'SH-COPILOT': {free:true, pro:true},
  'FUN-008': { free: true, pro: true },
  'B01': { free: true, pro: true },
  'FUN-021': { free: true, pro: true },
  'FUN-022': { free: true, pro: true },
  'FUN-024': { free: true, pro: true },
  'FUN-023': { free: true, pro: true },
  'B05': { free: true, pro: true },
  'FUN-025': { free: true, pro: true },
  'FUN-026': { free: true, pro: true },
  'FUN-027': { free: true, pro: true },
  'FUN-028': { free: true, pro: true },
  'FUN-029': { free: true, pro: true },
  'FUN-030': { free: true, pro: true },
  'FUN-031': { free: true, pro: true },
  'FUN-033': { free: true, pro: true },
  'FUN-034': { free: true, pro: true },
  'FUN-035': { free: true, pro: true },
  'FUN-036': { free: true, pro: true },
  'FUN-037': { free: true, pro: true },
  'FUN-046': { free: true, pro: true },
} satisfies Configuration['agent']
export const developmentConfiguration: Configuration = {creator: creatorFeatures, brand: brandFeatures,agent:agentFeatures}
export const policyVersion = 'e07.1'
export const releaseApproved: boolean = false
export const pageIndex: Record<Workspace, Map<string, Feature>> = { creator: new Map(), brand: new Map(),agent:new Map() }
for (const id of features) for (const workspace of ['creator','brand','agent'] as const) {
  for (const page of definition(id).pages[workspace] ?? []) {
    if (pageIndex[workspace].has(page)) throw Error('Duplicate entitlement surface ' + page)
    pageIndex[workspace].set(page, id)
  }
}
