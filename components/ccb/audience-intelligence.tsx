'use client'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Plus, X } from 'lucide-react'
import { followerDemographics, reachedDemographics, verifiedCreatorProfile } from '@/lib/ccb-data'
import { isoDay } from '@/lib/growth/contracts'
import { legacyProfile } from '@/lib/audience/adapters'
import type { Comparison } from '@/lib/audience/comparison'
import { audienceConfig, categoryIdentity, dimensionLabels, dimensions, populationLabels, populations, retention, type Dimension, type Population, type State } from '@/lib/audience/contracts'
import type { Share } from '@/lib/audience/distribution'
import type { Meta } from '@/lib/audience/normalization'
import { analyzeAudience, comparisonPairs, findCell, findComparison, targetMarkets, type Cell } from '@/lib/audience/engine'
import { audienceInsights, pct, type Insight } from '@/lib/audience/insights'
import { audienceDemoAsOf, audienceScenarioNames, makeAudienceScenario, scenarioTargets, type AudienceScenario } from '@/lib/audience/scenarios'
import { Bars, DataSelect, EmptyState, Explainer, Footnote, Headline, Insights, Legend, Metrics, Section, compact, kolkataToday, niceDate, sentence, type BarRow, type InsightItem, type MetricItem, type Tone } from './insight-kit'
import css from './audience-intelligence.module.css'

// Built once per module load: the creator's own undated demographics, never mixed with example data.
const ownProfile = legacyProfile({
  account: verifiedCreatorProfile.id, label: 'Your account', provider: 'meta-instagram (local authorized sample)',
  sources: { followers: followerDemographics, reached: reachedDemographics },
})
const exampleLabels: Record<AudienceScenario, string> = {
  'Balanced audience': 'Balanced audience', 'Strong geographic concentration': 'Mostly one country', 'Broad geographic diversity': 'Audience in many countries',
  'Identical follower and reached distributions': 'Reach matches followers', 'Different follower and reached distributions': 'Reaching a new audience',
  'Emerging target market': 'Growing in a new market', 'Truncated categories': 'Top countries only', 'Unknown population total': 'No audience total',
  'Predominantly unspecified gender': 'Mostly unspecified gender', 'Missing engaged demographics': 'No engaged-audience data',
  'Composition change over time': 'Audience mix changing', 'Incompatible reporting periods': 'Mismatched reporting dates',
}
const examples = audienceScenarioNames.map(value => ({ value, label: exampleLabels[value] }))
const shortPop: Record<Population, string> = { followers: 'Followers', reached: 'Reached', engaged: 'Engaged' }
const nouns: Record<Dimension, [string, string]> = { country: ['country', 'countries'], city: ['city', 'cities'], age: ['age group', 'age groups'], gender: ['gender group', 'gender groups'] }
const lowerPop = (p: Population) => populationLabels[p].toLowerCase()
const points = (d: number) => (d > 0 ? '+' : d < 0 ? '\u2212' : '') + Math.abs(d).toFixed(1) + ' points'
const maxTargets = 5
export const audienceTargetStorageKey = (account: string) => 'ccb-audience-targets:' + account
function countryCode(input: string): string | null {
  const identity = categoryIdentity('country', input)
  return identity && identity.kind === 'known' && identity.recognized ? identity.id.slice('country:'.length) : null
}
const measure = (s: Share) => s.populationShare ?? s.reportedShare
const shareOf = (s: Share, population: Population, dimension: Dimension) =>
  s.populationShare !== null ? pct(s.populationShare) + ' of ' + lowerPop(population) : pct(s.reportedShare) + ' of listed ' + nouns[dimension][1]
