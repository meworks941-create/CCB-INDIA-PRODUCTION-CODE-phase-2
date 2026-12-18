'use client'

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { legacyProfile } from '@/lib/audience/adapters'
import { followerDemographics, reachedDemographics, verifiedCreatorProfile } from '@/lib/ccb-data'
import { objectives } from '@/lib/content-intelligence/contracts'
import { readExperiments } from '@/lib/content-experiments/contracts'
import { familyLabels, metrics, type Family, type Inputs, type Metric } from '@/lib/market-finder/contracts'
import { evaluateMarkets, explainOpportunity, type Opportunity } from '@/lib/market-finder/engine'
import { marketExample } from '@/lib/market-finder/example'
import { restoreMarkets, saveMarketReference } from '@/lib/market-finder/persistence'
import { confirmMarketExperiment, marketExperimentId, suggestedDates } from '@/lib/market-finder/workflow'
import type { PortfolioProfile } from '@/lib/portfolio-data'
import type { ProfessionalDemoState } from '@/lib/professional-data'
import { ownProfile } from './content-intelligence'
import { audienceTargetStorageKey } from './audience-intelligence'
import { countryCodes } from '@/lib/audience/contracts'
import { DataSelect, EmptyState, Explainer, Footnote, Headline, Section } from './insight-kit'
import css from './market-finder.module.css'

const owner = verifiedCreatorProfile.id
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' })
const examples = [{ value: 'example', label: 'Controlled market example' }] as const
const realAudience = legacyProfile({ account: owner, label: 'Your account', provider: 'meta-instagram (local authorized sample)',
  sources: { followers: followerDemographics, reached: reachedDemographics } })

function ReviewForm({ row, today, onConfirm, onCancel }: {
  row: Opportunity
  today: string
  onConfirm: (dates: ReturnType<typeof suggestedDates>) => void
  onCancel: () => void
}) {
  const plan = row.experiment!
  const dates = suggestedDates(today)
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    onConfirm({ start: String(form.get('start')), end: String(form.get('end')), target: Number(form.get('target')) })
  }
  return <form className={css.review} onSubmit={submit}>
    <h3>Review experiment</h3>
    <p>Compare {plan.variants[1].label} with {plan.variants[0].label}. {plan.constraint}</p>
    <p>Primary measure: {objectives[plan.metric].label} at {plan.age} hours. Planned posts are a collection goal.</p>
    <div className={css.controls}>
      <label className="ix-field">Start<input className="ix-select" name="start" type="date" defaultValue={dates.start} min={today} required /></label>
      <label className="ix-field">End<input className="ix-select" name="end" type="date" defaultValue={dates.end} min={today} required /></label>
      <label className="ix-field">Posts per variation<input className="ix-select" name="target" type="number" min={3} max={100} defaultValue={dates.target} required /></label>
    </div>
    <div className={css.actions}><button className="small-button primary" type="submit">Confirm and create experiment</button>
      <button className="small-button" type="button" onClick={onCancel}>Cancel review</button></div>
  </form>
}

