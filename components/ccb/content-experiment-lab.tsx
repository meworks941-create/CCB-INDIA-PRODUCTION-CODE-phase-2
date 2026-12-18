'use client'

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { mediaFormats, formatLabels } from '@/lib/engagement/contracts'
import { dayNumber, isoDay } from '@/lib/growth/contracts'
import { allowedMetrics, assign, dimensions, groups, metrics, postPurposes, postSponsorship, rangeDimension, readExperiments, validateExperiment, variantLabel,
  type Dimension, type Experiment, type Group, type Metric, type Variant } from '@/lib/content-experiments/contracts'
import { evaluate, type Dataset } from '@/lib/content-experiments/analysis'
import { buildSource, experimentSource } from '@/lib/content-experiments/sources'
import { marketExample } from '@/lib/market-finder/example'
import { improvementExample } from '@/lib/improvements/example'
import { verifiedCreatorProfile } from '@/lib/ccb-data'
import type { ProfessionalDemoState } from '@/lib/professional-data'
import { DataSelect, EmptyState, Explainer, Footnote, Metrics, NextStep, Section, kolkataToday, niceDate } from './insight-kit'
import css from './content-experiment-lab.module.css'

const examples = [{ value: 'posts', label: 'Post comparisons' }, { value: 'weeks', label: 'Weekly publishing' },
  { value: 'market', label: 'Market Finder example' }, { value: 'improvement', label: 'Corrective comparison example' }] as const
const number = (value: number) => value.toLocaleString('en-IN', { maximumFractionDigits: 2 })
const dimensionChoices = Object.entries(dimensions) as [Dimension, string][]
const localTime = (minute: number | undefined) => minute === undefined || minute === 1440 ? undefined :
  String(Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0')
const minuteOf = (value: string) => /^\d\d:\d\d$/.test(value) ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3)) : NaN

