'use client'
import { ReputationSection } from './reputation'
import { useVisibleCreators, ConnectionActions } from './connections'

import { useMemo, useState, type ReactNode } from 'react'
import { portfolioOwner } from '@/lib/portfolio-consumers'
import type { PortfolioProjection } from '@/lib/portfolio-projection'
import { audienceFields, dimensions, discoveryRows, quantities, type Dimension, type Quantity, type DiscoveryRow } from '@/lib/discovery/projection'
import { buildIndex, retrieve, orderHits, pageOf, type SearchFilters, type Sort } from '@/lib/discovery/search'
import { kolkataToday } from './insight-kit'

const fieldLabels = { category: 'Category', language: 'Language', location: 'Creator location', skill: 'Skills', service: 'Formats and services', availability: 'Declared availability' }
const numberLabels = { followers: 'Followers', engagement: 'Interactions per 100 reached', views: 'Account views', reach: 'Accounts reached', reelViews: 'Median Reel views at seven days', rate: 'Demo listing rate (₹)' }
const audienceLabels = { audienceCountries: 'Follower country', audienceCities: 'Follower city', audienceAges: 'Follower age' }
type Props = { brand: string; portfolio: PortfolioProjection | null; query: string; setQuery: (s: string) => void
  saved: string[]; compared: string[]; save: (id: string) => void; compare: (id: string) => void; open: (id: string) => void; campaign: ReactNode }

