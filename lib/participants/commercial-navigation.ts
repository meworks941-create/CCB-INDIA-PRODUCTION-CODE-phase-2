import { pageIndex, type Workspace } from '../entitlements/catalog.ts'
import { isReleasedWorkspacePage } from '../release-scope.ts'

export const commercialIntelligenceTabs = [
  'Health monitor', 'Budget optimizer', 'Creator matching', 'Relationships', 'Conflicts',
  'Campaign finance', 'Rate intelligence', 'Meta ads', 'Partnership ads', 'Forecasts', 'Intelligence feed',
] as const

export type CommercialIntelligenceTab = typeof commercialIntelligenceTabs[number]

const intelligenceAliases: Readonly<Record<string, CommercialIntelligenceTab>> = {
  'Campaign Analytics': 'Health monitor',
  'Campaign reporting': 'Health monitor',
  'Campaign Planner': 'Budget optimizer',
  'Creator CRM': 'Relationships',
  'Reports & Finance': 'Campaign finance',
}

export function commercialIntelligenceTab(page: string): CommercialIntelligenceTab | undefined {
  if (!isReleasedWorkspacePage(page)) return undefined
  return commercialIntelligenceTabs.find(tab => tab === page) ??
    (Object.hasOwn(intelligenceAliases, page) ? intelligenceAliases[page] : undefined)
}

export function workspacePage(side: Workspace, requestedSide: string | null, page: string | null) {
  if (requestedSide !== side || !page || !isReleasedWorkspacePage(page) || !pageIndex[side].has(page)) return 'Overview'
  if (side !== 'creator' && page === 'Creator matching') return 'Recommended Creators'
  if (page === 'Workspace' || page === 'Export' || page === 'Logout') return 'Overview'
  return page
}