function ExperimentForm({ account, asOf, original, onSave, onCancel }: {
  account: string; asOf: string; original: Experiment | null; onSave: (experiment: Experiment) => string | null; onCancel: () => void
}) {
  const [dimension, setDimension] = useState<Dimension>(original?.dimension ?? 'format')
  const [metric, setMetric] = useState<Metric>(original?.metric ?? 'views')
  const [error, setError] = useState('')
  const id = useId()
  const first = useRef<HTMLInputElement>(null)
  useEffect(() => { first.current?.focus() }, [])
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const value = (key: string) => String(form.get(key) ?? '').trim()
    const readVariant = (i: number): Variant => {
      if (dimension === 'format') {
        const format = value('format' + i) as Variant['format']
        return { label: format && formatLabels[format] ? formatLabels[format] : '', format }
      }
      if (dimension === 'purpose' || dimension === 'sponsorship')
        return { label: (dimension === 'purpose' ? postPurposes : postSponsorship)[i] }
      const variant = { label: value('label' + i) }
      if (!rangeDimension(dimension)) return variant
      const start = value('lower' + i), end = value('upper' + i)
      return { ...variant, lower: dimension === 'timing' ? minuteOf(start) : start ? Number(start) : NaN,
        upper: dimension === 'timing' ? minuteOf(end) : end ? Number(end) : NaN }
    }
    const now = new Date().toISOString()
    const entry: Experiment = {
      id: original?.id ?? crypto.randomUUID(), account, name: value('name'), hypothesis: value('hypothesis'), dimension, metric,
      start: value('start'), end: value('end'), age: Number(value('age')) as Experiment['age'], scope: value('scope') as Experiment['scope'],
      target: Number(value('target')), variants: [readVariant(0), readVariant(1)], assignments: original?.assignments ?? [],
      status: 'collecting', revision: original?.revision ?? 1, created: original?.created ?? now, updated: now,
    }
    const validation = validateExperiment(entry)
    if (validation) { setError(validation); return }
    if (original && JSON.stringify([entry.dimension, entry.metric, entry.variants, entry.scope, entry.age]) !==
      JSON.stringify([original.dimension, original.metric, original.variants, original.scope, original.age])) {
      entry.revision++
      entry.assignments = []
    }
    setError(onSave(entry) ?? '')
  }
  const defaults = original?.dimension === dimension ? original.variants : undefined
  return <form className={css.form} onSubmit={submit} aria-label={original ? 'Edit experiment' : 'New experiment'}>
    <div className={css.fields}>
      <label className="ix-field"><span>Experiment name</span><input ref={first} className="ix-select" name="name" required maxLength={80} defaultValue={original?.name} /></label>
      <label className="ix-field"><span>Compare</span><select className="ix-select" value={dimension} onChange={event => {
        const selected = event.target.value as Dimension
        setDimension(selected)
        if (!allowedMetrics(selected).includes(metric)) setMetric('views')
      }}>{dimensionChoices.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label className="ix-field"><span>Primary metric</span><select className="ix-select" value={metric} onChange={event => setMetric(event.target.value as Metric)}>
        {allowedMetrics(dimension).map(key => <option key={key} value={key}>{metrics[key].label}{dimension === 'frequency' ? ' per week' : ''}</option>)}
      </select></label>
      <label className="ix-field"><span>Start date</span><input className="ix-select" name="start" type="date" required defaultValue={original?.start ?? isoDay(dayNumber(asOf) - 30)} /></label>
      <label className="ix-field"><span>End date</span><input className="ix-select" name="end" type="date" required defaultValue={original?.end ?? asOf} /></label>
      <label className="ix-field"><span>{dimension === 'frequency' ? 'Planned weeks per variant' : 'Planned posts per variant'}</span>
        <input className="ix-select" name="target" type="number" min="3" max="100" required defaultValue={original?.target ?? (dimension === 'frequency' ? 3 : 5)} /></label>
      {dimension === 'frequency' ? <input type="hidden" name="age" value="168" /> :
        <label className="ix-field"><span>Measure each post after</span><select name="age" className="ix-select" defaultValue={original?.age ?? 168}><option value="24">24 hours</option><option value="168">7 days</option></select></label>}
      <label className="ix-field"><span>Distribution measured</span><select name="scope" className="ix-select" defaultValue={original?.scope ?? 'organic'}>
        <option value="organic">Organic only</option><option value="organic-and-paid">Organic and paid combined</option></select></label>
    </div>
    <div className={css.variants} key={dimension}>{groups.map((group, i) => <fieldset key={group} className={css.variant}>
      <legend>Variant {group}</legend>
      {dimension === 'format' ? <label className="ix-field"><span>Format {group}</span><select className="ix-select" name={'format' + i} defaultValue={defaults?.[i].format ?? (i ? 'carousel' : 'reel')}>
        {mediaFormats.map(format => <option key={format} value={format}>{formatLabels[format]}</option>)}</select></label>
        : dimension === 'sponsorship' || dimension === 'purpose' ? <p>{(dimension === 'sponsorship' ? postSponsorship : postPurposes)[i]}</p>
        : <label className="ix-field"><span>{dimension === 'category' ? 'Category' : dimension === 'series' ? 'Series' : 'Name'} {group}</span>
          <input className="ix-select" name={'label' + i} required maxLength={80} defaultValue={defaults?.[i].label} /></label>}
      {rangeDimension(dimension) && <div className={css.ranges}>
        <label className="ix-field"><span>{dimension === 'duration' ? 'From (seconds)' : dimension === 'frequency' ? 'Fewest posts' : 'From (local time)'}</span>
          <input className="ix-select" name={'lower' + i} required type={dimension === 'timing' ? 'time' : 'number'}
            defaultValue={dimension === 'timing' ? localTime(defaults?.[i].lower) : defaults?.[i].lower} /></label>
        <label className="ix-field"><span>{dimension === 'duration' ? 'Under (seconds)' : dimension === 'frequency' ? 'Most posts' : 'Until (local time)'}</span>
          <input className="ix-select" name={'upper' + i} required type={dimension === 'timing' ? 'time' : 'number'}
            defaultValue={dimension === 'timing' ? localTime(defaults?.[i].upper) : defaults?.[i].upper} /></label>
      </div>}
    </fieldset>)}</div>
    {dimension === 'timing' && <p className="ix-note">A window ending before it starts crosses midnight.</p>}
    {dimension === 'frequency' && <p className="ix-note">Each observation is one complete, non-overlapping seven-day period.</p>}
    {dimension === 'sponsorship' && <p className="ix-note">Declare sponsorship separately from the distribution measured above.</p>}
    <label className="ix-field"><span>What do you expect? (optional)</span><textarea className="form-control" name="hypothesis" maxLength={500} rows={2} defaultValue={original?.hypothesis} /></label>
    {original && <p className="ix-note">Changing the comparison, variants, metric or measurement settings starts a new revision and clears assignments.</p>}
    {error && <p id={id} role="alert">{error}</p>}
    <div className={css.buttons}><Button className={css.primaryButton} type="submit" size="sm">{original ? 'Save changes' : 'Create experiment'}</Button>
      <Button type="button" size="sm" variant="outline" onClick={onCancel}>Cancel</Button></div>
  </form>
}

