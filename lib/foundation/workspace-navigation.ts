import { pageIndex, type Workspace } from '../entitlements/catalog.ts'
import { commercialIntelligenceTab } from '../participants/commercial-navigation.ts'
import { isReleasedWorkspacePage } from '../release-scope.ts'

const routeActions = new Set(['Export','Logout','Workspace','Published kit'])
const additions: Partial<Record<Workspace, readonly string[]>> = {agent:['Discover Brands']}
export function authenticatedPages(side: Workspace) {
  return [...pageIndex[side].keys(),...(additions[side] ?? [])]
    .filter(page=>isReleasedWorkspacePage(page)&&!routeActions.has(page))
}
export function authenticatedPage(side: Workspace, page?: string) {
  if(side!=='creator'&&page&&['profile','my profile','professional profile',side==='agent'?'agency profile':'brand profile'].includes(page.trim().toLowerCase()))return 'Settings'
  return page && authenticatedPages(side).includes(page) ? page : 'Overview'
}
export function workspaceHref(id: string, page = 'Overview') {
  return '/?'+new URLSearchParams({participant:id,page})
}
export function needsProfessionalDirectory(page: string) {
  return ['Connections','Discover Creators','Discover Brands'].includes(page)
}
export function isCommercialIntelligence(side: Workspace, page: string) {
  return side!=='creator' && page!=='Creator matching' && !!commercialIntelligenceTab(page)
}
