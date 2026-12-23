'use client'
import { useMemo, useState } from 'react'
import { CartesianGrid, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts'
import { initialContent, verifiedContentPerformance, verifiedCreatorProfile } from '@/lib/ccb-data'
import { legacyContentProfile } from '@/lib/content-intelligence/adapters'
import { frontier, type ContrastKind } from '@/lib/content-intelligence/attention'
import { contentConfig, formatLabels, isoDay, objectiveIds, objectives, periods, scopeLabels, type Basis, type MediaFormat, type ObjectiveId, type PaidScope, type Period } from '@/lib/content-intelligence/contracts'
import { analyzeContent, prepareContent, type ContentAnalysis } from '@/lib/content-intelligence/engine'
import { contentInsights, num, show, type ContentInsight } from '@/lib/content-intelligence/insights'
import { categories, successPatterns, tags } from '@/lib/content-intelligence/patterns'
import { benchmark, rank, tierOf, type Item } from '@/lib/content-intelligence/performance'
import { median } from '@/lib/content-intelligence/statistics'
import { contentDemoAsOf, contentScenarioNames, makeContentScenario, type ContentScenario } from '@/lib/content-intelligence/scenarios'
import { Bars, DataSelect, EmptyState, Explainer, Footnote, Headline, Insights, Legend, Metrics, PeriodSelect, Section, compact, kolkataToday, niceDate, sentence, type BarRow, type InsightItem, type MetricItem, type Tone } from './insight-kit'
import s from './content-intelligence.module.css'

// The creator's own content is wrapped once from existing local records. The summary figures are carried as reported text
// because their individual records are not in this workspace; nothing here is recomputed or estimated.
export const ownProfile = legacyContentProfile({
  account: verifiedCreatorProfile.id, label: 'Your account',
  legacy: verifiedContentPerformance.map(p => { const c = initialContent.find(x => x.id === p.id)
    return { id: p.id, title: p.title, format: p.format, date: c?.date ?? null, caption: c?.caption ?? null, views: p.views, reach: p.reach, suppliedRate: p.interactionRate } }),
  reported: [{ label: 'Average Reel views', value: '1,353.3' }, { label: 'Median Reel views', value: '168.5' }, { label: 'Highest lifetime views', value: '39,746' }],
})
const exampleLabels: Record<ContentScenario, string> = {
  'Balanced content performance': 'Balanced mix of posts', 'One highly dominant Reel': 'One viral Reel', 'High discovery, weak attention': 'High reach, short watch time',
  'Strong attention, limited discovery': 'Long watch time, lower reach', 'Duration-band differences': 'Different Reel lengths', 'Topic performance differences': 'One topic performs best',
  'Pareto-optimal alternatives': 'Reach versus watch time', 'Continued view accumulation': 'Posts that keep gaining views', 'Rapidly slowing accumulation': 'Views that fade quickly',
  'Missing duration or watch time': 'Missing Reel lengths or watch time', 'Incompatible observation ages': 'Posts measured at different ages',
  'Insufficient category samples': 'Many small topics', 'Missing or unclassified metadata': 'Posts without topics',
}
const examples = contentScenarioNames.map(value => ({ value, label: exampleLabels[value] }))
const goals: Record<ObjectiveId, { label: string; phrase: string; text: string }> = {
  reach: { label: 'Accounts reached', phrase: 'the reach', text: 'how many different accounts saw each post' },
  views: { label: 'Views', phrase: 'the views', text: 'how many times each post was played or shown, including repeat views' },
  avgWatchTime: { label: 'Average watch time', phrase: 'the average watch time', text: 'how long, on average, each play of a Reel was watched' },
  watchRatio: { label: 'Share of Reel watched', phrase: 'the share watched', text: 'average watch time compared with the Reel’s length. Replays can push it above 100%' },
  skipRate: { label: 'Skip rate', phrase: 'the skip rate', text: 'how often viewers quickly swiped away, as reported by Instagram. Lower is better' },
  engagement: { label: 'Engagement rate', phrase: 'the engagement rate', text: 'likes, comments, shares, saves and reposts for every 100 accounts reached' },
  shares: { label: 'Shares per 1,000 reached', phrase: 'the shares', text: 'how often each post was shared for every 1,000 accounts reached' },
  saves: { label: 'Saves per 1,000 reached', phrase: 'the saves', text: 'how often each post was saved for every 1,000 accounts reached' },
}
const goalGroups: Record<string, string> = { Discovery: 'Discovery', Attention: 'Attention (Reels)', Engagement: 'Engagement', Amplification: 'Sharing', 'Save efficiency': 'Saves' }
const bases: { value: Basis; label: string; phrase: string }[] = [
  { value: 'lifetime', label: 'Lifetime to date', phrase: 'to date' }, { value: 24, label: 'First 24 hours', phrase: 'in their first 24 hours' }, { value: 168, label: 'First 7 days', phrase: 'in their first 7 days' },
]
const scopeText: Record<PaidScope, string> = { organic: 'Organic only', 'organic-and-paid': 'Organic and paid', unknown: 'Not specified' }
const singular: Record<MediaFormat, string> = { reel: 'Reel', image: 'Image', carousel: 'Carousel', video: 'Video', story: 'Story' }
/** Format names in running text: Reel stays capitalised as Instagram's product name, the rest are lower case. */
const word = (f: MediaFormat, plural = false) => { const w = plural ? formatLabels[f] : singular[f]; return f === 'reel' ? w : w.toLowerCase() }
const bandShort: Record<string, string> = { 'Up to 15 s': 'Up to 15 s', 'Over 15 to 30 s': '15–30 s', 'Over 30 to 60 s': '30–60 s', 'Over 60 s': 'Over 60 s' }
const bandWords: Record<string, string> = { d15: 'up to 15 seconds long', d30: '15 to 30 seconds long', d60: '30 to 60 seconds long', d60plus: 'over a minute long' }
const contrastText: Record<ContrastKind, string> = {
  'discovery-over-attention': 'Reached many viewers, but held attention less', 'attention-over-discovery': 'Held attention well, but reached fewer viewers',
  'sharing-beyond-reach': 'Shared a lot despite modest reach', 'attention-without-interaction': 'Watched closely, but drew few interactions',
}
const reportedText: Record<string, { label: string; note: string }> = {
  'Highest lifetime views': { label: 'Best post', note: 'Lifetime views, as reported' },
  'Median Reel views': { label: 'Typical Reel', note: 'Views on a middle-of-the-pack Reel' },
  'Average Reel views': { label: 'Average Reel', note: 'Views per Reel. A few big Reels lift this' },
}

const pct = (v: number | null | undefined, d = 0) => v === null || v === undefined ? '—' : num(100 * v, d) + '%'
const val = (k: ObjectiveId, v: number | null | undefined) => v === null || v === undefined ? '—' : show(k, v)
const times = (r: number) => (r >= 10 ? Math.round(r).toLocaleString('en-IN') : r.toFixed(1)) + '×'
const topicName = (t: string | null) => t === null || t === 'Unclassified' ? 'No topic' : t
const dateOf = (ms: number | null) => ms === null ? 'No date' : niceDate(isoDay(Math.floor((ms + 330 * 60000) / 86400000)))
const plain = (t: string) => t.replace(/ pp\b/g, ' points').replace(/watch-time ratio/gi, 'share watched').replace(/\bDemo post\b/g, 'Example post').replace(/\bobserved /g, '')
/** Value against a typical value: a multiple for higher-is-better goals, points for skip rate. */
function versus(k: ObjectiveId, v: number | null, typical: number | null) {
  if (v === null || typical === null) return null
  if (objectives[k].direction === 'min') { const d = v - typical; return Math.abs(d) < 0.05 ? 'Same as typical' : num(Math.abs(d), 1) + ' points ' + (d < 0 ? 'lower' : 'higher') }
  return typical > 0 ? times(v / typical) : null
}
const better = (k: ObjectiveId, v: number | null, typical: number | null) => v !== null && typical !== null && (objectives[k].direction === 'min' ? v <= typical : v >= typical)
function change(k: ObjectiveId, d: number | null) {
  if (d === null) return '—'
  const sign = d > 0 ? '+' : d < 0 ? '−' : '', u = objectives[k].unit
  return sign + (u === '%' ? num(Math.abs(d), 1) + ' points' : u === 's' ? num(Math.abs(d), 1) + ' s' : num(Math.abs(d), u === 'per 1,000' ? 1 : 0))
}
function versusRest(k: ObjectiveId, vr: { absolute: number; relative: number | null } | null, n: number) {
  if (!vr) return null
  if (objectives[k].direction === 'min') return num(Math.abs(vr.absolute), 1) + ' points ' + (vr.absolute < 0 ? 'lower' : 'higher') + ' than other posts'
  if (vr.relative !== null && n >= contentConfig.descriptiveBelow) return Math.abs(vr.relative) < 0.5 ? 'Same as other posts' : num(Math.abs(vr.relative), 0) + '% ' + (vr.relative > 0 ? 'higher' : 'lower') + ' than other posts'
  return change(k, vr.absolute) + ' vs other posts'
}
const evidence = (n: number) => { const t = tierOf(n); return t === 'descriptive' ? 'early signal' : t === 'limited' ? 'growing evidence' : 'solid evidence' }
function plainReason(r: string | null) {
  if (!r) return 'Not available'
  if (/fixed-age|lifetime observation/.test(r)) return 'Not measured at this age'
  if (/different paid or organic/.test(r)) return 'Only measured with a different reach type'
  if (/attention metrics are not available/.test(r)) return 'Watch data is for Reels only'
  if (/withheld/.test(r)) return 'Not shared by Instagram'
  if (/duration/i.test(r)) return 'Reel length not recorded'
  if (/unsupported/.test(r)) return 'Not available for this format'
  if (/Reach is zero/.test(r)) return 'No reach recorded'
  if (/not collected|unavailable/.test(r)) return 'Not recorded'
  return sentence(r)
}

type SortKey = 'objective' | 'published' | 'views'
function Library({ items, objective, typical, nameOf, link, selectedId, onSelect, ageNote, sort }: { items: Item[]; objective: ObjectiveId; typical: number | null; nameOf: (i: Item) => string; link: boolean; selectedId: string | null; onSelect: (id: string) => void; ageNote: string; sort: SortKey }) {
  const [all, setAll] = useState(false)
  const ordered = useMemo(() => {
    if (sort === 'objective') { const r = rank(items, objective); return [...r.ranked, ...r.excluded] }
    if (sort === 'views') { const r = rank(items, 'views'); return [...r.ranked, ...r.excluded] }
    return [...items].sort((x, y) => (y.published ?? 0) - (x.published ?? 0) || (x.id < y.id ? -1 : 1))
  }, [items, objective, sort])
  const positions = useMemo(() => new Map(rank(items, objective).ranked.map((i, n) => [i.id, n + 1])), [items, objective])
  const shown = all ? ordered : ordered.slice(0, 8)
  const context = (['views', 'engagement', 'watchRatio', 'skipRate'] as const).filter(k => k !== objective)
  return <>
    <div className={'ix-table-wrap ' + s.wrap}><table className="ix-table"><caption className="sr-only">Your posts for the selected filters</caption>
      <thead><tr><th className="num">#</th><th>Post</th><th className="num">{goals[objective].label}</th><th className="num">Vs typical post</th>{context.map(k => <th key={k} className="num">{goals[k].label}</th>)}<th><span className="sr-only">Compare</span></th></tr></thead>
      <tbody>{shown.map(i => { const v = i.values[objective], vs = versus(objective, v, typical)
        return <tr key={i.id} className={i.id === selectedId ? s.selected : undefined}>
          <td className={'num ' + s.rank}>{positions.get(i.id) ?? '—'}</td>
          <td><span className={s.post}><strong>{i.permalink && link ? <a href={i.permalink} target="_blank" rel="noopener noreferrer">{nameOf(i)}</a> : nameOf(i)}</strong>
            <small>{singular[i.format]} · {topicName(i.category)} · {dateOf(i.published)}</small></span></td>
          <td className="num">{v !== null ? <strong>{show(objective, v)}</strong> : <span className={s.dim}>{plainReason(i.reasons[objective])}</span>}</td>
          <td className="num">{vs ? <span className={s.times + (better(objective, v, typical) ? '' : ' ' + s.low)}>{vs}</span> : <span className={s.dim}>—</span>}</td>
          {context.map(k => <td key={k} className="num">{val(k, i.values[k])}</td>)}
          <td><button type="button" className={s.compare} aria-pressed={i.id === selectedId} onClick={() => onSelect(i.id)} aria-label={'Compare ' + nameOf(i) + ' with your earlier posts'}>Compare</button></td>
        </tr> })}</tbody></table></div>
    {ordered.length > 8 && <button type="button" className={s.more} onClick={() => setAll(!all)}>{all ? 'Show fewer posts' : 'Show all ' + ordered.length + ' posts'}</button>}
    <p className="ix-note">{ageNote} Posts without this number are listed last; missing numbers are never counted as zero.</p>
  </>
}

function Comparison({ a, item, objective, nameOf, onSelect }: { a: ContentAnalysis; item: Item | null; objective: ObjectiveId; nameOf: (i: Item) => string; onSelect: (id: string) => void }) {
  const b = useMemo(() => item ? benchmark(a.pool, item, objective) : null, [a.pool, item, objective])
  const picker = <label className="ix-field" htmlFor="cnt-post"><span>Post</span><select id="cnt-post" className="ix-select" value={item?.id ?? ''} onChange={e => onSelect(e.target.value)}>
    {[...a.cohort].sort((x, y) => (y.published ?? 0) - (x.published ?? 0)).map((i,index) => <option key={i.id} value={i.id} title={nameOf(i)}>{index+1} · {dateOf(i.published)}</option>)}</select></label>
  const fmt = item ? word(item.format) : 'post'
  return <Section id="cnt-compare" title="One post against your earlier posts" subtitle={item ? 'How ' + nameOf(item) + ' compares with your own earlier ' + fmt + 's.' : 'Pick a post to compare.'} actions={picker}>
    {!b || !item ? <EmptyState compact title="Pick a post to compare" body="Choose a post above, or use Compare in the post list." />
      : b.value === null ? <EmptyState compact title={'This post has no ' + goals[objective].label.toLowerCase().replace(/\breel\b/, 'Reel') + ' yet'} body={plainReason(b.reason) + '. Pick another goal or another post.'} />
      : b.n === 0 ? <EmptyState compact title={'No earlier ' + fmt + 's to compare with'} body={'This is your first ' + fmt + ' with ' + goals[objective].label.toLowerCase().replace(/\breel\b/, 'Reel') + ' in this view, so there is nothing earlier to compare it with yet.'} />
      : <div className={s.stack}>
        <Bars label={'This post against your typical earlier ' + fmt} rows={[
          { id: 'this', label: 'This post', value: b.value, display: show(objective, b.value), highlight: true },
          { id: 'typical', label: 'Typical earlier ' + fmt, value: b.stats.median ?? 0, display: val(objective, b.stats.median), muted: true },
        ]} />
        <dl className={s.summary}>
          <div><dt>Difference</dt><dd>{change(objective, b.difference)}<small>{b.relative !== null ? (b.relative > 0 ? '+' : b.relative < 0 ? '−' : '') + num(Math.abs(b.relative), 0) + '% vs typical' : 'Against your typical earlier ' + fmt}</small></dd></div>
          {b.percentile !== null && <div><dt>Better than</dt><dd>{num(objectives[objective].direction === 'min' ? 100 - b.percentile : b.percentile, 0)}%<small>of your earlier {fmt}s</small></dd></div>}
          <div><dt>Based on</dt><dd>{b.n} {fmt}{b.n === 1 ? '' : 's'}<small>{sentence(evidence(b.n))}</small></dd></div>
        </dl>
        {b.n >= 4 && b.stats.q1 !== null && b.stats.q3 !== null && <p className="ix-note">The middle half of your earlier {fmt}s scored between {show(objective, b.stats.q1)} and {show(objective, b.stats.q3)}.</p>}
      </div>}
    <Explainer>
      <p>This post is compared only with your own {fmt}s that were published before it and measured no later than it. Other creators are never part of the comparison.</p>
      <p>The typical earlier post is the middle one when they are lined up from lowest to highest, so one unusual post does not distort it. With fewer than {contentConfig.descriptiveBelow} earlier posts we call the result an early signal; from {contentConfig.limitedBelow} posts it is solid evidence.</p>
    </Explainer>
  </Section>
}

interface Pt { x: number; y: number; name: string; front: boolean }
function ScatterTip({ active, payload, x, y }: { active?: boolean; payload?: ReadonlyArray<{ payload?: unknown }>; x: ObjectiveId; y: ObjectiveId }) {
  const p = active ? payload?.[0]?.payload as Pt | undefined : undefined
  if (!p) return null
  return <div className={s.tip}><strong>{p.name}</strong>{goals[x].label}: {show(x, p.x)}<br />{goals[y].label}: {show(y, p.y)}{p.front && <><br />No other post beat it on both</>}</div>
}
function Balance({ a, item, pair, setPair, nameOf, unequal }: { a: ContentAnalysis; item: Item | null; pair: [ObjectiveId, ObjectiveId]; setPair: (p: [ObjectiveId, ObjectiveId]) => void; nameOf: (i: Item) => string; unequal: boolean }) {
  // The format follows the post selected for comparison unless the creator picks another one here.
  const [chosen, setChosen] = useState<MediaFormat | ''>('')
  const formatsPresent = [...new Set(a.cohort.map(i => i.format))].sort()
  const format: MediaFormat = chosen && formatsPresent.includes(chosen) ? chosen : item?.format ?? 'reel'
  const peers = useMemo(() => a.cohort.filter(i => i.format === format), [a.cohort, format])
  const f = useMemo(() => frontier(peers, pair), [peers, pair])
  const front = new Set(f.frontier)
  const points: Pt[] = peers.filter(i => i.values[pair[0]] !== null && i.values[pair[1]] !== null).map(i => ({ x: i.values[pair[0]]!, y: i.values[pair[1]]!, name: nameOf(i), front: front.has(i.id) }))
  const tick = (k: ObjectiveId) => (v: number) => objectives[k].unit === '%' ? num(v, 0) + '%' : objectives[k].unit === 's' ? num(v, 0) + ' s' : compact(v, 1)
  const pickers = <div className={s.pickers}>
    <label className="ix-field" htmlFor="cnt-balance-format"><span>Format</span><select id="cnt-balance-format" className="ix-select" value={format} onChange={e => setChosen(e.target.value as MediaFormat)}>
      {formatsPresent.map(x => <option key={x} value={x}>{formatLabels[x]}</option>)}</select></label>
    {[0, 1].map(n => <label key={n} className="ix-field" htmlFor={'cnt-goal-' + n}><span>{n ? 'Up' : 'Across'}</span>
    <select id={'cnt-goal-' + n} className="ix-select" value={pair[n]} onChange={e => { const next = [...pair] as [ObjectiveId, ObjectiveId]; next[n] = e.target.value as ObjectiveId; setPair(next) }}>
      {objectiveIds.filter(k => k !== pair[1 - n]).map(k => <option key={k} value={k}>{goals[k].label}</option>)}</select></label>)}</div>
  const frontItems = f.frontier.map(id => a.cohort.find(x => x.id === id)!).filter(Boolean)
  return <Section id="cnt-balance" title="Strong posts for two goals at once" subtitle={'Each dot is one of your ' + word(format, true) + '. Highlighted ones were not beaten on both goals by any other ' + word(format) + '.'}>
    <div style={{ marginBottom: 14 }}>{pickers}</div>
    {f.state !== 'available' ? <EmptyState compact title="Not enough posts with both numbers" body={'At least two ' + word(format, true) + ' need both ' + goals[pair[0]].label.toLowerCase().replace(/\breel\b/, 'Reel') + ' and ' + goals[pair[1]].label.toLowerCase().replace(/\breel\b/, 'Reel') + '.' + ((objectives[pair[0]].attention || objectives[pair[1]].attention) && format !== 'reel' && format !== 'video' ? ' Watch data is for Reels only, so choose Reels or two other goals.' : ' Try a different pair of goals or another format.')} />
      : <>
        <Legend items={[{ label: 'Strong on both goals', kind: 'primary' }, { label: 'Other ' + word(format, true), kind: 'secondary' }]} />
        <div className="ix-chart small" role="img" aria-label={frontItems.length + ' ' + word(format, true) + ' were not beaten on both ' + goals[pair[0]].label + ' and ' + goals[pair[1]].label + '.'}>
          <ResponsiveContainer width="100%" height="100%"><ScatterChart margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="var(--border)" />
            <XAxis type="number" dataKey="x" name={goals[pair[0]].label} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} tickFormatter={tick(pair[0])} domain={['auto', 'auto']} />
            <YAxis type="number" dataKey="y" name={goals[pair[1]].label} width={52} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} tickFormatter={tick(pair[1])} domain={['auto', 'auto']} />
            <ZAxis range={[60, 60]} />
            <Tooltip cursor={{ strokeDasharray: '3 3' }} content={p => <ScatterTip active={p.active} payload={p.payload} x={pair[0]} y={pair[1]} />} />
            <Scatter data={points.filter(p => !p.front)} fill="var(--blue)" fillOpacity={0.38} isAnimationActive={false} />
            <Scatter data={points.filter(p => p.front)} fill="var(--purple)" isAnimationActive={false} />
          </ScatterChart></ResponsiveContainer></div>
        <ul className="ix-list" style={{ marginTop: 12 }}>{frontItems.slice(0, 5).map(i => <li key={i.id}><span>{nameOf(i)}</span>
          <strong>{show(pair[0], i.values[pair[0]])} · {show(pair[1], i.values[pair[1]])}</strong></li>)}</ul>
        {frontItems.length > 5 && <p className="ix-note">And {frontItems.length - 5} more highlighted in the chart.</p>}
        {unequal && <p className="ix-note">Older posts have had longer to collect results. Choose “First 7 days” above for a fairer comparison.</p>}
      </>}
    <Explainer>
      <p>A post is highlighted when no other {word(format)} did better on both goals. Each highlighted post is a different example of strong content, so pick the one closest to what you want next.</p>
      <p>The format starts with the post selected for comparison, and you can change it above. Posts missing either number are left out rather than counted as zero, and no combined score is used.</p>
    </Explainer>
  </Section>
}