/** Plain reporting date for one breakdown, built only from the dates the report states. */
function when(meta: Meta | null | undefined): string {
  if (!meta) return ''
  const d = (n: number) => niceDate(isoDay(n))
  if (meta.kind === 'snapshot') return meta.collectedDay !== null ? 'As of ' + d(meta.collectedDay) : 'Report date not recorded'
  if (meta.startDay !== null && meta.endDay !== null) return niceDate(isoDay(meta.startDay), false) + ' \u2013 ' + d(meta.endDay - 1)
  return meta.collectedDay !== null ? 'Reported ' + d(meta.collectedDay) : 'Report dates not recorded'
}
const unavailableText: Record<State, string> = {
  available: '', 'not collected': 'This breakdown hasn\u2019t been collected yet. It will appear after the next Instagram sync.',
  'provider withheld': 'Instagram holds back this breakdown when there isn\u2019t enough activity in the period. It will appear once there is more activity.',
  'insufficient data': 'The latest report has no usable values for this breakdown.',
  'invalid data': 'The values for this breakdown conflict with each other, so nothing is shown rather than risking wrong numbers.',
  unsupported: 'Instagram doesn\u2019t offer this breakdown for this audience.',
  'incompatible comparison': 'These reports can\u2019t be compared.',
}
function historyReason(reason: string | null) {
  const r = reason ?? ''
  if (/only one dataset|no earlier valid/.test(r)) return 'Only one report is available so far. Once a later report arrives, you\u2019ll see how your audience mix is shifting.'
  if (/overlap/.test(r)) return 'The available reports cover overlapping dates, so they can\u2019t show a clean change.'
  if (/different lengths|timeframes/.test(r)) return 'The available reports cover periods of different lengths, so they aren\u2019t compared.'
  if (/not dated|no collection date|share a collection day/.test(r)) return 'The available reports don\u2019t have separate dates, so they can\u2019t be put in order.'
  if (/coverage is incomplete/.test(r)) return 'Instagram listed only some groups and no total, so changes can\u2019t be measured fairly.'
  if (/no category is reported in both/.test(r)) return 'No group appears in both reports.'
  return 'The available reports can\u2019t be compared over time.'
}
function comparisonReason(result: Comparison, cells: (Cell | null)[], dimension: Dimension) {
  const blocked = cells.find(c => !c || c.state !== 'available')
  if (blocked !== undefined) return 'Comparison unavailable: there\u2019s no ' + dimensionLabels[dimension].toLowerCase() + ' data for ' + (blocked ? lowerPop(blocked.population) : 'one of these audiences') + ' yet.'
  const r = result.reason ?? ''
  if (/not recorded|not dated|no collection date|unknown/.test(r)) return 'Comparison unavailable: these two breakdowns don\u2019t have matching reporting dates.'
  if (/window|snapshot/.test(r)) return 'Comparison unavailable: these two breakdowns cover different reporting dates.'
  if (/coverage is incomplete/.test(r)) return 'Comparison unavailable: Instagram listed only some groups and no totals, so the two can\u2019t be compared fairly.'
  if (/no category is reported in both/.test(r)) return 'Comparison unavailable: no group appears in both lists.'
  return 'Comparison unavailable for these two audiences.'
}

interface DualRow { id: string; label: string; a: number | null; b: number | null; display: string; note?: string; muted?: boolean }
/** Two bars per row on one scale. A side that was not reported draws no bar, so nothing reads as zero by accident. */
function DualBars({ rows, label, narrow }: { rows: readonly DualRow[]; label: string; narrow?: boolean }) {
  const max = Math.max(...rows.flatMap(r => [r.a ?? 0, r.b ?? 0])) || 1
  const w = (v: number) => (v > 0 ? Math.max(1.5, 100 * v / max) : 0) + '%'
  return <ul className={'ix-bars ' + css.dualList + (narrow ? ' ' + css.narrow : '')} aria-label={label}>{rows.map(r => <li key={r.id} className={r.muted ? 'muted' : ''}>
    <span className="ix-bar-label">{r.label}</span>
    <span className={'ix-bar-track ' + css.dual} aria-hidden="true">
      {r.a !== null && r.a > 0 ? <b style={{ width: w(r.a) }} /> : <span className={css.gap} />}
      {r.b !== null && r.b > 0 ? <i style={{ width: w(r.b) }} /> : <span className={css.gap} />}
    </span>
    <span className="ix-bar-value"><strong>{r.display}</strong>{r.note && <small>{r.note}</small>}</span>
  </li>)}</ul>
}

const popNoun: Record<string, string> = { follower: 'followers', 'reached-account': 'reached accounts', 'engaged-account': 'engaged accounts' }
const plain = (t: string) => t.replace(/(\d) pp\b/g, '$1 points').replace('Each population depends', 'Each audience depends')
  .replace(/ of reported (follower|reached-account|engaged-account) country records/g, (_, n: string) => ' of your ' + popNoun[n] + ' in listed countries')