export function MarketFinder({ portfolio, professional, now, onChange, onNavigate, onToast }: {
  portfolio: PortfolioProfile
  professional: ProfessionalDemoState
  now: string
  onChange: (update: (previous: ProfessionalDemoState) => ProfessionalDemoState) => void
  onNavigate: (page: string, query?: string) => void
  onToast: (text: string) => void
}) {
  const [mode, setMode] = useState<'' | 'example'>('')
  const [filter, setFilter] = useState<Family | 'all'>('all')
  const [savedOnly, setSavedOnly] = useState(false)
  const [sort, setSort] = useState<'priority' | 'name'>('priority')
  const [metric, setMetric] = useState<Metric>('engagement')
  const [review, setReview] = useState<string | null>(null)
  const [references, setReferences] = useState<ReturnType<typeof restoreMarkets>>(new Map())
  const [countryTargets, setCountryTargets] = useState<string[]>([])
  const asOf = day.format(new Date(now))
  const input = useMemo<Inputs>(() => {
    if (mode === 'example') return { ...marketExample(owner, asOf, now), metric }
    const bind = <T,>(value: T) => ({ ownerId: owner, accountId: owner, value })
    // The existing local analytics source is available for resolution. This does not imply a live provider connection.
    return { identity: { ownerId: owner, accountId: owner, mode: 'account' }, actorId: owner, role: 'creator',
      connected: true, asOf, now, metric, audience: bind(realAudience),
      content: bind({ profile: ownProfile, provider: 'meta-instagram (local authorized sample)', apiVersion: null }),
      capabilities: bind({ topic: portfolio.categories, language: portfolio.languages }),
      interests: countryTargets.map(label => ({ family: 'geography', dimension: 'country', label })),
    }
  }, [asOf, now, metric, mode, portfolio.categories, portfolio.languages, countryTargets])
  const model = useMemo(() => evaluateMarkets(input), [input])
  const records = useMemo(() => new Set(readExperiments(professional.experimentLab)
    .filter(record => record.account === input.identity.accountId).map(record => record.id)), [input.identity.accountId, professional.experimentLab])
  useEffect(() => {
    const restore = () => setReferences(restoreMarkets(localStorage, input.identity, owner))
    restore()
    window.addEventListener('storage', restore)
    return () => window.removeEventListener('storage', restore)
  }, [input.identity.accountId, input.identity.mode, input.identity.ownerId])
  useEffect(() => {
    const key = audienceTargetStorageKey(owner)
    const restore = () => {
      try {
        const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
        setCountryTargets(Array.isArray(value) ? value.slice(0, 30).filter(code => typeof code === 'string' && countryCodes.has(code)) : [])
      } catch { setCountryTargets([]) }
    }
    restore()
    const sync = (event: StorageEvent) => { if (event.key === key || event.key === null) restore() }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  const rows = model.groups.flatMap(g => g.opportunities)
  const currentIds = new Set(rows.map(x => x.id))
  const saved = [...references.values()].filter(x => x.state === 'saved')
  const stale = saved.filter(x => !currentIds.has(x.id))
  const groups = model.groups.filter(g => filter === 'all' || filter === g.family).map(g => {
    const opportunities = g.opportunities.filter(row => savedOnly ? references.get(row.id)?.state === 'saved' :
      references.get(row.id)?.state !== 'dismissed')
    if (sort === 'name') opportunities.sort((a, b) => a.choice.label.localeCompare(b.choice.label, 'en-IN') || a.id.localeCompare(b.id, 'en-IN'))
    return { ...g, opportunities }
  }).filter(g => g.opportunities.length)
  const mutate = (id: string, state: 'saved' | 'dismissed' | null, link?: string) => {
    try { setReferences(saveMarketReference(localStorage, input.identity, owner, id, state, link)) }
    catch { onToast('The opportunity could not be saved in this browser.') }
  }
  const confirm = (row: Opportunity, dates: ReturnType<typeof suggestedDates>) => {
    const currentTime = new Date()
    const currentInput = { ...input, now: currentTime.toISOString(), asOf: day.format(currentTime) }
    const result = confirmMarketExperiment(currentInput, row.id, review === row.id, professional.experimentLab, dates, row.experiment ?? undefined)
    if (!result.ok) { onToast(result.reason); return }
    onChange(previous => {
      const updated = confirmMarketExperiment(currentInput, row.id, true, previous.experimentLab, dates, row.experiment ?? undefined)
      return updated.ok && updated.created ? { ...previous, experimentLab: updated.state } : previous
    })
    mutate(row.id, 'saved', result.entry.id)
    setReview(null)
    onToast(result.created ? 'Experiment added to Content Experiment Lab.' : 'This experiment is already in the Lab.')
  }
  const switchMode = (value: '' | 'example') => {
    setReferences(new Map())
    setMode(value)
    setFilter('all')
    setSavedOnly(false)
    setReview(null)
  }
  const defaultView = !savedOnly && filter === 'all'
  return <div className={'ix-root ' + css.root}>
    <div className="page-title-row"><div><div className="breadcrumb">Creator workspace / Analytics</div>
      <h1 className="page-title">Potential Market Finder</h1>
      <p className="page-subtitle">Explore where your audience and content show a signal worth testing.</p></div></div>
    <Headline label="Private creator intelligence" tone={rows.length ? 'neutral' : 'empty'}
      title={mode ? 'Explore a controlled example' : rows.length ? 'Review the evidence before choosing a new direction' : 'More dated evidence is needed'}
      example={mode === 'example'}
      why={mode ? 'These measurements and listings belong to a fictional account.' : 'Results depend on comparable observations from your account.'}
      controls={<DataSelect id="market-data" value={mode} onChange={switchMode} examples={examples} />} />
    {(rows.length > 0 || saved.length > 0) && <div className={css.controls}>
      <label className="ix-field">Opportunity type<select className="ix-select" value={filter} onChange={event => setFilter(event.target.value as typeof filter)}>
        <option value="all">All opportunity types</option>
        {model.groups.map(g => <option key={g.family} value={g.family}>{familyLabels[g.family]}</option>)}</select></label>
      <label className="ix-field">Sort within each type<select className="ix-select" value={sort} onChange={event => setSort(event.target.value as typeof sort)}>
        <option value="priority">Evidence and priority</option><option value="name">Name</option></select></label>
      <label className="ix-field">Content measure<select className="ix-select" value={metric} onChange={event => { setReview(null); setMetric(event.target.value as Metric) }}>
        {metrics.map(value => <option key={value} value={value}>{objectives[value].label}</option>)}</select></label>
      <label className={css.checkbox}><input type="checkbox" checked={savedOnly} onChange={event => setSavedOnly(event.target.checked)} /> Saved only</label>
    </div>}
    {groups.map(group => <Section key={group.family} id={'market-' + group.family} title={group.label}>
      <div className={css.cards}>{group.opportunities.map(row => {
        const explain = explainOpportunity(row, input)
        const reference = references.get(row.id)
        const proposedId = row.experiment ? marketExperimentId(row, input.identity.accountId) : null
        const linked = reference?.experimentId && records.has(reference.experimentId) ? reference.experimentId
          : proposedId && records.has(proposedId) ? proposedId : null
        return <article key={row.id} className={css.card}>
          <div className={css.cardHead}><h3>{explain.title}</h3><span className="data-badge">{row.grade}</span></div>
          <p>{explain.reason}</p>
          <details className="ix-explainer"><summary>Evidence and next step</summary>
            <div className="ix-explainer-body"><ul>{explain.facts.map(fact => <li key={fact}>{fact}</li>)}</ul>
              {explain.limitations.map(note => <p key={note}>{note}</p>)}
              <p><strong>Next step</strong> {explain.next}</p><p>{explain.evaluation}</p>
            </div></details>
          <div className={css.actions}>
            <button className="small-button" type="button" aria-pressed={reference?.state === 'saved'}
              onClick={() => mutate(row.id, reference?.state === 'saved' ? null : 'saved')}>{reference?.state === 'saved' ? 'Remove saved opportunity' : 'Save opportunity'}</button>
            {!linked && row.experiment && review !== row.id && <button className="small-button primary" type="button"
              onClick={() => setReview(row.id)}>Review experiment</button>}
            {linked && <button className="small-button primary" type="button"
              onClick={() => onNavigate('Growth & experiments', (mode ? 'market-example:' : 'market-account:') + linked)}>Open linked experiment</button>}
            {row.audience && <button className="small-button" type="button" onClick={() => onNavigate('Audience Intelligence')}>Open Audience Intelligence</button>}
            {row.demand && !mode && <button className="small-button" type="button" onClick={() => onNavigate('Brand Opportunities')}>Open Brand Opportunities</button>}
          </div>
          {review === row.id && row.experiment && !linked && <ReviewForm row={row} today={asOf} onConfirm={dates => confirm(row, dates)} onCancel={() => setReview(null)} />}
        </article>
      })}</div>
    </Section>)}
    {savedOnly && stale.length > 0 && <Section id="market-stale" title="No longer supported">
      <p>{stale.length} saved {stale.length === 1 ? 'opportunity no longer has' : 'opportunities no longer have'} current evidence.</p>
      {stale.map((item, index) => <button key={item.id} className="small-button" type="button" onClick={() => mutate(item.id, null)}>Remove unavailable reference {index + 1}</button>)}
    </Section>}
    {groups.length === 0 && (!savedOnly || stale.length === 0) && <Section id="market-empty" title={defaultView ? 'What is available' : 'Your selection'}>
      <EmptyState title={defaultView ? 'No eligible dated market evidence' : 'No opportunities match these filters'}
        body={defaultView ? 'The supplied audience and post history lacks comparable measurement dates. Verified CCB campaign demand is unavailable.' : 'Change the filters or switch back to all opportunities.'}
        hint={defaultView ? 'Use the controlled example to see how evidence and experiment suggestions work.' : undefined} />
    </Section>}
    {groups.length > 0 && <Explainer title="How to read these results"><p>We compare equivalent audience periods and posts measured at the same age. Small samples carry less weight. Results describe observations and support exploration. They do not predict outcomes.</p></Explainer>}
    <Footnote>Market Finder results are private to the creator workspace.{mode && ' Example measurements and experiments use a separate fictional account.'}</Footnote>
  </div>
}