function Topics({ a, objective }: { a: ContentAnalysis; objective: ObjectiveId }) {
  const cats = useMemo(() => categories(a.cohort, objective), [a.cohort, objective])
  const t = useMemo(() => tags(a.cohort, objective), [a.cohort, objective])
  const p = useMemo(() => successPatterns(a.cohort, objective), [a.cohort, objective])
  const goal = goals[objective].label.toLowerCase().replace(/\breel\b/, 'Reel')
  const rows: BarRow[] = cats.filter(c => c.objectiveMedian !== null).map(c => ({ id: c.key, label: topicName(c.label), value: c.objectiveMedian!, display: show(objective, c.objectiveMedian),
    note: c.eligible + ' post' + (c.eligible === 1 ? '' : 's') + (c.eligible < contentConfig.descriptiveBelow ? ' · early signal' : '') + (versusRest(objective, c.versusRest, c.eligible) ? ' · ' + versusRest(objective, c.versusRest, c.eligible) : ''),
    muted: c.label === 'Unclassified' || c.eligible < contentConfig.descriptiveBelow }))
  const onlyUnclassified = cats.every(c => c.label === 'Unclassified')
  return <Section id="cnt-topics" title="Topics" subtitle={'Typical ' + goal + ' for each topic you assign to your posts.'}>
    {onlyUnclassified || !rows.length ? <EmptyState compact title="No topics to compare yet" body={onlyUnclassified ? 'Add a topic to your posts to see which subjects your audience responds to.' : 'None of these posts has ' + goal + ' yet. Try another goal.'} />
      : <Bars label={'Typical ' + goal + ' by topic'} rows={rows} />}
    {p.patterns.length > 0 && <>
      <h3 className={s.sub} style={{ marginTop: 20 }}>What tends to work</h3>
      <ul className="ix-list">{p.patterns.slice(0, 5).map(x => <li key={x.key}><span className={s.listRow}><span className={'ix-pill ' + (x.actionable ? 'ok' : 'muted') + ' ' + s.pill}>{x.actionable ? 'Worth testing' : 'Early signal'}</span>
        <span>{x.attributes.map(v => bandShort[v] ? 'Reels ' + bandShort[v].toLowerCase() : v).join(' · ')}<small>{x.n} posts · typical {show(objective, x.median)} vs {show(objective, x.restMedian)} for other posts</small></span></span>
        <strong>{versus(objective, x.median, x.restMedian) ?? change(objective, x.absolute)}</strong></li>)}</ul>
    </>}
    {t.groups.length > 0 && <details className={s.details}><summary>Tags and hashtags ({t.groups.length})</summary>
      <div className={'ix-table-wrap ' + s.wrap}><table className="ix-table"><caption className="sr-only">Typical {goal} by tag and hashtag</caption>
        <thead><tr><th>Tag</th><th>Type</th><th className="num">Posts</th><th className="num">Typical {goal}</th><th className="num">Vs posts without it</th></tr></thead>
        <tbody>{t.groups.map(g => <tr key={g.key}><td>{g.label}</td><td>{g.source === 'creator tag' ? 'Your tag' : 'Caption hashtag'}</td><td className="num">{g.count}</td><td className="num">{val(objective, g.objectiveMedian)}</td>
          <td className="num">{g.versusRest ? change(objective, g.versusRest.absolute) : '—'}</td></tr>)}</tbody></table></div>
      <p className="ix-note">A post can carry several tags, so tag counts overlap and are never added together.{t.untagged ? ' ' + t.untagged + ' posts have no tags.' : ''}</p></details>}
    <Explainer>
      <p>Topics are the ones you assign; posts without a topic stay as “No topic” and are never guessed. Each topic is compared with all your other posts.</p>
      <p>“What tends to work” compares a few simple groups (format, topic and Reel length) with the rest of your posts. A group is worth testing only when both it and the comparison have at least {contentConfig.patternMinGroup} posts. Several groups are compared, so treat a strong group as an idea to test, not a proven rule.</p>
    </Explainer>
  </Section>
}