const aggregateWhy = 'This describes your audience as a whole. It doesn\u2019t mean people in this group are more likely to follow, engage or buy.'
const rejectedWhy = (reason: string) => /retention/.test(reason) ? 'Older than ' + retention + ' days. Detailed demographics are kept for ' + retention + ' days.'
  : /after the analysis date/.test(reason) ? 'Dated in the future.' : /account mismatch/.test(reason) ? 'Belonged to a different account.' : 'Couldn\u2019t be read.'
function insightItem(i: Insight, rejected: readonly { reason: string }[]): InsightItem {
  const facts = (skip: string[] = []) => i.metrics.filter(m => !skip.includes(m.label)).slice(0, 3).map(m => ({ label: m.label, value: plain(m.value) }))
  if (i.id.startsWith('representation-')) return { id: i.id, kind: 'opportunity', title: i.title, action: i.action, facts: facts(['Representation ratio']),
    body: plain(i.explanation).replace(' represents ', ' makes up ').replace(/ (Both distributions are complete|This is a limited comparison of full-population shares)\./, ''),
    why: [aggregateWhy, i.population.replace(' vs ', ' and ') + ' can include the same people.'] }
  if (i.id.startsWith('target-')) return { id: i.id, kind: 'context', title: i.title, action: i.action, facts: facts(),
    body: plain(i.explanation).replace(/ of reported categories/g, ' of listed countries')
      .replace(/It is not among the reported (.+?) categories, which does not mean zero\./, 'It isn\u2019t in the countries listed for $1, which doesn\u2019t mean zero.')
      .replace('has no reported share in the available country breakdowns', 'isn\u2019t listed in any of your country breakdowns')
      .replace('A followers-to-reached comparison is unavailable.', 'A followers-to-reached comparison isn\u2019t available yet.'),
    why: ['You chose this market. This view doesn\u2019t estimate demand, brand fit or campaign return.', aggregateWhy] }
  if (i.id.startsWith('change-')) {
    const [p, d] = i.id.slice('change-'.length).split('|') as [Population, Dimension]
    return { id: i.id, kind: 'context', title: 'The ' + (dimensionLabels[d] ?? d).toLowerCase() + ' mix of your ' + (populationLabels[p] ? lowerPop(p) : 'audience') + ' has shifted',
      body: plain(i.explanation), action: i.action, facts: facts(['Total variation distance']),
      why: ['Shares of your audience changed. That doesn\u2019t mean individual people changed.', 'Instagram\u2019s demographic counts can be estimates.'] }
  }
  if (i.id === 'geography-concentration') return { id: i.id, kind: 'context', title: i.title.replace('reported audience', 'audience'), body: plain(i.explanation), action: i.action, facts: facts(),
    why: ['A focused local audience and a broad one can both be valuable to brands.', 'Country says nothing about income, nationality or any individual.'] }
  if (i.id === 'geography-spread') return { id: i.id, kind: 'context', title: i.title.replace('reported audience', 'audience'),
    body: plain(i.explanation.split('; the Shannon')[0]) + '. No single country dominates.', action: i.action,
    facts: i.metrics.slice(0, 3).map(m => ({ label: m.label.replace(' \u00b7 effective countries', ': as varied as'), value: m.value + ' equal-sized countries' })),
    why: ['A wide spread is not better or worse than a focused audience.'] }
  if (i.id === 'gender-unspecified') return { id: i.id, kind: 'gap', title: 'Most gender information is unspecified', action: i.action, facts: facts(),
    body: i.metrics.map(m => m.value + ' of ' + m.label.replace(' unspecified', '').toLowerCase()).join(' and ') + ' have no gender specified. Male and female shares describe only the rest, and unspecified accounts are never split between them.' }
  if (i.id === 'breakdowns-unavailable') return { id: i.id, kind: 'gap', title: 'Some audience breakdowns aren\u2019t available yet',
    body: i.metrics.map(m => m.label + ': ' + (m.value === 'All breakdowns unavailable' ? 'all breakdowns' : m.value.replace(' unavailable', ''))).join('. ') + '. Nothing is estimated for missing breakdowns.',
    action: i.action.replace('Meta does not return', 'Instagram doesn\u2019t share').replace('Collect these breakdowns in the next authorized provider sync.', 'These will appear after the next Instagram sync.')
      .replace('in the timeframe). Collect again after more activity.', 'in the period). They will appear once there is more activity.'),
    why: ['Unavailable, hidden and zero are different, and are shown separately.'] }
  if (i.id === 'data-rejected') return { id: i.id, kind: 'gap', title: 'Some audience reports were left out', body: 'A few reports couldn\u2019t be used, so they\u2019re kept out of every figure on this page.',
    action: 'Check your Instagram connection before relying on the affected breakdowns.', why: [...new Set(rejected.map(r => rejectedWhy(r.reason)))] }
  if (i.id === 'data-invalid') return { id: i.id, kind: 'gap', title: 'Some breakdowns couldn\u2019t be read',
    body: i.metrics.map(m => m.label).join(', ') + ' had conflicting values, so they aren\u2019t shown. Other breakdowns are unaffected.', action: i.action }
  return { id: i.id, kind: i.category === 'opportunity' ? 'opportunity' : i.category === 'data-limitation' ? 'gap' : 'context', title: plain(i.title), body: plain(i.explanation), action: i.action }
}

