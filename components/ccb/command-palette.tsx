'use client'
import { releaseScope, isReleasedWorkspacePage } from '@/lib/release-scope'
import { useVisibleCreators, ConnectionActions } from './connections'

import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { ArrowRight, BarChart3, FileText, Megaphone, Search, Users, X } from 'lucide-react'
import {usePlan} from './subscription'
import { portfolioOwner } from '@/lib/portfolio-consumers'
import { buildIndex, retrieve, orderHits } from '@/lib/discovery/search'
import { discoveryRows } from '@/lib/discovery/projection'
import { kolkataToday } from './insight-kit'
import type { PortfolioProjection } from '@/lib/portfolio-projection'
import { type Campaign, type ContentItem, type WorkspaceRole } from '@/lib/ccb-data'

type CommandResult = { label: string; detail: string; page: string; query?: string; group: string }

type CommandPaletteProps = {
  brandPortfolio: PortfolioProjection | null
  open: boolean
  role: WorkspaceRole
  brandName: string
  currentPage: string
  campaigns: Campaign[]
  content: ContentItem[]
  recentPages: string[]
  onClose: () => void
  onNavigate: (page: string, query?: string) => void
}

const creatorPages = ['Overview', 'Growth Analytics', 'Growth Forecast', 'Audience Intelligence', 'Engagement Analytics', 'Content Analytics', 'Posting Intelligence', 'Audience Quality', 'Potential Market Finder', 'Areas to Improve', 'Content Studio', 'Content Calendar', 'Drafts', 'Published Content', 'Brand Opportunities', 'My Applications', 'Collaborations', 'Earnings', 'My Portfolio', 'Media Kit', 'Reports', 'Notifications', 'Settings']
const brandPages = ['Overview', 'Discover Creators', 'Recommended Creators', 'Creator Comparison', 'Creator Evaluation', 'Saved Creators', 'Campaigns', 'Applications', 'Campaign Planner', 'Campaign Analytics', 'Collaborations', 'Content Studio', 'Content Calendar', 'Drafts', 'Published Content', 'Creator CRM', 'Content Approvals', 'Affiliate & Attribution', 'Reports & Finance', 'Notifications', 'Settings']