function Portfolio({ a }: { a: ContentAnalysis }) {
  const c = a.portfolio.categories
  const rows: BarRow[] = c.rows.map(r => ({ id: r.label, label: r.label, value: 100 * r.publishedShare, display: pct(r.publishedShare) + ' of posts', note: r.viewsShare === null ? 'Views not available' : pct(r.viewsShare) + ' of views' }))
  return <Section id="cnt-portfolio" title="What you post vs where views come from" subtitle="Share of your posts in each topic, next to that topic’s share of your views.">
    {!rows.length ? <EmptyState compact title="No topics assigned yet" body="Add a topic to your posts to see how your content mix compares with where your views come from." />
      : <>
        <Legend items={[{ label: 'Share of posts', kind: 'primary' }, { label: 'Share of views', kind: 'secondary' }]} />
        <Bars label="Share of posts and of views by topic" rows={rows} compare={c.rows.map(r => r.viewsShare === null ? null : 100 * r.viewsShare)} />
        <p className="ix-note">{c.rows[0].label} is your most frequent topic, at {pct(c.published?.top1 ?? null)} of your posts.{c.unclassified ? ' ' + c.unclassified + ' post' + (c.unclassified === 1 ? ' has' : 's have') + ' no topic and ' + (c.unclassified === 1 ? 'is' : 'are') + ' left out of these shares.' : ''} A focused mix is not a problem in itself.</p>
      </>}
  </Section>
}