import {useInstagram} from './instagram-context'
export function AudienceIntelligence({countries,persist}:{countries?:string[];persist?:(next:string[])=>Promise<boolean>}={}) {
  const live=useInstagram()
  const [source, setSource] = useState<AudienceScenario | ''>('')
  const [population, setPopulation] = useState<Population>('followers')
  const [dimension, setDimension] = useState<Dimension>('country')
  const [pair, setPair] = useState(0)
  const [showAll, setShowAll] = useState(false)
  const [targets, setTargets] = useState<string[]>([])
  const [draft, setDraft] = useState('')
  const [draftError, setDraftError] = useState('')
  const profile = useMemo(() => live?.audience ?? (source ? makeAudienceScenario(source) : ownProfile), [source,live])
  const asOf = useMemo(() => source ? audienceDemoAsOf : kolkataToday(), [source])
  const analysis = useMemo(() => analyzeAudience(profile, { asOf }), [profile, asOf])
  const insights = useMemo(() => audienceInsights(analysis, { targets }), [analysis, targets])
  const markets = useMemo(() => targetMarkets(analysis, targets), [analysis, targets])
  // Target markets are a small per-account local preference, loaded after mount to keep hydration stable.
  useEffect(() => {
    if(live){setTargets(countries??[]);return}
    const defaults = source ? scenarioTargets[source] ?? [] : []
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(audienceTargetStorageKey(profile.account)) ?? 'null')
      setTargets(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string' && countryCode(x) === x).slice(0, maxTargets) : defaults)
    } catch { setTargets(defaults) }
  }, [profile.account, source, live, countries])
  const saveTargets = (next: string[]) => {
    if(live){void persist?.(next).then(ok=>{if(!ok)setDraftError('Unable to save countries. Refresh and retry.')});return}
    setTargets(next)
    try { localStorage.setItem(audienceTargetStorageKey(profile.account), JSON.stringify(next)) } catch { /* storage unavailable: keep in memory */ }
  }
  const addTarget = (event: FormEvent) => {
    event.preventDefault()
    const code = countryCode(draft)
    if (!code) return setDraftError('Enter a country name or two-letter country code, such as India or AE.')
    if (targets.includes(code)) return setDraftError('That market is already on your list.')
    if (targets.length >= maxTargets) return setDraftError('You can add up to ' + maxTargets + ' target markets.')
    saveTargets([...targets, code]); setDraft(''); setDraftError('')
  }

  const controls = <>
    {!live&&<DataSelect id="aud-data" value={source} onChange={v => { setSource(v); setShowAll(false) }} examples={examples} />}
    <label className="ix-field" htmlFor="aud-breakdown"><span>Breakdown</span>
      <select id="aud-breakdown" className="ix-select" value={dimension} onChange={e => { setDimension(e.target.value as Dimension); setShowAll(false) }}>
        {dimensions.map(d => <option key={d} value={d}>{dimensionLabels[d]}</option>)}</select></label>
    <div className="ix-field"><span id="aud-population-label">Audience</span>
      <div className={'segmented ' + css.population} role="group" aria-labelledby="aud-population-label">{populations.map(p => {
        const ready = findCell(analysis, p, dimension)?.state === 'available'
        return <button key={p} type="button" aria-pressed={population === p} className={(population === p ? 'selected ' : '') + (ready ? '' : css.off)}
          title={ready ? populationLabels[p] : populationLabels[p] + ': no ' + dimensionLabels[dimension].toLowerCase() + ' data yet'} onClick={() => setPopulation(p)}>
          {shortPop[p]}{!ready && <span className="sr-only"> (no data yet)</span>}</button>
      })}</div></div>
  </>
  const footnote = <Footnote>{source ? 'Example data for a fictional account, shown to preview this page. ' : ''}Detailed demographics are private and are not shown on public portfolios or media kits.</Footnote>

  if (analysis.status === 'invalid data' && !analysis.cells.length) return <div className="ix-root" aria-label="Audience intelligence">
    <Headline tone="empty" label="Audience" controls={controls} example={!!source} title="We couldn't read this audience data"
      why="The audience reports could not be validated, so nothing is shown rather than risking wrong numbers." next="Reconnect Instagram and check again after the next sync." />{footnote}</div>
  const observations = live?.audience.datasets.some(d => d.availability === 'available' && !d.suppressed && d.categories.length > 0)
  if (analysis.status !== 'available' && observations) return <div className="ix-root" aria-label="Audience intelligence">
    <Section id="aud-needed" title="Audience comparisons">
      <p>Instagram reported individual groups. Comparisons need compatible breakdowns for the same period and population. Coverage of the reported groups is unconfirmed.</p>
    </Section>
    {footnote}</div>

  if (analysis.status !== 'available') return <div className="ix-root" aria-label="Audience intelligence">
    <Headline tone="empty" label="Audience" controls={controls} example={!!source} title="Your audience breakdown will appear once Instagram shares demographics"
      why="Knowing where your audience lives and how old they are helps you plan content and show brands who you reach." next="Keep your Instagram account connected. Demographics appear after the next sync." />
    <Section id="aud-needed" title="What we need"><EmptyState title="No audience demographics yet" body="To fill this page we need:"
      list={['Country, city, age and gender of your followers', 'The same breakdowns for accounts you reach', 'The same breakdowns for accounts that engage with you']} /></Section>
    {footnote}</div>

  const cell = findCell(analysis, population, dimension)
  const s = cell?.summary ?? null
  const [baseline, comparison] = comparisonPairs[pair]
  const compared = findComparison(analysis, baseline, comparison, dimension)?.result ?? null
  const noun = nouns[dimension]
  const lead = s?.shares.find(x => x.kind === 'known') ?? null
  const unspecifiedMost = !!s && s.unknownShare >= audienceConfig.dominantUnknownShare
  const opportunity = insights.find(i => i.category === 'opportunity')
  const nextInsight = insights.find(i => i.category !== 'data-limitation') ?? null

  // Headline: what is happening, why it matters, what to do next. Every number comes from the engine.
  const tone: Tone = !s ? 'empty' : opportunity ? 'positive' : 'neutral'
  const title = !s ? populationLabels[population] + ' by ' + dimensionLabels[dimension].toLowerCase() + ' isn\u2019t available yet'
    : unspecifiedMost ? 'Most of your ' + lowerPop(population) + ' have no ' + dimensionLabels[dimension].toLowerCase() + ' specified (' + pct(s.unknownShare) + ')'
    : lead ? lead.label + ' is the largest ' + noun[0] + ' among your ' + lowerPop(population) + ' (' + pct(measure(lead)) + ')'
    : 'Your ' + lowerPop(population) + ' have no named ' + noun[1] + ' yet'
  const leadShare = lead ? measure(lead) : null
  const top3 = s ? s.known.topPopulation[3] ?? s.known.top[3] : null
  const why = !s ? 'Knowing who your ' + lowerPop(population) + ' are shows which audiences your content serves, and helps you show brands who you reach.'
    : [leadShare !== null && leadShare >= audienceConfig.concentrationNotable ? 'Most of this audience is in one ' + noun[0] + ', so what works there drives most of your results.'
      : s.known.count > 3 && top3 !== null ? 'Your top 3 ' + noun[1] + ' make up ' + pct(top3) + (s.known.topPopulation[3] !== null ? ' of your ' + lowerPop(population) : ' of the listed ' + noun[1]) + '. Knowing this helps you plan content and pitch brands.'
      : 'Knowing who your audience is helps you plan content and show brands who you reach.',
      s.populationTotal === null && s.basis !== 'complete' ? 'Shares are of the groups Instagram listed, not of your whole audience.' : ''].filter(Boolean).join(' ')
  const next = !s ? 'Pick another breakdown or audience above, or check back after the next Instagram sync.'
    : sentence(nextInsight?.action) || 'Compare your followers with the people you reach to see which audiences your content is finding.'

  const metrics: MetricItem[] = s ? [
    ...(lead ? [{ label: 'Largest ' + noun[0], value: lead.label, note: shareOf(lead, population, dimension) }] : []),
    ...(s.known.count > 3 && top3 !== null ? [{ label: 'Top 3 ' + noun[1], value: pct(top3), note: s.known.topPopulation[3] !== null ? 'of your ' + lowerPop(population) : 'of the listed ' + noun[1] }] : []),
    ...(s.known.count > 1 && s.known.shannonDiversity !== null ? [{ label: 'Audience spread', value: s.known.shannonDiversity.toFixed(1), note: 'As varied as this many equal-sized ' + noun[1] }] : []),
    { label: noun[1][0].toUpperCase() + noun[1].slice(1) + ' listed', value: String(s.known.count),
      note: s.basis === 'complete' ? 'Full breakdown from Instagram' : s.coverage !== null ? pct(s.coverage) + ' of your ' + lowerPop(population) + ' are covered' : 'Instagram\u2019s list may not include every group' },
  ] : []

  // Distribution rows: named groups, then unspecified/other and unlisted accounts, kept visibly separate and never redistributed.
  const ordered = s ? dimension === 'age' ? [...s.shares].sort((a, b) => a.id < b.id ? -1 : 1) : s.shares : []
  const limit = (dimension === 'country' || dimension === 'city') && !showAll ? 10 : ordered.length
  const shown = ordered.slice(0, limit)
  const distRows: BarRow[] = s ? [
    ...shown.map(x => ({ id: x.id, label: x.label + (x.kind !== 'known' ? ' (not a group)' : ''), value: measure(x), display: pct(measure(x)),
      note: s.unit === 'percentage' ? x.value.toFixed(1) + '% as reported' : compact(x.value) + ' accounts', muted: x.kind !== 'known' })),
    ...(s.residual !== null && s.residual > 0 && s.residualShare !== null ? [{ id: 'residual', label: 'Not listed by Instagram', value: s.residualShare, display: pct(s.residualShare),
      note: s.unit === 'percentage' ? 'Kept separate' : compact(s.residual) + ' accounts, kept separate', muted: true }] : []),
  ] : []
  const distSubtitle = s ? [when(cell?.current?.meta), s.basis === 'complete' ? 'Share of all listed ' + lowerPop(population)
    : s.populationTotal !== null ? 'Share of all ' + compact(s.populationTotal) + ' ' + lowerPop(population) : 'Share of the groups Instagram listed'].filter(Boolean).join(' \u00b7 ') : undefined

  const h = cell?.history
  const changed = h?.state === 'available' ? h.segments.filter(x => x.difference !== null && x.baseline !== null && x.comparison !== null).slice(0, 5) : []
  const historyWhen = h?.timing ? sentence(h.timing.replace(/\d{4}-\d{2}-\d{2}/g, d => niceDate(d)).replace('snapshots collected ', 'Reports from ').replace('non-overlapping windows ', 'Periods ').replace(/ to /g, ' \u2013 ')) : ''

  const compareRows: DualRow[] = compared?.state === 'available' ? compared.segments.slice(0, 8).map(r => ({
    id: r.id, label: r.label, a: r.baseline, b: r.comparison, muted: r.kind !== 'known',
    display: (r.baseline === null ? 'Not listed' : pct(r.baseline)) + ' \u2192 ' + (r.comparison === null ? 'Not listed' : pct(r.comparison)),
    note: r.difference === null ? 'Not listed on both sides' : points(r.difference) + (r.ratio !== null ? ' \u00b7 ' + r.ratio.toFixed(1) + '\u00d7 the share' : ''),
  })) : []
  const items = insights.filter(i => i.id !== 'comparison-incompatible').map(i => insightItem(i, analysis.rejected))
  const marketCell = (r: (typeof markets)[number]['populations'][number]) => r.state !== 'available' ? 'Not available'
    : r.reportedShare === null ? 'Not listed (not zero)' : r.populationShare !== null ? pct(r.populationShare) : pct(r.reportedShare) + ' of listed'

  return <div className="ix-root" aria-label="Audience intelligence">
    <Headline tone={tone} label="Audience" controls={controls} example={!!source} title={title} why={why} next={next} />
    {metrics.length > 0 && <Metrics label={populationLabels[population] + ' by ' + dimensionLabels[dimension].toLowerCase()} items={metrics} />}

    {s ? <div className="ix-row">
      <Section id="aud-dist-title" title={populationLabels[population] + ' by ' + dimensionLabels[dimension].toLowerCase()} subtitle={distSubtitle}>
        <Bars rows={distRows} label={populationLabels[population] + ' by ' + dimensionLabels[dimension].toLowerCase()} />
        {s.withheld.length > 0 && <p className="ix-note">Instagram hid the numbers for {s.withheld.map(w => w.label).join(', ')}. They aren&apos;t estimated.</p>}
        {ordered.length > 10 && (dimension === 'country' || dimension === 'city') && <p className="ix-note">
          {showAll ? 'Showing all ' + ordered.length + ' listed ' + noun[1] + '. ' : 'Showing your 10 largest of ' + ordered.length + ' listed ' + noun[1] + '. '}
          <button type="button" className={css.link} onClick={() => setShowAll(v => !v)} aria-expanded={showAll}>{showAll ? 'Show fewer' : 'Show all'}</button></p>}
        {dimension === 'gender' && unspecifiedMost && <p className="ix-note">{pct(s.unknownShare)} of these accounts have no gender specified. They&apos;re shown separately and never split between male and female, so the male and female shares describe only part of this audience.</p>}
        <Explainer>
          <p>Each bar is the share of your {lowerPop(population)} in that group. When Instagram gives a total, shares are of your whole audience; otherwise they are of the groups Instagram listed.</p>
          <p>Unspecified, &quot;Other&quot; and unlisted accounts are shown on their own and never spread across the other groups. Numbers Instagram hides stay hidden.</p>
          <p>Audience spread shows how evenly your audience is split. A spread of 3 means your mix is as varied as 3 equal-sized groups. Detailed demographics are kept for {retention} days.</p>
        </Explainer>
      </Section>
      <Section id="aud-change-title" title="Change over time" subtitle={changed.length ? historyWhen : 'How your ' + dimensionLabels[dimension].toLowerCase() + ' mix is shifting'}>
        {changed.length ? <>
          <Legend items={[{ label: 'Latest', kind: 'primary' }, { label: 'Earlier', kind: 'secondary' }]} />
          <DualBars narrow label={'Change in ' + lowerPop(population) + ' by ' + dimensionLabels[dimension].toLowerCase()} rows={changed.map(x => ({
            id: x.id, label: x.label, a: x.comparison, b: x.baseline, muted: x.kind !== 'known',
            display: pct(x.baseline!) + ' \u2192 ' + pct(x.comparison!), note: points(x.difference!) }))} />
          <p className="ix-note">The groups that moved most, in percentage points.</p>
        </> : <EmptyState compact title="Not enough history yet" body={h?.state === 'available' ? 'No group is listed in both reports.' : historyReason(h?.reason ?? null)} />}
        <Explainer>
          <p>We compare your latest report with the most recent earlier report for the same audience. Reports with overlapping or unequal periods are not compared.</p>
          <p>A change in share means the mix of your audience shifted. It doesn&apos;t mean individual people changed.</p>
        </Explainer>
      </Section>
    </div> : <Section id="aud-dist-title" title={populationLabels[population] + ' by ' + dimensionLabels[dimension].toLowerCase()}>
      <EmptyState title="Not available yet" body={cell ? unavailableText[cell.state] : unavailableText['not collected']} hint="Choose another audience or breakdown above to see what is available." />
    </Section>}

    <Section id="aud-compare-title" title="Compare audiences" subtitle={'How the ' + dimensionLabels[dimension].toLowerCase() + ' mix differs between two audiences.'}
      actions={<div className="segmented" role="group" aria-label="Audiences to compare">{comparisonPairs.map(([a, b], i) =>
        <button key={a + b} type="button" aria-pressed={pair === i} className={pair === i ? 'selected' : ''} onClick={() => setPair(i)}>{shortPop[a]} vs {shortPop[b].toLowerCase()}</button>)}</div>}>
      {compared?.state === 'available' && compareRows.length ? <>
        <Legend items={[{ label: populationLabels[baseline] + (when(findCell(analysis, baseline, dimension)?.current?.meta) ? ' \u00b7 ' + when(findCell(analysis, baseline, dimension)?.current?.meta) : ''), kind: 'primary' },
          { label: populationLabels[comparison] + (when(findCell(analysis, comparison, dimension)?.current?.meta) ? ' \u00b7 ' + when(findCell(analysis, comparison, dimension)?.current?.meta) : ''), kind: 'secondary' }]} />
        <DualBars rows={compareRows} label={populationLabels[baseline] + ' compared with ' + lowerPop(comparison)} />
        <p className="ix-note">{compared.basis !== 'complete' ? 'Groups Instagram listed on only one side are shown as "Not listed", not as zero. ' : ''}These figures compare the make-up of two audiences. They don&apos;t mean people in a group are more likely to follow or engage, and the same person can be in both audiences.</p>
      </> : <EmptyState compact title={compared ? comparisonReason(compared, [findCell(analysis, baseline, dimension), findCell(analysis, comparison, dimension)], dimension) : 'Comparison unavailable for these two audiences.'}
        body={'Each audience still appears on its own above. A comparison appears once both have ' + dimensionLabels[dimension].toLowerCase() + ' data from matching dates.'} />}
      <Explainer>
        <p>For each group we show its share of the first audience, then its share of the second, and the difference in percentage points.</p>
        <p>We only compare reports from matching dates, because reports from different periods could show differences that come only from timing. The &quot;ÃƒÆ’Ã¢â‚¬â€ the share&quot; figure appears only when the group is big enough in the first audience to give a stable figure.</p>
      </Explainer>
    </Section>

    <Section id="aud-insights-title" title="What to do with this" subtitle="The most useful observations, in priority order. Suggestions are ideas to test, not predictions.">
      <Insights items={items} empty={{ title: 'Nothing stands out yet', body: 'Your audience doesn\u2019t show a clear opportunity or shift right now. Check again after your next report.' }} />
    </Section>

    <Section id="aud-target-title" title="Target markets" subtitle={live?'Saved privately to your account. Audience shares cannot predict demand or returns.':'Countries you want to grow in, saved in this browser for this account.'}>
      <form className={css.form} onSubmit={addTarget} noValidate>
        <label htmlFor="aud-target-input" className="sr-only">Add a target country</label>
        <input id="aud-target-input" className={css.input} value={draft} maxLength={60} placeholder="Country name or code, e.g. India or AE" aria-describedby="aud-target-error" aria-invalid={!!draftError}
          onChange={e => { setDraft(e.target.value); setDraftError('') }} />
        <button type="submit" className={css.add}><Plus size={15} aria-hidden="true" /> Add market</button>
        <span className={css.count}>{targets.length} of {maxTargets} added</span>
      </form>
      <p id="aud-target-error" className={css.error} role="alert">{draftError}</p>
      {markets.length ? <div className={'ix-table-wrap ' + css.wrap}><table className="ix-table"><caption className="sr-only">Target market share by audience</caption>
        <thead><tr><th>Market</th>{populations.map(p => <th key={p} className="num">{populationLabels[p]}</th>)}<th className="num">Reached vs followers</th><th><span className="sr-only">Remove</span></th></tr></thead>
        <tbody>{markets.map((m, i) => <tr key={m.input}><td><strong>{m.label}</strong></td>
          {m.populations.map(r => <td key={r.population} className={'num' + (r.state !== 'available' || r.reportedShare === null ? ' ' + css.muted : '')}>{marketCell(r)}</td>)}
          <td className="num">{m.reachedVsFollowers?.difference != null ? points(m.reachedVsFollowers.difference) : <span className={css.muted}>Not available</span>}</td>
          <td><button type="button" className={css.remove} aria-label={'Remove ' + m.label} onClick={() => saveTargets(targets.filter((_, j) => j !== i))}><X size={14} /></button></td></tr>)}</tbody></table></div>
        : <EmptyState compact title="No target markets yet" body="Add up to 5 countries you'd like to grow in to see how much of each audience they make up." />}
      <Explainer>
        <p>Each figure is the share of that audience in the country. &quot;Not listed&quot; means Instagram didn&apos;t include the country in its list, which isn&apos;t the same as zero.</p>
        <p>&quot;Reached vs followers&quot; is the difference in percentage points between the country&apos;s share of reached accounts and its share of followers. A positive number means your posts reach that country more than your follower base would suggest.</p>
      </Explainer>
    </Section>
    {footnote}
  </div>
}