type Source = ReturnType<typeof experimentSource>
function ExperimentCard({ experiment: e, source, onEdit, onUpdate }: {
  experiment: Experiment; source: Source; onEdit: (button: HTMLButtonElement) => void
  onUpdate: (change: (experiment: Experiment) => Experiment) => void
}) {
  const [selection, setSelection] = useState('')
  const [group, setGroup] = useState<Group>('A')
  const [declare, setDeclare] = useState(false)
  const dataset = source.dataset(e.age, e.scope)
  const result = useMemo(() => evaluate(e, dataset), [e, dataset])
  const isWeek = e.dimension === 'frequency'
  const options = useMemo(() => observationOptions(source, dataset, isWeek), [source, dataset, isWeek])
  const labels = e.variants.map(v => variantLabel(v, e.dimension))
  const assigned = new Set(e.assignments.map(a => a.id))
  const exclusions = new Map(result.excluded.map(item => [item.id, item.reason]))
  const optionNames = new Map(options.map(option => [option.id, option.title]))
  const units = isWeek ? 'weeks' : 'posts'
  const def = metrics[e.metric]
  const unit = def.unit === '%' ? '%' : def.unit === 's' ? ' s' : ''
  const format = (value: number) => number(value) + unit
  const available = result.improvement !== null
  const displayDifference = result.absolute === null ? '' : number(Math.abs(result.absolute)) + (def.unit === '%' ? ' percentage points' : unit)
  const rangeLabel = (variant: Variant) => {
    if (e.dimension === 'timing') return localTime(variant.lower) + '–' + (localTime(variant.upper) ?? '00:00')
    if (e.dimension === 'duration') return 'From ' + variant.lower + ' to under ' + variant.upper + ' seconds'
    return variant.lower + '–' + variant.upper + ' posts per week'
  }
  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!optionNames.has(selection) || assigned.has(selection)) return
    const classification = ['sponsorship', 'purpose', 'series'].includes(e.dimension) || e.dimension === 'category' && declare
      ? e.variants[groups.indexOf(group)].label : undefined
    onUpdate(latest => assign(latest, { id: selection, group, classification }))
    setSelection('')
    setDeclare(false)
  }
  return <article id={'experiment-' + e.id} className={`ix-insight context ${css.card}`}>
    <div className={css.cardHeader}><div><h3>{e.name}</h3><p>{dimensions[e.dimension]} · {def.label}{isWeek ? ' per week' : ''}</p></div>
      <span className="ix-pill">{e.status === 'archived' ? 'Archived' : e.status === 'completed' ? 'Completed' : available ? 'Active' : 'Collecting data'}</span></div>
    <p>{niceDate(e.start)} to {niceDate(e.end)} · {isWeek ? 'Complete weeks' : e.age === 24 ? '24-hour post results' : '7-day post results'} · {e.scope === 'organic' ? 'Organic only' : 'Organic and paid combined'}</p>
    {e.dimension === 'timing' && <p>Posting times use {dataset.zone === 'Asia/Kolkata' ? 'India Standard Time' : 'UTC'}.</p>}
    {e.hypothesis && <p>{e.hypothesis}</p>}
    <div className={css.results}><Metrics label="Variant results" items={[result.first, result.second].map((item, i) => ({
      label: labels[i], value: available && item.value !== null ? format(item.value) : item.n + ' / ' + e.target,
      note: (rangeDimension(e.dimension) ? rangeLabel(e.variants[i]) + ' · ' : '') +
        (available ? item.n + ' eligible ' + units : 'Eligible ' + units),
    }))} /></div>
    {available ? <>
      <p><strong>{result.evidence === 'early' ? 'Early result' : 'Observed comparison'}</strong> · {Math.abs(result.absolute!) < .005
        ? 'The variants had similar observed results.' : `${labels[1]}: ${displayDifference} ${result.absolute! > 0 ? 'higher' : 'lower'} than ${labels[0]}.`}
        {result.relative !== null && Math.abs(result.absolute!) >= .005
          ? ' ' + number(Math.abs(result.relative)) + '% ' + (result.improvement! > 0 ? 'better' : 'worse') + ' on the chosen metric.'
          : result.relative === null && result.first.value === 0 ? ' A relative comparison needs a positive starting value.' : ''}</p>
      {result.evidence === 'descriptive' && <p>Spread of the middle half of results: {format(result.first.iqr!)} and {format(result.second.iqr!)}.</p>}
      <p>Topic, timing and audience differences may affect results.{result.mixedFormats ? ' The groups also contain different formats.' : ''}
        {Math.max(result.first.n, result.second.n) >= 1.5 * Math.min(result.first.n, result.second.n) ? ' The groups have different sample sizes.' : ''}</p>
      <NextStep>{result.evidence === 'early' ? 'Collect more comparable observations before changing your approach.' : 'Repeat the comparison under similar conditions to see if the pattern holds.'}</NextStep>
    </> : <EmptyState compact title="More comparable results needed" body={isWeek
      ? 'Add at least three complete weeks per variant with a matching account outcome.'
      : 'Add at least three eligible posts per variant with results measured at the same post age.'} />}
    {e.status === 'collecting' && <form className={css.assign} onSubmit={add}>
      <label className="ix-field"><span>{isWeek ? 'Select a completed week' : 'Select a post'}</span><select className="ix-select" required value={selection} onChange={event => setSelection(event.target.value)}>
        <option value="">{options.length ? 'Choose an observation' : 'No observations available'}</option>
        {options.filter(option => !assigned.has(option.id)).map(option => <option key={option.id} value={option.id}>{option.title}</option>)}
      </select></label>
      <label className="ix-field"><span>Assign to</span><select className="ix-select" value={group} onChange={event => setGroup(event.target.value as Group)}>
        {groups.map((value, i) => <option key={value} value={value}>{labels[i]}</option>)}</select></label>
      <Button className={css.primaryButton} size="sm" type="submit" disabled={!selection}>Add {isWeek ? 'week' : 'post'}</Button>
      {e.dimension === 'category' && <label className={css.declare}><input type="checkbox" checked={declare} onChange={event => setDeclare(event.target.checked)} /> Declare this category for the selected post</label>}
    </form>}
    {e.assignments.length > 0 && <details className="ix-explainer"><summary>Assigned {units} ({e.assignments.length})</summary>
      <ul className={css.assigned}>{e.assignments.map(a => <li key={a.id}>
        <span><strong>{optionNames.get(a.id) ?? 'Earlier observation'}</strong> · {labels[groups.indexOf(a.group)]}
          <small>{exclusions.get(a.id) ?? 'Eligible'}</small></span>
        {e.status === 'collecting' && <Button size="sm" variant="outline" aria-label={'Remove ' + (optionNames.get(a.id) ?? 'earlier observation')} onClick={() => onUpdate(latest => latest.status === 'collecting' ? { ...latest, assignments: latest.assignments.filter(row => row.id !== a.id) } : latest)}>Remove</Button>}
      </li>)}</ul>
    </details>}
    {e.status !== 'archived' && <div className={css.buttons}>
      {e.status === 'collecting' && <>
        <Button size="sm" variant="outline" onClick={event => onEdit(event.currentTarget)}>Edit experiment</Button>
        <Button size="sm" variant="outline" onClick={() => onUpdate(latest => ({ ...latest, status: 'completed' }))}>Mark complete</Button>
      </>}
      <Button size="sm" variant="outline" onClick={() => onUpdate(latest => ({ ...latest, status: 'archived' }))}>Archive</Button>
    </div>}
  </article>
}