function Formats({ a }: { a: ContentAnalysis }) {
  return <Section id="cnt-formats" title="Formats" subtitle="Typical results for each format you published in this period.">
    {!a.formats.length ? <EmptyState compact title="No formats to compare" body="None of these posts has the numbers needed to compare formats." />
      : <div className={'ix-table-wrap ' + s.wrap}><table className="ix-table"><caption className="sr-only">Typical results by format</caption>
        <thead><tr><th>Format</th><th className="num">Posts</th><th className="num">Views</th><th className="num">Accounts reached</th><th className="num">Engagement rate</th><th className="num">Saves per 1,000</th><th className="num">Shares per 1,000</th><th className="num">Share watched</th></tr></thead>
        <tbody>{a.formats.map(f => <tr key={f.format}><td><strong>{formatLabels[f.format]}</strong>{f.limited && <><br /><span className={s.dim}>Early signal</span></>}</td><td className="num">{f.items}</td>
          <td className="num">{val('views', f.viewsMedian)}</td><td className="num">{val('reach', f.reachMedian)}</td><td className="num">{val('engagement', f.median)}</td>
          <td className="num">{f.savesUnsupported && f.saveMedian === null ? <span className={s.dim}>Not available</span> : val('saves', f.saveMedian)}</td><td className="num">{val('shares', f.shareMedian)}</td>
          <td className="num">{f.attention ? val('watchRatio', f.watchRatioMedian) : <span className={s.dim}>Reels only</span>}</td></tr>)}</tbody></table></div>}
    <Explainer>
      <p>Each number is the typical (middle) post of that format. Watch time is shown only for Reels and is never compared with images or carousels.</p>
      <p>A format with few posts is marked as an early signal. Differences between formats show what happened, not that one format causes better results.</p>
    </Explainer>
  </Section>
}