export function CommandPalette({ brandPortfolio, open, role, brandName, currentPage, campaigns, content, recentPages, onClose, onNavigate }: CommandPaletteProps) {
  const access=usePlan()
  const marketplaceCreators = useVisibleCreators()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const day = kolkataToday()
  const directory = useMemo(() => open && access.feature('FUN-021').allowed && role === 'brand' ? buildIndex(discoveryRows(brandName, marketplaceCreators, brandPortfolio, portfolioOwner, day)) : [], [access,open, role, brandName, brandPortfolio, day, marketplaceCreators])
  const results = useMemo<CommandResult[]>(() => {
    const normalized = query.trim().toLowerCase()
    if (!normalized) {
      const recent: CommandResult[] = recentPages.filter((page, index) => page !== currentPage && recentPages.indexOf(page) === index && isReleasedWorkspacePage(page)).slice(0, 5).map((page) => ({ label: page, detail: 'Recently visited', page, group: 'Recent' }))
      return [...recent, { label: role === 'creator' ? 'Search creator analytics' : 'Search creators', detail: role === 'creator' ? 'Open your intelligence workspace' : 'Find creators by category, city or language', page: role === 'creator' ? 'Growth Analytics' : 'Discover Creators', group: 'Quick action' }]
    }
    const routes = (role === 'creator' ? creatorPages : brandPages).filter((page) => isReleasedWorkspacePage(page) && page.toLowerCase().includes(normalized)).map((page) => ({ label: page, detail: `Open ${page.toLowerCase()} workspace`, page, group: 'Pages' }))
    const creatorResults: CommandResult[] = orderHits(retrieve(directory, normalized).hits, 'relevance').slice(0, 4).map(({ item: { row } }) => ({
      label: row.name, detail: row.source === 'published' ? 'Published portfolio' : row.fields.location.join(', '),
      page: 'Discover Creators', query: row.handle, group: 'Creators',
    }))
    const campaignResults: CommandResult[] = campaigns.filter((campaign) => (role !== 'brand' || campaign.brand === brandName) && `${campaign.title} ${campaign.brand} ${campaign.category} ${campaign.city}`.toLowerCase().includes(normalized)).slice(0, 4).map((campaign) => ({ label: campaign.title, detail: `${campaign.brand} · ${campaign.category} · ${campaign.city}`, page: role === 'creator' ? 'Brand Opportunities' : 'Campaigns', query: campaign.title, group: 'Campaigns' }))
    const contentResults: CommandResult[] = content.filter((item) => `${item.title} ${item.caption} ${item.format} ${item.status}`.toLowerCase().includes(normalized)).slice(0, 4).map((item) => ({ label: item.title, detail: `${item.format} · ${item.status} · ${item.date}`, page: item.status === 'Published' && releaseScope.instagramPublishing ? 'Published Content' : item.status === 'Draft' ? 'Drafts' : 'Content Studio', query: item.title, group: 'Content' }))
    const utilityResults = ['Reports', 'Reports & Finance', 'Campaign Analytics', 'Notifications', 'Settings'].filter((page) => page.toLowerCase().includes(normalized) && (role === 'brand' ? page !== 'Reports' : page !== 'Reports & Finance' && page !== 'Campaign Analytics')).map((page) => ({ label: page, detail: 'Open workspace', page, group: 'Pages' }))
    return [...routes, ...creatorResults, ...campaignResults, ...contentResults, ...utilityResults].slice(0, 10)
  }, [directory, brandName, campaigns, content, currentPage, query, recentPages, role])

  useEffect(() => setActiveIndex(0), [query])

  if (!open) return null

  const openResult = (result: CommandResult) => { onNavigate(result.page, result.query); setQuery(''); setActiveIndex(0); onClose() }
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') { setQuery(''); onClose() }
    if (event.key === 'ArrowDown' && results.length) { event.preventDefault(); setActiveIndex((index) => (index + 1) % results.length) }
    if (event.key === 'ArrowUp' && results.length) { event.preventDefault(); setActiveIndex((index) => (index - 1 + results.length) % results.length) }
    if (event.key === 'Enter' && !event.nativeEvent.isComposing && event.keyCode !== 229 && results[activeIndex]) { event.preventDefault(); openResult(results[activeIndex]) }
  }

  const icons = { Pages: BarChart3, Recent: FileText, 'Quick action': Search, Creators: Users, Campaigns: Megaphone, Content: FileText }
  return <div className="command-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) { setQuery(''); onClose() } }}><section className="command-dialog" role="dialog" aria-modal="true" aria-labelledby="command-title"><div className="command-search-row"><Search aria-hidden="true" /><label className="sr-only" htmlFor="global-command-search">Search creators, campaigns, reports and content</label><input id="global-command-search" autoFocus value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={handleKeyDown} placeholder="Search creators, campaigns, reports and content…" /><kbd>ESC</kbd><button className="command-close" aria-label="Close search" onClick={() => { setQuery(''); onClose() }}><X /></button></div><div className="command-title-row"><h2 id="command-title">{query ? 'Search results' : 'Quick navigation'}</h2><span>⌘ K / Ctrl K</span></div><div className="command-results" role="listbox" aria-label="Search results">{results.length ? results.map((item, index) => { const Icon = icons[item.group as keyof typeof icons] ?? ArrowRight; return <button type="button" role="option" aria-selected={index === activeIndex} className={`command-result ${index === activeIndex ? 'active' : ''}`} key={`${item.group}-${item.label}`} onMouseEnter={() => setActiveIndex(index)} onClick={() => openResult(item)}><span className="command-result-icon"><Icon aria-hidden="true" /></span><span className="command-result-copy"><strong>{item.label}</strong><small>{item.detail}</small></span><span className="command-result-group">{item.group}</span><ArrowRight className="command-result-arrow" aria-hidden="true" /></button> }) : <div className="empty-state"><div><strong>No results found</strong>Try a creator, campaign, report or content title.</div></div>}</div><div className="command-footer"><span>Search is scoped to the current {role === 'brand' ? `${brandName} ` : ''}demo workspace.</span><span><kbd>↑</kbd><kbd>↓</kbd> browse <kbd>↵</kbd> open</span></div></section></div>
}