function observationOptions(source: Source, data: Dataset, weeks: boolean) {
  if (weeks) return [...data.periods.values()].map(period => ({ id: period.id, title: niceDate(isoDay(period.start), false) +
    ' to ' + niceDate(isoDay(period.end - 1), false) + ' · ' + period.posts + ' posts' }))
  const observed = [...data.posts.values()].map((post, index) => ({ id: post.id,
    title: (post.title?.replace(/^Demo post/, 'Example post') ?? 'Post ' + (index + 1)) + ' · ' + formatLabels[post.format] }))
  return [...observed, ...source.legacy.filter(post => !data.posts.has(post.id)).map(post => ({ id: post.id, title: post.title + ' · Date unavailable' }))]
}

export function ContentExperimentLab({ professional, onChange, marketView }: {
  professional: ProfessionalDemoState
  onChange: (update: (state: ProfessionalDemoState) => ProfessionalDemoState) => void
  marketView?: string
}) {
  const [example, setExample] = useState<'' | 'posts' | 'weeks' | 'market' | 'improvement'>(marketView?.startsWith('market-example:') ? 'market'
    : marketView?.startsWith('improvement-example:') ? 'improvement' : '')
  const [form, setForm] = useState<Experiment | 'new' | null>(null)
  const [archived, setArchived] = useState(false)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const createButton = useRef<HTMLButtonElement>(null)
  const today = kolkataToday()
  const source = useMemo(() => {
    if (example === 'improvement') return buildSource(improvementExample(verifiedCreatorProfile.id, today, new Date().toISOString()).profile, today, null, null)
    if (example !== 'market') return experimentSource(example, today)
    const fixture = marketExample(verifiedCreatorProfile.id, today, new Date().toISOString())
    return buildSource(fixture.content!.value.profile, today, null, null)
  }, [example, today])
  useEffect(() => {
    if (!marketView) return
    const experiment = document.getElementById('experiment-' + marketView.split(':')[1])
    const target = experiment ?? document.getElementById('content-experiment-lab')
    target?.scrollIntoView({ block: 'start' })
  }, [marketView])
  const all = useMemo(() => readExperiments(professional.experimentLab), [professional.experimentLab])
  const records = all.filter(item => item.account === source.account)
  const close = () => { setForm(null); (trigger.current ?? createButton.current)?.focus() }
  const write = (change: (records: Experiment[]) => Experiment[]) => onChange(previous => {
    const records = readExperiments(previous.experimentLab)
    return { ...previous, experimentLab: { version: 1, records: change(records) } }
  })
  const save = (entry: Experiment) => {
    if (form === 'new' && all.length >= 200) return 'The experiment list is full.'
    write(records => form === 'new' ? records.some(item => item.id === entry.id) || records.length >= 200 ? records : [...records, entry]
      : records.map(item => item.account === entry.account && item.id === entry.id && item.status === 'collecting' ? entry : item))
    close()
    return null
  }
  const render = (item: Experiment) => <ExperimentCard key={item.id + ':' + item.revision} experiment={item} source={source}
    onEdit={button => { trigger.current = button; setForm(item) }}
    onUpdate={update => write(records => records.map(record => item.id === record.id && record.account === source.account
      ? { ...update(record), updated: new Date().toISOString() } : record))} />

  return <div className={`ix-root ${css.root}`}>
    <Section id="content-experiment-lab" title="Content experiments" subtitle="Discover what works for your audience." actions={<>
      <DataSelect id="experiment-data" value={example} onChange={value => { setExample(value); setForm(null); setArchived(false) }} examples={examples} />
      <Button className={css.primaryButton} ref={createButton} size="sm" onClick={event => { trigger.current = event.currentTarget; setForm('new') }}>New experiment</Button>
    </>}>
      {example && <p className={css.example}>Example data · Fictional account</p>}
      {form && <ExperimentForm key={typeof form === 'string' ? form : form.id} account={source.account} asOf={source.asOf}
        original={form === 'new' ? null : form} onSave={save} onCancel={close} />}
      <div className={css.list}>
        {records.filter(item => item.status !== 'archived').map(render)}
        {!records.some(item => item.status !== 'archived') && <EmptyState compact title="Start a content comparison"
          body="Choose one thing to compare, then add posts or complete weeks as results become available." />}
        {records.some(item => item.status === 'archived') && <details className="ix-explainer" onToggle={event => setArchived(event.currentTarget.open)}>
          <summary>Archived experiments</summary>{archived && <div className={css.list}>{records.filter(item => item.status === 'archived').map(render)}</div>}</details>}
      </div>
      <Explainer><p>We compare typical performance using the middle value of eligible observations. The pooled interaction rate uses combined interactions and reach across eligible posts. These comparisons describe what happened and cannot establish what caused a difference.</p></Explainer>
      {!example && <Footnote>The supplied post history has no verified measurement dates or complete weekly coverage. You can plan and track assignments while waiting for comparable results.</Footnote>}
    </Section>
  </div>
}