export function CreatorSearch(props: Props) {
  const marketplaceCreators = useVisibleCreators()
  const { brand,portfolio,query,setQuery } = props
  const day = kolkataToday()
  const index = useMemo(() => buildIndex(discoveryRows(brand,marketplaceCreators,portfolio,portfolioOwner,day)),[brand,portfolio,day,marketplaceCreators])
  const [filters,setFilters] = useState<SearchFilters>({})
  const [sort,setSort] = useState<Sort>('relevance')
  const [page,setPage] = useState(1)
  const [table,setTable] = useState(false)
  const [previous,setPrevious] = useState(index)
  if (previous !== index) { setPrevious(index); setFilters({}); setSort('relevance'); setPage(1) }
  const [previousQuery,setPreviousQuery] = useState(query)
  if (previousQuery !== query) { setPreviousQuery(query); setPage(1) }
  const result = useMemo(() => retrieve(index,query,filters),[index,query,filters])
  const ordered = useMemo(() => orderHits(result.hits,sort),[result,sort])
  const shown = pageOf(ordered,page)
  const availableNumbers = useMemo(() => quantities.filter(k => index.some(item => item.row.values[k] !== undefined)),[index])
  const options = useMemo(() => Object.fromEntries(audienceFields.map(k => [k,[...new Set(index.flatMap(i => i.row.audience[k]?.map(s => s.label) ?? []))].sort()])),[index])
  const change = (f: SearchFilters) => { setFilters(f); setPage(1) }
  const toggle = (key: Dimension,value: string) => {
    const before = filters.choices?.[key] ?? []
    change({ ...filters, choices: { ...filters.choices,[key]: before.includes(value) ? before.filter(v => v !== value) : [...before,value] } })
  }
  const range = (k: Quantity,which: 'min'|'max',n?: number) => change({ ...filters,ranges: { ...filters.ranges,[k]: { ...filters.ranges?.[k],[which]: n } } })
  const reset = () => { change({}); setQuery(''); setSort('relevance') }
  const active: { label: string; remove: () => void }[] = []
  for (const k of dimensions) for (const v of filters.choices?.[k] ?? []) active.push({ label: fieldLabels[k]+' '+v,remove: () => toggle(k,v) })
  for (const k of quantities) for (const bound of ['min','max'] as const) {
    const value = filters.ranges?.[k]?.[bound]
    if (value !== undefined) active.push({ label: numberLabels[k]+' '+bound+' '+value, remove: () => range(k,bound) })
  }
  const dropAudience = (k: typeof audienceFields[number]) => { const audience = { ...filters.audience }; delete audience[k]; change({ ...filters,audience }) }
  for (const k of audienceFields) if (filters.audience?.[k]) active.push({ label: audienceLabels[k]+' '+filters.audience[k]?.label, remove: () => dropAudience(k) })
  const actions = (r: DiscoveryRow) => <div className="creator-card-actions-buttons"><ConnectionActions id={r.id}/><button className="small-button" aria-pressed={props.saved.includes(r.id)} disabled={props.saved.includes(r.id)} onClick={() => props.save(r.id)}>{props.saved.includes(r.id) ? 'Saved' : 'Save'}</button>
      <button className="small-button" aria-pressed={props.compared.includes(r.id)} onClick={() => props.compare(r.id)}>{props.compared.includes(r.id) ? 'Compared' : 'Compare'}</button>
      <button className="small-button primary" onClick={() => props.open(r.id)}>{r.source === 'published' ? 'View portfolio' : 'View profile'}</button></div>
  return <section className="panel b02-search">
    <div className="b02-controls"><label className="search-box"><input type="search" maxLength={256} aria-label="Search creators" placeholder="Name, @username, language or expertise" value={query} onChange={e => setQuery(e.target.value)} /></label>
      <label>Sort by <select value={sort} onChange={e => { setSort(e.target.value as Sort); setPage(1) }}>
        <option value="relevance">Relevance</option><option value="name">Name</option>{availableNumbers.map(k => <option key={k} value={k}>{numberLabels[k]} · {k === 'rate' ? 'lowest first' : 'highest first'}</option>)}</select></label>
      <button className="small-button" onClick={() => setTable(!table)}>{table ? 'Grid view' : 'Table view'}</button></div>
    <details className="b02-filters"><summary>Filters{active.length ? ' ('+active.length+')' : ''}</summary>
      <div className="b02-fields">{dimensions.map(k => {
        const counts = result.facets[k]
        const values = [...new Set([...counts.keys(),...(filters.choices?.[k] ?? [])])].sort()
        return values.length > 0 && <fieldset key={k}><legend>{fieldLabels[k]}</legend>{values.map(v => <label key={v}><input type="checkbox" checked={filters.choices?.[k]?.includes(v) ?? false} onChange={() => toggle(k,v)} /> {v} ({counts.get(v) ?? 0})</label>)}</fieldset>
      })}</div>
      <div className="b02-fields">{availableNumbers.map(k => <fieldset key={k}><legend>{numberLabels[k]}</legend>{(k !== 'followers' && k !== 'rate') && <small>Organic · previous 30 complete days</small>}{(['min','max'] as const).map(b => <label key={b}>{b === 'min' ? 'Minimum' : 'Maximum'} <input aria-label={b+' '+k} type="number" min="0" step={k === 'followers' ? '1' : 'any'} value={filters.ranges?.[k]?.[b] ?? ''} onChange={e => range(k,b,e.target.value === '' ? undefined : e.target.valueAsNumber)} /></label>)}</fieldset>)}</div>
      {audienceFields.some(k => options[k].length) && <><p>Each follower segment is checked independently.</p><div className="b02-fields">{audienceFields.filter(k => options[k].length).map(k => <fieldset key={k}><legend>{audienceLabels[k]}</legend><select aria-label={audienceLabels[k]} value={filters.audience?.[k]?.label ?? ''} onChange={e => e.target.value ? change({ ...filters,audience: { ...filters.audience,[k]: { label:e.target.value,percent:filters.audience?.[k]?.percent ?? 0 } } }) : dropAudience(k)}><option value="">Any</option>{options[k].map(v => <option key={v}>{v}</option>)}</select>
      {filters.audience?.[k] && <label>Minimum share (%) <input type="number" min="0" max="100" step="any" value={filters.audience[k]?.percent} onChange={e => change({ ...filters,audience: { ...filters.audience,[k]: { label:filters.audience![k]!.label,percent:Number(e.target.value) } } })}/></label>}</fieldset>)}</div></>}
      <p className="field-hint">Analytics filters appear when compatible measurements are shared. Listing rates are indicative. Availability describes the profile’s declaration.</p>
    </details>
    {(active.length > 0 || query) && <div className="selected-filter-chips">{query && <button onClick={() => setQuery('')}>{query} ×</button>}{active.map(a => <button key={a.label} onClick={a.remove}>{a.label} ×</button>)}<button onClick={reset}>Clear all</button></div>}
    {result.error && <p role="alert">{result.error}</p>}
    <div className="b02-controls"><strong aria-live="polite">{ordered.length} profiles</strong>{props.campaign}</div>
    {table ? <div className="table-wrap"><table className="data-table"><caption className="sr-only">Creator search results</caption><thead><tr>{['Creator','Location','Followers','Actions'].map(t => <th key={t}>{t}</th>)}</tr></thead><tbody>{shown.rows.map(({item:{row:r}}) => <tr key={r.id}><th>{r.name}<small className="table-subline">{r.source === 'sample' ? 'Fictional profile' : 'Published portfolio'}</small></th><td>{r.fields.location.join(', ') || 'Unavailable'}</td><td>{r.values.followers?.toLocaleString('en-IN') ?? 'Unavailable'}</td><td><ReputationSection compact party={{ side: 'creator', id: r.id }}/>{actions(r)}</td></tr>)}</tbody></table></div> : <div className="creator-grid">{shown.rows.map(({item:{row:r}}) => <article className="creator-card" key={r.id}><div className="creator-main"><h3>{r.name}</h3><p>{r.handle} · {r.source === 'sample' ? 'Fictional profile' : 'Published portfolio'}</p></div>
      <ReputationSection compact party={{ side: 'creator', id: r.id }}/><p>{[...r.fields.category,...r.fields.language,...r.fields.location].join(' · ')}</p>
      <p>{r.values.followers === undefined ? 'Followers unavailable' : r.values.followers.toLocaleString('en-IN')+' followers'}</p>
      <small>{[...r.fields.availability, ...(['rate','engagement','reach','views','reelViews'] as const).flatMap(k => r.values[k] === undefined ? [] : [numberLabels[k]+' '+r.values[k]!.toLocaleString('en-IN')])].join(' \u00b7 ')}</small>{actions(r)}</article>)}</div>}
    {!ordered.length && !result.error && <p className="empty-state">No creators match. Try another name or clear a filter.</p>}
    {shown.pages > 0 && <nav className="b02-controls" aria-label="Creator result pages"><button className="small-button" disabled={shown.page === 1} onClick={() => setPage(shown.page-1)}>Previous</button><span>Page {shown.page} of {shown.pages}</span><button className="small-button" disabled={shown.page === shown.pages} onClick={() => setPage(shown.page+1)}>Next</button></nav>}
  </section>
}