function Attention({ a, nameOf }: { a: ContentAnalysis; nameOf: (id: string) => string }) {
  const m = a.attention.medians, cov = a.attention.coverage
  const none = m.avgWatchTime === null && m.watchRatio === null && m.skipRate === null
  const kinds = (Object.keys(contrastText) as ContrastKind[]).map(k => ({ k, list: a.attention.contrasts.filter(c => c.kind === k) })).filter(x => x.list.length)
  return <Section id="cnt-attention" title="How Reels hold attention" subtitle={'Typical watch results across your ' + cov.reels + ' Reel' + (cov.reels === 1 ? '' : 's') + ' in this period.'}>
    {!cov.reels || none ? <EmptyState compact title="No Reel watch data yet" body={cov.reels ? 'Watch time and skip rate are not recorded for these Reels yet.' : 'There are no Reels in this period. Watch data is only available for Reels.'} />
      : <div className={s.stack}>
        <dl className={s.summary}>
          <div><dt>Average watch time</dt><dd>{m.avgWatchTime === null ? '—' : num(m.avgWatchTime) + ' s'}<small>Typical Reel · {cov.avgWatchTime} of {cov.reels} report it</small></dd></div>
          <div><dt>Share watched</dt><dd>{m.watchRatio === null ? '—' : num(m.watchRatio) + '%'}<small>Typical Reel · {cov.watchRatio} with a length</small></dd></div>
          <div><dt>Skip rate</dt><dd>{m.skipRate === null ? '—' : num(m.skipRate) + '%'}<small>Typical Reel · lower is better</small></dd></div>
        </dl>
        <div><h3 className={s.sub}>Reels with mixed results</h3>
          {a.attention.descriptiveOnly ? <p className="ix-note">Fewer than {contentConfig.attentionMinCohort} Reels have watch data, so only typical values are shown.</p>
            : kinds.length ? <ul className="ix-list">{kinds.map(({ k, list }) => <li key={k}><span>{contrastText[k]}<small>{list.slice(0, 3).map(c => nameOf(c.id)).join(', ')}{list.length > 3 ? ' and ' + (list.length - 3) + ' more' : ''}</small></span><strong>{list.length} Reel{list.length === 1 ? '' : 's'}</strong></li>)}</ul>
            : <p className="ix-note">No Reel did very well on one measure while doing poorly on another.</p>}</div>
      </div>}
    <Explainer>
      <p>Share watched compares average watch time with the Reel’s length. It is an average, not the share of people who watched to the end, and replays can push it above 100%. No drop-off curve is available, and none is estimated.</p>
      <p>A Reel has mixed results when it is in the top quarter of your other Reels on one measure and the bottom quarter on another, and clearly away from your typical Reel on both. This describes outcomes, not causes.</p>
    </Explainer>
  </Section>
}

function Durations({ a }: { a: ContentAnalysis }) {
  const d = a.durations
  const rows: BarRow[] = d.bands.filter(b => b.count > 0 && b.watchRatio !== null).map(b => ({ id: b.id, label: bandShort[b.label] ?? b.label, value: b.watchRatio!, display: show('watchRatio', b.watchRatio) + ' watched',
    note: b.count + ' Reel' + (b.count === 1 ? '' : 's') + (b.enough ? '' : ' · early signal') + ' · ' + val('views', b.views) + ' views', muted: !b.enough }))
  return <Section id="cnt-duration" title="Reel length" subtitle={'Typical share watched by Reel length. ' + d.withDuration + ' of ' + d.reels + ' Reels have a recorded length.'}>
    {!d.withDuration || !rows.length ? <EmptyState compact title="No Reel lengths to compare yet" body={d.reels ? 'Record the length and watch time of your Reels to compare how different lengths perform.' : 'There are no Reels in this period.'} />
      : <Bars label="Typical share watched by Reel length" rows={rows} />}
    <Explainer>
      <p>Longer Reels naturally show a lower share watched for the same watch time, so compare views and shares too before changing your usual length.</p>
      <p>The length groups are for comparison only, not recommended lengths. A group with fewer than {contentConfig.durationMinPerBand} Reels is an early signal. Topic, timing and audience also affect these results.</p>
    </Explainer>
  </Section>
}

function Longevity({ a, nameOf }: { a: ContentAnalysis; nameOf: (id: string) => string }) {
  const lg = a.longevity
  const top = [...lg.rows].filter(r => r.afterWeekShare !== null).sort((x, y) => y.afterWeekShare! - x.afterWeekShare! || (x.id < y.id ? -1 : 1)).slice(0, 6)
  return <Section id="cnt-longevity" title="How views build up over time" subtitle="How much of each post’s views arrived after its first week.">
    {!lg.tracked ? <EmptyState compact title="Not enough snapshots yet" body="We need at least two measurements of the same post over time to show how its views build up." />
      : <div className="ix-row even">
        <dl className={s.summary}>
          <div><dt>Views after week 1</dt><dd>{pct(lg.medianAfterWeekShare, 1)}<small>Typical post · {lg.afterWeek} posts measured after week 1</small></dd></div>
          <div><dt>Still gaining</dt><dd>{lg.continuing}<small>Posts with at least {100 * contentConfig.longevityMinGainShare}% of views after week 1</small></dd></div>
          <div><dt>Posts tracked</dt><dd>{lg.tracked}<small>Measured more than once</small></dd></div>
        </dl>
        {top.length > 0 ? <div><h3 className={s.sub}>Longest-lasting posts</h3>
          <Bars label="Share of views gained after the first week" rows={top.map(r => ({ id: r.id, label: nameOf(r.id), value: 100 * r.afterWeekShare!, display: pct(r.afterWeekShare, 1), note: compact(r.latestViews, 1) + ' views' }))} /></div>
          : <p className="ix-note">No post has a measurement from both its first week and later yet.</p>}
      </div>}
    {a.periodActivity && <p className="ix-note">During the last {a.options.period} days your posts collected {a.periodActivity.views === null ? 'an unknown number of' : num(a.periodActivity.views, 0)} views across {a.periodActivity.items} posts. This counts views in the period, which differs from lifetime totals of posts published in it.</p>}
    <Explainer>
      <p>We compare a post’s views at about one week old with its latest views. Only real measurements are used: nothing is projected or forecast, and measurements are never added together.</p>
    </Explainer>
  </Section>
}

function insightItem(i: ContentInsight, a: ContentAnalysis, objective: ObjectiveId, unequal: boolean, gaps: string[]): InsightItem | null {
  const ev = (n: number) => plain(i.evidence[n]?.value ?? '')
  const ages = unequal ? ['Older posts have had longer to collect views.'] : []
  const cause = 'This describes what happened, not what caused it.'
  if (i.id === 'views-concentration') return { id: i.id, kind: 'context', title: 'One post brought in most of your views', body: plain(i.explanation), action: i.action,
    facts: [{ label: 'Its share of views', value: ev(0) }, { label: 'Its views', value: ev(1) }], why: ['One big post doesn’t mean your other posts are weak.', ...ages] }
  if (i.id === 'attention-standout') return { id: i.id, kind: 'opportunity', title: 'A Reel held attention far better than usual', why: ['Share watched is an average, not how many people watched to the end.', cause],
    body: plain(i.explanation.split(' had a watch-time ratio')[0]) + ' was watched for ' + ev(0) + ' of its length on average, against ' + ev(1) + ' for your typical earlier Reel.',
    facts: [{ label: 'Share watched', value: ev(0) }, { label: 'Typical earlier Reel', value: ev(1) }, ...(i.evidence[3] ? [{ label: 'Skip rate vs usual', value: ev(3) }] : [])], action: i.action }
  if (i.id.startsWith('pattern-')) {
    const p = successPatterns(a.cohort, objective).patterns.find(x => 'pattern-' + x.key === i.id)
    if (!p) return null
    const attrs = p.attributes.map(v => bandShort[v] ? 'Reels ' + bandShort[v].toLowerCase() : v)
    return { id: i.id, kind: 'opportunity', title: attrs.join(' · ') + ' stand' + (attrs.length === 1 && !attrs[0].startsWith('Reels') ? 's' : '') + ' out on ' + goals[objective].label.toLowerCase().replace(/\breel\b/, 'Reel'),
      body: goals[objective].label + ': ' + val(objective, p.median) + ' on a typical post in this group (' + attrs.join(' · ') + '), against ' + val(objective, p.restMedian) + ' for your other posts.',
      facts: [{ label: 'This group', value: p.n + ' posts' }, { label: 'Vs other posts', value: versus(objective, p.median, p.restMedian) ?? change(objective, p.absolute) }],
      action: 'Test it: publish a planned set of similar posts with and without this pattern, then compare them at the same age.',
      why: ['Several groups of posts were compared, so one can stand out by chance.', 'Topic, timing and audience can overlap with this pattern.',
        ...(objective === 'watchRatio' && p.key.includes('band=') ? ['Shorter Reels naturally show a higher share watched.'] : []), cause, ...ages] }
  }
  if (i.id === 'objectives-diverge') {
    const [rName, rVal] = ev(0).split(' · '), [wName, wVal] = ev(1).split(' · ')
    return { id: i.id, kind: 'context', title: 'Your best Reel for reach isn’t your best for attention', body: rName + ' reached the most accounts (' + rVal + '), while ' + wName + ' was watched the most (' + wVal + ' of its length).',
      action: 'Pick the example that matches your next goal: reach for discovery, share watched for attention.', why: ['These are different examples of strong content, not a guaranteed formula.'] }
  }
  if (i.id.startsWith('contrast-')) {
    const kind = i.id.slice(9) as ContrastKind, list = a.attention.contrasts.filter(c => c.kind === kind)
    return { id: i.id, kind: 'attention', title: contrastText[kind] ?? plain(i.title), body: (list.length > 1 ? list.length + ' Reels, including ' + ev(0) + ',' : ev(0)) + ' did very well on one measure and poorly on another, compared with your other Reels.',
      action: i.action, why: [cause, ...ages] }
  }
  if (i.id === 'duration-bands') {
    const bands = a.durations.bands.filter(b => b.enough && b.watchRatio !== null).sort((x, y) => y.watchRatio! - x.watchRatio!)
    const hi = bands[0], lo = bands.at(-1)!
    return { id: i.id, kind: 'opportunity', title: 'Reels ' + bandWords[hi.id] + ' kept viewers watching longest', action: i.action,
      body: 'Reels ' + bandWords[hi.id] + ' were watched for ' + show('watchRatio', hi.watchRatio) + ' of their length on average, against ' + show('watchRatio', lo.watchRatio) + ' for Reels ' + bandWords[lo.id] + '.',
      facts: bands.slice(0, 3).map(b => ({ label: bandShort[b.label] ?? b.label, value: show('watchRatio', b.watchRatio) })),
      why: ['Shorter Reels naturally reach a higher share watched for the same watch time.', 'Length groups are for comparison, not recommended lengths.', cause] }
  }
  if (i.id === 'duration-insufficient') return { id: i.id, kind: 'gap', title: 'Not enough Reels yet to say which length works best', action: i.action,
    body: a.durations.bands.filter(b => b.enough && b.watchRatio !== null).length < 2 ? 'Fewer than two length groups have ' + contentConfig.durationMinPerBand + ' or more Reels with watch data.' : 'The length groups perform about the same once normal variation is taken into account.' }
  if (i.id === 'continued-accumulation') return { id: i.id, kind: 'opportunity', title: 'Several posts kept finding viewers after their first week', action: i.action,
    body: a.longevity.continuing + ' posts got at least ' + 100 * contentConfig.longevityMinGainShare + '% of their views after the first week.', facts: [{ label: 'Typical views after week 1', value: ev(1) }] }
  if (i.id === 'front-loaded') return { id: i.id, kind: 'context', title: 'Most views arrive in the first week', action: i.action,
    body: 'A typical post got only ' + ev(0) + ' of its views after its first week.' }
  if (i.id === 'topic-concentration') {
    const top = a.portfolio.categories.rows[0]
    return { id: i.id, kind: 'context', title: 'Most of your posts are about ' + top.label, action: i.action,
      body: top.label + ' makes up ' + pct(top.publishedShare) + ' of your posts' + (top.viewsShare !== null ? ' and brings in ' + pct(top.viewsShare) + ' of your views' : '') + '. A focused niche can be a strength.',
      facts: [{ label: 'Share of posts', value: pct(top.publishedShare) }, { label: 'Share of views', value: pct(top.viewsShare) }], why: ['Focusing on one topic is not a problem in itself.'] }
  }
  if (i.id === 'data-limitations') return gaps.length ? { id: i.id, kind: 'gap', title: 'Some comparisons are limited by missing details', body: gaps.join(' '),
    action: 'Record each post’s length, watch time and results at 24 hours and 7 days for fairer comparisons.', why: ['Missing values are left out, never counted as zero.'] } : null
  return { id: i.id, kind: 'context', title: plain(i.title), body: plain(i.explanation), action: plain(i.action) }
}

import {useInstagram} from './instagram-context'
export function ContentIntelligence({ period, onPeriod }: { period: Period; onPeriod: (period: Period) => void }) {
  const live=useInstagram()
  const [source, setSource] = useState<ContentScenario | ''>('')
  const [objective, setObjective] = useState<ObjectiveId>('views')
  const [basis, setBasis] = useState<Basis>('lifetime')
  const [scope, setScope] = useState<PaidScope | ''>('')
  const [format, setFormat] = useState<MediaFormat | 'all'>('all')
  const [topic, setTopic] = useState('all')
  const [selectedId, setSelectedId] = useState('')
  const [pair, setPair] = useState<[ObjectiveId, ObjectiveId]>(['reach', 'watchRatio'])
  const [sort, setSort] = useState<SortKey>('objective')
  const profile = useMemo(() => live?.content ?? (source ? makeContentScenario(source) : ownProfile), [source,live])
  const asOf = useMemo(() => source ? contentDemoAsOf : kolkataToday(), [source])
  const prep = useMemo(() => prepareContent(profile, asOf), [profile, asOf])
  const a = useMemo(() => analyzeContent(prep, { period, basis, scope: scope || undefined }), [prep, period, basis, scope])
  const insights = useMemo(() => a ? contentInsights(a, objective) : [], [a, objective])
  const items = useMemo(() => a ? a.cohort.filter(i => (format === 'all' || i.format === format) && (topic === 'all' || (i.category ?? 'Unclassified') === topic)) : [], [a, format, topic])
  const ranked = useMemo(() => rank(items, objective), [items, objective])
  const overall = useMemo(() => rank(a?.cohort ?? [], objective), [a, objective])

  const chooseSource = (v: ContentScenario | '') => { setSource(v); setScope(''); setSelectedId(''); setTopic('all'); setFormat('all') }
  const basisInfo = bases.find(b => b.value === basis)!
  const controls = <>
    {!live&&<DataSelect id="cnt-data" value={source} onChange={chooseSource} examples={examples} />}
    <PeriodSelect id="cnt-period" value={period} onChange={onPeriod} options={periods} />
    <label className="ix-field" htmlFor="cnt-basis"><span>Results</span><select id="cnt-basis" className="ix-select" value={String(basis)} onChange={e => setBasis(e.target.value === 'lifetime' ? 'lifetime' : Number(e.target.value) as Basis)}>
      {bases.map(b => { const none = a && b.value !== 'lifetime' && !a.fixedAge.some(f => f.hours === b.value)
        return <option key={String(b.value)} value={String(b.value)}>{b.label}{none ? ' (not recorded)' : ''}</option> })}</select></label>
    {a && a.scopes.length > 1 && <label className="ix-field" htmlFor="cnt-scope"><span>Includes</span><select id="cnt-scope" className="ix-select" value={scope || a.scope} onChange={e => setScope(e.target.value as PaidScope)}>
      {a.scopes.map(x => <option key={x} value={x}>{scopeText[x] ?? scopeLabels[x]}</option>)}</select></label>}
  </>
  const footnote = <Footnote>{source ? 'Example data for a fictional account, shown to preview this page. ' : ''}Detailed content analytics are private to this workspace and are not shown on your public portfolio or media kit. No media files are downloaded or stored, and captions are only read for your own hashtags.</Footnote>
  if (!a) return <div className="ix-root" aria-label="Content intelligence">
    <Headline tone="empty" label="Content performance" controls={controls} example={!!source} title="We couldn’t read this content data" why="The records could not be validated, so no results are shown rather than risking wrong numbers." next="Check that all post data comes from the same account, then refresh." />
    {footnote}</div>

  const simulated = a.provenance === 'simulated'
  const nameOf = (i: Item) => { const t = i.title ?? 'Untitled post'; return simulated ? t.replace(/^Demo post/, 'Example post') : t }
  const nameById = (id: string) => { const i = a.cohort.find(x => x.id === id); return i ? nameOf(i) : 'Untitled post' }
  const unequal = basis === 'lifetime' && !a.ages.compatible
  const cov = a.attention.coverage
  const gaps = [
    a.unobserved ? a.unobserved + ' post' + (a.unobserved === 1 ? '' : 's') + ' from this period ' + (a.unobserved === 1 ? 'wasn’t' : 'weren’t') + ' measured ' + basisInfo.phrase + (a.scopes.length > 1 ? ' for ' + scopeText[a.scope].toLowerCase() + ' results' : '') + '.' : '',
    a.undated ? a.undated + ' post' + (a.undated === 1 ? ' has' : 's have') + ' no publish date, so ' + (a.undated === 1 ? 'it' : 'they') + ' can’t be placed in a period.' : '',
    unequal && a.cohort.length ? 'Your posts are ' + num((a.ages.min ?? 0) / 24, 0) + ' to ' + num((a.ages.max ?? 0) / 24, 0) + ' days old, so older posts have had longer to collect views.' + (a.fixedAge.length ? ' Choose “First 7 days” for a fair comparison.' : '') : '',
    cov.reels && (cov.duration < cov.reels || cov.avgWatchTime < cov.reels) ? 'Of your ' + cov.reels + ' Reels, ' + cov.duration + ' have a recorded length and ' + cov.avgWatchTime + ' have watch time.' : '',
    a.portfolio.categories.unclassified ? a.portfolio.categories.unclassified + ' post' + (a.portfolio.categories.unclassified === 1 ? ' doesn’t' : 's don’t') + ' have a topic yet.' : '',
  ].filter(Boolean)
  const comparable=overall.ranked.length>=2
  const mapped = (comparable?insights:[]).map(i => insightItem(i, a, objective, unequal, gaps)).filter((x): x is InsightItem => x !== null)
  const lead = mapped.find(i => i.kind !== 'gap')
  const goal = goals[objective]

  // Whole-module empty state: nothing published in this period can be analyzed.
  if (!a.cohort.length) {
    const own = !source, reported = a.reported.map(r => ({ ...r, n: Number(r.value.replace(/,/g, '')) }))
    const best = reported.find(r => r.label === 'Highest lifetime views'), typ = reported.find(r => r.label === 'Median Reel views')
    const metrics: MetricItem[] = [
      ...(a.legacy.length ? [{ label: 'Posts listed', value: String(a.legacy.length), note: 'Recent posts with reported views' }] : []),
      ...['Highest lifetime views', 'Median Reel views', 'Average Reel views'].map(l => reported.find(r => r.label === l)).filter((r): r is typeof reported[number] => !!r)
        .map(r => ({ label: reportedText[r.label]?.label ?? r.label, value: Number.isFinite(r.n) ? Math.round(r.n).toLocaleString('en-IN') : r.value, note: reportedText[r.label]?.note ?? 'As reported' })),
    ]
    const needs = own || !a.metadataCount ? ['A publish date and time for each post', 'Likes, comments, shares and saves for each post', 'Reel length and watch time, for attention and length insights', 'Results at 24 hours and 7 days after posting, for fair comparisons', 'A topic for each post (optional, for topic insights)']
      : ['Results measured ' + basisInfo.phrase + ' for posts published in this period', ...(a.scopes.length > 1 ? ['Or switch “Includes” to the other reach type'] : [])]
    return <div className="ix-root" aria-label="Content intelligence">
      <Headline tone={best && typ ? 'neutral' : 'empty'} label="Content performance" controls={controls} example={!!source}
        title={best && typ ? 'Your best post has ' + best.n.toLocaleString('en-IN') + ' views, while a typical Reel gets about ' + Math.round(typ.n).toLocaleString('en-IN')
          : a.metadataCount ? 'No posts from the last ' + period + ' days were measured ' + basisInfo.phrase : 'Your content insights will appear once post results are recorded'}
        why={best && typ ? 'One standout post can hide how your everyday content performs. Comparing each post with your typical post shows what your audience responds to.'
          : 'Comparing each post with your own typical post shows what to make more of, and which formats, topics and lengths work for you.'}
        next={own ? 'Add publish times, interactions and Reel watch time for each post to unlock post-by-post comparisons and recommendations.'
          : a.metadataCount && basis !== 'lifetime' ? 'Switch “Results” to “Lifetime to date”' + (a.scopes.length > 1 ? ' or change “Includes”' : '') + ' to see these posts.' : 'Choose a longer period or record results for recent posts.'} />
      {metrics.length > 0 && <Metrics label="Content summary" items={metrics} />}
      <div className="ix-row">
        {a.legacy.length > 0 && <Section id="cnt-recent" title="Your recent posts" subtitle="Views as reported. Detailed comparisons need the details listed alongside.">
          <Bars label="Views of your recent posts" rows={a.legacy.map(m => ({ id: m.id, label: m.title, value: m.views, display: m.views.toLocaleString('en-IN') + ' views',
            note: m.reach.toLocaleString('en-IN') + ' reached · ' + m.suppliedRate.toFixed(1) + '% engagement' }))} />
          {a.reported.length > 0 && <p className="ix-note">The summary figures above were reported earlier. Not every post behind them is available here, so they can’t be recalculated or broken down.</p>}
        </Section>}
        <Section id="cnt-needs" title="Unlock your content insights" subtitle="Top posts, format and topic comparisons, Reel attention and what to create next.">
          <EmptyState title={own ? 'A few more details are needed per post' : 'Nothing to compare for this view'} body="To compare your posts fairly we need:" list={needs}
            hint="Missing numbers are never estimated or counted as zero." />
        </Section>
      </div>
      {footnote}
    </div>
  }

  const typical = comparable?median(overall.ranked.map(i => i.values[objective])):null
  const top = overall.ranked[0] ?? null
  const topVal = top?.values[objective] ?? null
  const ratio = comparable && top && typical !== null && typical > 0 && objectives[objective].direction === 'max' ? topVal! / typical : null
  const title = !comparable && top ? 'Not enough posts to compare' : !top ? 'None of these posts has ' + goal.label.toLowerCase().replace(/\breel\b/, 'Reel') + ' yet'
    : objectives[objective].direction === 'min' ? nameOf(top) + ' had your lowest skip rate: ' + show(objective, topVal) + ', against ' + val(objective, typical) + ' for your typical Reel'
    : ratio !== null && ratio >= 1.15 ? nameOf(top) + ' got ' + times(ratio) + ' ' + goal.phrase + ' of your typical post'
    : 'Your posts perform evenly: your best got ' + show(objective, topVal) + ', close to your typical ' + val(objective, typical)
  const tone: Tone = !top ? 'empty' : mapped.some(i => i.kind === 'opportunity') ? 'positive' : 'neutral'
  const why = !comparable?'Only posts with the same measurement can be compared.':lead ? lead.body : top ? 'Knowing how far your best posts are from your typical post shows what is worth repeating.' : 'Some goals, like watch time, are only available for Reels.'
  const next = !comparable?'Review individual results while more posts are measured.':lead?.action ?? (top ? 'Look at what your top posts have in common, and plan your next posts around it.' : 'Pick a different goal, or record this number for your posts.')
  const formatsPresent = [...new Set(a.cohort.map(i => i.format))].sort()
  const topicsPresent = [...new Set(a.cohort.map(i => i.category ?? 'Unclassified'))].sort()
  const mix = formatsPresent.map(f => a.cohort.filter(i => i.format === f).length + ' ' + word(f, true)).join(' · ')
  const selected = a.cohort.find(i => i.id === selectedId) ?? ranked.ranked[0] ?? overall.ranked[0] ?? a.cohort[0] ?? null
  const m = a.attention.medians, lg = a.longevity
  const metrics: MetricItem[] = [
    { label: 'Posts analysed', value: String(a.cohort.length), note: mix },
    { label: 'Typical post', value: val(objective, typical), note: goal.label + ' · middle of ' + overall.ranked.length + ' posts' },
    { label: 'Best post', value: val(objective, topVal), note: top ? nameOf(top) + (ratio !== null ? ' · ' + times(ratio) + ' typical' : '') : 'No post has this number yet' },
    ...(objective !== 'watchRatio' && m.watchRatio !== null ? [{ label: 'Typical Reel watched', value: num(m.watchRatio) + '%', note: m.avgWatchTime !== null ? num(m.avgWatchTime) + ' s average watch time' : 'Of its length' }] : []),
    ...(lg.medianAfterWeekShare !== null ? [{ label: 'Views after week 1', value: pct(lg.medianAfterWeekShare, 1), note: 'Share for a typical post' }] : []),
  ]
  const ageNote = unequal ? 'Results are lifetime to date, so older posts have had longer to collect views. Choose “First 7 days” above for a fair comparison.' : 'All posts are compared at the same age (' + basisInfo.label.toLowerCase().replace(/\breel\b/, 'Reel') + ').'
  const filters = <div className={s.filters}>
    <label className="ix-field" htmlFor="cnt-format"><span>Format</span><select id="cnt-format" className="ix-select" value={format} onChange={e => setFormat(e.target.value as MediaFormat | 'all')}>
      <option value="all">All formats</option>{formatsPresent.map(f => <option key={f} value={f}>{formatLabels[f]}</option>)}</select></label>
    <label className="ix-field" htmlFor="cnt-topic"><span>Topic</span><select id="cnt-topic" className="ix-select" value={topic} onChange={e => setTopic(e.target.value)}>
      <option value="all">All topics</option>{topicsPresent.map(t => <option key={t} value={t}>{topicName(t)}</option>)}</select></label>
    <label className="ix-field" htmlFor="cnt-sort"><span>Sort</span><select id="cnt-sort" className="ix-select" value={sort} onChange={e => setSort(e.target.value as SortKey)}>
      <option value="objective">Best {goal.label.toLowerCase().replace(/\breel\b/, 'Reel')} first</option><option value="views">Most views first</option><option value="published">Newest first</option></select></label>
  </div>
  const groups = [...new Set(objectiveIds.map(k => objectives[k].group))]

  return <div className="ix-root" aria-label="Content intelligence">
    <Headline tone={tone} label="Content performance" controls={controls} example={!!source} title={title} why={why} next={next} />
    <div className={s.toolbar} role="group" aria-label="Performance goal">
      <div className={s.toolbarTop}><span className={s.toolbarLabel}>Goal</span>
        <div className={s.goals}>{groups.flatMap(g => objectiveIds.filter(k => objectives[k].group === g)).map(k =>
          <button key={k} type="button" className={s.goal} aria-pressed={objective === k} title={goalGroups[objectives[k].group]} onClick={() => setObjective(k)}>{goals[k].label}</button>)}</div></div>
      <p className={s.meaning} aria-live="polite"><strong>{goal.label}:</strong> {sentence(goal.text)} {objectives[objective].direction === 'min' ? '' : 'Higher is better.'} Posts are published in the last {period} days and measured {basisInfo.phrase}.</p>
    </div>
    <Metrics label="Content summary" items={metrics} />
    <Section id="cnt-library" title={'Your posts, ranked by ' + goal.label.toLowerCase().replace(/\breel\b/, 'Reel')} subtitle={ranked.ranked.length + ' of ' + items.length + ' posts have this number. “Vs typical post” compares each one with your typical post.'} actions={filters}>
      {format === 'all' && formatsPresent.length > 1 && <p className="ix-note" style={{ marginTop: 0, marginBottom: 12 }}>Tip: choose one format for a like-for-like ranking.</p>}
      {items.length ? <Library items={items} objective={objective} typical={typical} nameOf={nameOf} link={!simulated} selectedId={selected?.id ?? null} onSelect={setSelectedId} ageNote={ageNote} sort={sort} />
        : <EmptyState compact title="No posts match these filters" body="Choose a different format or topic." />}
      <Explainer>
        <p>Your typical post is the middle one when all your posts in this period are lined up by {goal.label.toLowerCase().replace(/\breel\b/, 'Reel')}, so one viral post does not distort it. “2.1×” means a post got just over twice the typical result.</p>
        <p>Ranking uses the selected goal, then the newest post first when results are tied. Posts without the number, for example watch time on images, are listed last.</p>
      </Explainer>
    </Section>
    <div className="ix-row even">
      <Comparison a={a} item={selected} objective={objective} nameOf={nameOf} onSelect={setSelectedId} />
      <Balance a={a} item={selected} pair={pair} setPair={setPair} nameOf={nameOf} unequal={unequal} />
    </div>
    <div className="ix-row">
      <Topics a={a} objective={objective} />
      <Portfolio a={a} />
    </div>
    <Formats a={a} />
    <div className="ix-row even">
      <Attention a={a} nameOf={nameById} />
      <Durations a={a} />
    </div>
    <Longevity a={a} nameOf={nameById} />
    <Section id="cnt-insights" title="What to create next" subtitle="The most useful findings for this period, in priority order. Treat suggestions as experiments, not guaranteed results.">
      <Insights items={mapped} empty={{ title: 'Nothing stands out yet', body: 'No finding is strong enough to act on with this data. Check back as more posts are measured.' }} />
      <Explainer>
        <p>Every finding compares your posts with your own other posts. Nothing is compared with other creators, and nothing is predicted.</p>
        <p>Findings show what happened, not why it happened. Missing numbers are left out, never counted as zero.</p>
      </Explainer>
    </Section>
    {footnote}
  </div>
}
