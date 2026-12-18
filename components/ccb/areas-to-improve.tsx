'use client'

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { followerDemographics, reachedDemographics, verifiedCreatorProfile } from '@/lib/ccb-data'
import { legacyProfile } from '@/lib/audience/adapters'
import { generateReport, reportCollaborations } from '@/lib/campaign-reporting/report'
import { restoreReports, settingsKey } from '@/lib/campaign-reporting/settings'
import type { ReportSettings } from '@/lib/campaign-reporting/settings'
import { localDateAt, localDateTimeToInstant } from '@/lib/collaborations/scheduling'
import { readExperiments, metrics } from '@/lib/content-experiments/contracts'
import { accountHistory } from '@/lib/growth-forecasting/adapters'
import { readPlanner, weekStart } from '@/lib/growth-planner/planner'
import { plannerCalendar } from '@/lib/growth-planner/constraints'
import { schedulePlan } from '@/lib/growth-planner/schedule'
import { analysisWindows, audienceObservations, cadenceObservations, contentDiagnostics, growthObservations } from '@/lib/improvements/analytics'
import { legacyPublishingProfile } from '@/lib/publishing-intelligence/adapters'
import { analyzePublishing, normalizePreferences, preparePublishing } from '@/lib/publishing-intelligence/engine'
import { families, familyLabels, type Family, type DiagnosticInput } from '@/lib/improvements/contracts'
import { evaluateImprovements, explainFinding, progressFor, type Finding } from '@/lib/improvements/engine'
import { improvementExample } from '@/lib/improvements/example'
import { campaignObservations, collaborationObservations, measured, metric, reportObligations } from '@/lib/improvements/operations'
import { confirmImprovementExperiment, confirmImprovementPlan, experimentDates, proposeImprovementPlan, restoreImprovements,
  readImprovementPreferences, writeImprovement, writeImprovementPreferences, type ImprovementPreferences, type SavedFinding } from '@/lib/improvements/workflow'
import type { ProfessionalDemoState } from '@/lib/professional-data'
import { DataSelect, EmptyState, Explainer, Footnote, Headline, Section, niceDate } from './insight-kit'
import { ownProfile } from './content-intelligence'
import { publishingPreferenceStorageKey } from './publishing-intelligence'
import { schedulingAvailability } from './weekly-plan'
import css from './market-finder.module.css'

const owner = verifiedCreatorProfile.id
const actualIdentity = { ownerId: owner, accountId: owner, mode: 'account' } as const
const actualAudience = legacyProfile({ account: owner, label: 'Your account', provider: 'meta-instagram (local authorized sample)',
  sources: { followers: followerDemographics, reached: reachedDemographics } })
const examples = [{ value: 'example', label: 'Controlled improvement example' },
  { value: 'followup', label: 'Example with a later measurement' }] as const
type Mode = '' | typeof examples[number]['value']
type Review = { id: string; kind: 'plan' | 'experiment' } | null
const durationDefault = { review: 20, followup: 25 }
const dateSpan = (span: { start: string; end: string }) => niceDate(span.start) + ' to before ' + niceDate(span.end)
const percent = (value: number) => value.toLocaleString('en-IN', { maximumFractionDigits: 1 }) + '%'

export function AreasToImprove({ professional, now, onChange, onNavigate, onToast }: {
  professional: ProfessionalDemoState
  now: string
  onChange: (update: (current: ProfessionalDemoState) => ProfessionalDemoState) => void
  onNavigate: (page: string, query?: string) => void
  onToast: (message: string) => void
}) {
  const [mode, setMode] = useState<Mode>('')
  const [filter, setFilter] = useState<Family | 'all'>('all')
  const [savedOnly, setSavedOnly] = useState(false)
  const [saved, setSaved] = useState<Map<string, SavedFinding>>(new Map())
  const [reports, setReports] = useState<ReportSettings[]>([])
  const [cadencePreferences, setCadencePreferences] = useState<ReturnType<typeof normalizePreferences>['prefs'] | null>(null)
  const [preferences, setPreferences] = useState<ImprovementPreferences>({})
  const [review, setReview] = useState<Review>(null)
  const [duration, setDuration] = useState(durationDefault)
  const timezone = mode ? 'Asia/Kolkata' : professional.availability.timezone ?? 'Asia/Kolkata'
  const asOf = localDateAt(now, timezone) ?? now.slice(0, 10)
  const calendar = useMemo(() => {
    const account = mode ? 'improvement-example:' + owner : owner
    const week = weekStart(asOf)
    const start = mode ? Date.parse(localDateTimeToInstant(asOf, '09:00', timezone) ?? '') : Math.ceil(Date.parse(now) / 60000) * 60000
    return week ? plannerCalendar({ account, week, start, availability: mode ? schedulingAvailability : professional.availability,
      collaborations: mode ? [] : professional.deals }) : null
  }, [asOf, mode, now, professional.availability, professional.deals, timezone])
  const data = useMemo(() => {
    if (mode) return improvementExample(owner, asOf, now, mode === 'followup')
    const ctx = { identity: actualIdentity, asOf, now }
    const content = { ownerId: owner, profile: ownProfile, provider: 'Instagram', apiVersion: null, scope: 'organic', age: 168, intent: preferences } as const
    const analytic = contentDiagnostics(ctx, content)
    const history = accountHistory(owner, [], asOf)
    const publishing = cadencePreferences ? preparePublishing(legacyPublishingProfile({
      account: owner, label: 'Your account', content: ownProfile, notes: [],
    }), asOf) : null
    const cadence = publishing && cadencePreferences ? analyzePublishing(publishing, {
      period: 60, basis: 168, objective: 'views', preferences: cadencePreferences,
    }) : null
    const opportunities = new Map(reportCollaborations(professional.deals, owner).map(record => [record.id, record]))
    const kpis = reports.flatMap(settings => {
      const record = opportunities.get(settings.collaborationId)
      if (!record) return []
      const report = generateReport({ settings, record, source: { ownerId: owner, accountId: owner,
        profile: ownProfile, associations: [], receipts: [], provider: 'Instagram', apiVersion: null }, now, timezone })
      return report ? reportObligations(report, actualIdentity) : []
    })
    const intervals = analysisWindows(asOf)
    const weekly = readPlanner(professional.growthPlanner).plans.find(row => row.account === owner && row.week === calendar?.week)
    const planned = calendar && weekly ? schedulePlan(weekly, calendar).plan.actions.filter(a => !a.complete && !a.cancelled) : []
    const blocked = planned.filter(a => a.scheduleReason && ['daily-capacity', 'weekly-capacity', 'locked-conflict'].includes(a.scheduleReason))
    const planning = blocked.length ? [measured(ctx, { family: 'publishing', source: 'C08',
      metric: metric('workload-placement', 'Activities that exceed current planning constraints', 'count', 'lower', 1, 3),
      cohort: 'current-week', label: 'Review activities that need another time', scope: 'verified-c08-current-week',
      unitOfAnalysis: 'commitment', aggregation: 'scalar', persistence: 'inapplicable', action: 'creator',
      target: { kind: 'reference', reference: { direction: 'lower', value: 0 } },
    }, intervals[1], 'authoritative-plan', blocked.length, { known: planned.length, applicable: planned.length })] : []
    const input: DiagnosticInput = { ...ctx, actorId: owner, role: 'creator', connected: true, observations: [
      ...analytic.observations, ...growthObservations(ctx, { ...history, ownerId: owner }),
      ...audienceObservations(ctx, { ...ctx, actorId: owner, role: 'creator', connected: true,
        audience: { ownerId: owner, accountId: owner, value: actualAudience } },
        preferences.country ? [{ dimension: 'country', ...preferences.country }] : []),
      ...intervals.flatMap(window => collaborationObservations(ctx, window, professional.deals, timezone)),
      ...(cadence && cadencePreferences ? cadenceObservations(ctx, { ownerId: owner, accountId: owner,
        analysis: cadence, declaredTarget: cadencePreferences.postsPerWeek }) : []),
      ...campaignObservations(ctx, kpis), ...planning,
    ] }
    return { input, patterns: analytic.patterns }
  }, [asOf, mode, now, professional.deals, professional.growthPlanner, reports, timezone, calendar, cadencePreferences, preferences])
  const { input } = data
  const model = useMemo(() => evaluateImprovements(input), [input])
  const persistedPlan = useMemo(() => readPlanner(professional.growthPlanner), [professional.growthPlanner])
  const experiments = useMemo(() => new Set(readExperiments(professional.experimentLab)
    .filter(row => row.account === input.identity.accountId).map(row => row.id)), [input.identity.accountId, professional.experimentLab])
  useEffect(() => {
    const sync = () => setSaved(restoreImprovements(localStorage, input.identity, owner))
    sync()
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [input.identity.accountId, input.identity.mode])
  useEffect(() => {
    if (mode) return
    const key = settingsKey(owner, owner)
    const cadenceKey = publishingPreferenceStorageKey(owner)
    const sync = () => {
      try {
        setPreferences(readImprovementPreferences(localStorage, actualIdentity, owner))
        setReports(restoreReports(localStorage.getItem(key), owner, owner))
        const preferences = JSON.parse(localStorage.getItem(cadenceKey) ?? 'null')
        const normalized = preferences?.cadenceTargetDeclared === true && Number.isInteger(preferences.postsPerWeek)
          ? normalizePreferences(preferences).prefs : null
        setCadencePreferences(normalized?.postsPerWeek === preferences?.postsPerWeek ? normalized : null)
      } catch { setReports([]); setCadencePreferences(null) }
    }
    const onStorage = (event: StorageEvent) => { if (event.key === key || event.key === cadenceKey || event.key === null) sync() }
    sync()
    window.addEventListener('storage', onStorage)
    window.addEventListener('ccb:campaign-report-settings', sync)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('ccb:campaign-report-settings', sync)
    }
  }, [mode])

  const save = (id: string, keep: boolean, link?: Pick<SavedFinding, 'plan' | 'experiment'>) => {
    try { setSaved(writeImprovement(localStorage, input, id, keep, link)) }
    catch { onToast('The improvement reference could not be saved in this browser.') }
  }
  const preview = useMemo(() => review?.kind === 'plan' && calendar ?
    proposeImprovementPlan(input, review.id, professional.growthPlanner, calendar, duration) : null,
    [calendar, duration, input, professional.growthPlanner, review])
  const confirmPlan = (id: string) => {
    if (!calendar || review?.kind !== 'plan' || review.id !== id) return
    const currentCalendar = mode ? calendar : { ...calendar, start: Math.ceil(Date.now() / 60000) * 60000 }
    const checked = confirmImprovementPlan(input, id, true, professional.growthPlanner, currentCalendar, duration)
    if (!checked.ok) { onToast(checked.reason); return }
    onChange(previous => {
      const confirmed = confirmImprovementPlan(input, id, true, previous.growthPlanner, currentCalendar, duration)
      return confirmed.ok && confirmed.created ? { ...previous, growthPlanner: confirmed.state } : previous
    })
    save(id, true, { plan: { week: currentCalendar.week, ids: checked.ids } })
    setReview(null)
    onToast('Corrective activities linked to your weekly plan.')
  }
  const confirmExperiment = (id: string, event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const dates = { start: String(data.get('start')), end: String(data.get('end')), target: Number(data.get('target')) }
    if (review?.kind !== 'experiment' || review.id !== id) return
    const checked = confirmImprovementExperiment(input, id, true, professional.experimentLab, dates)
    if (!checked.ok) { onToast(checked.reason); return }
    onChange(previous => {
      const confirmed = confirmImprovementExperiment(input, id, true, previous.experimentLab, dates)
      return confirmed.ok && confirmed.created ? { ...previous, experimentLab: confirmed.state } : previous
    })
    save(id, true, { experiment: checked.entry.id })
    setReview(null)
    onToast('Corrective comparison added to Content Experiment Lab.')
  }
  const findingIndex = useMemo(() => new Map(model.all.map(row => [row.id, row])), [model.all])
  const activeGroups = savedOnly ? families.map(family => ({ family, findings: [...saved.keys()].flatMap(id => {
    const row = findingIndex.get(id)
    return row?.definition.family === family ? [row] : []
  }) })).filter(g => g.findings.length) : model.groups
  const groups = activeGroups.filter(g => filter === 'all' || g.family === filter)
  const noEvidence = groups.length === 0
  const rendered = (row: Finding) => {
    const explanation = explainFinding(row)
    const stored = saved.get(row.id)
    const plan = stored?.plan && persistedPlan.plans.find(p => p.account === input.identity.accountId && p.week === stored.plan!.week &&
      stored.plan!.ids.every(id => p.actions.some(a => a.id === id)))
    const experiment = stored?.experiment && experiments.has(stored.experiment) ? stored.experiment : null
    const progress = stored ? progressFor(row, stored.anchor) : null
    const active = row.grade === 'Supported finding' || row.grade === 'Limited evidence'
    const priorityLabel = row.grade === 'Supported finding' && (row.score.priority ?? 0) >= 65 ? 'Review first'
      : active ? 'Worth reviewing' : null
    const proposal = row.definition.experiment
    const show = review?.id === row.id
    return <article key={row.id} className={css.card}>
      <div className={css.cardHead}><h3>{explanation.title}</h3><span className="data-badge">{row.grade}</span></div>
      {priorityLabel && <p><strong>{priorityLabel}</strong></p>}
      <p><strong>{explanation.metric}:</strong> {explanation.current} · {explanation.comparisonNote}: {explanation.reference}</p>
      {explanation.absolute && row.meaningful && <p>Measured gap: {explanation.absolute}{explanation.relative ? ' (' + explanation.relative + ' relative)' : ''}.</p>}
      {progress && <p><strong>{progress.state}</strong>{progress.measurement && ' · Observed change ' +
        (progress.measurement.absolute > 0 ? '+' : '') + progress.measurement.absolute.toFixed(2) +
        (row.definition.metric.unit === '%' ? ' percentage points' : '') +
        (progress.measurement.relative === null ? '' : ' (' + percent(progress.measurement.relative * 100) + ' relative)')}</p>}
      <details className="ix-explainer"><summary>Evidence and next step</summary><div className="ix-explainer-body">
        <p>Observed period: {dateSpan(row.current.window)}. {row.current.n} eligible {row.definition.unitOfAnalysis === 'post' ? 'posts' : 'observations'} supplied this result.</p>
        {row.previous && !row.definition.target && <p>Comparison period: {dateSpan(row.previous.window)} with {row.previous.n} eligible observations.</p>}
        {row.trend?.persistent && <p>{row.trend.deteriorated} of {row.trend.transitions} comparable transitions moved in the adverse direction.</p>}
        <p>{explanation.limitation}</p><p><strong>Next step</strong> {explanation.next}</p>
        <p>Track {explanation.metric.toLowerCase()} again under the same measurement conditions.</p>
      </div></details>
      <div className={css.actions}>
        <button className="small-button" type="button" aria-pressed={!!stored} onClick={() => save(row.id, !stored)}>
          {stored ? 'Remove saved improvement' : 'Save improvement'}</button>
        {!plan && active && row.definition.action !== 'investigate' && <button className="small-button" type="button"
          onClick={() => { setDuration(durationDefault); setReview({ id: row.id, kind: 'plan' }) }}>Review corrective plan</button>}
        {plan && <button className="small-button primary" type="button" onClick={() => onNavigate('Growth & experiments', mode ? 'improvement-plan-example' : 'improvement-plan')}>Open linked weekly plan</button>}
        {!experiment && active && proposal && <button className="small-button" type="button"
          onClick={() => setReview({ id: row.id, kind: 'experiment' })}>Review corrective experiment</button>}
        {experiment && <button className="small-button primary" type="button"
          onClick={() => onNavigate('Growth & experiments', (mode ? 'improvement-example:' : 'improvement-account:') + experiment)}>Open linked experiment</button>}
        {!mode && row.definition.metric.id === 'actionable-overdue' && <button className="small-button" type="button"
          onClick={() => onNavigate('Notifications')}>Open Action Center for due work</button>}
      </div>
      {show && review.kind === 'plan' && <div className={css.review} aria-label="Review corrective plan">
        <h4>Review corrective plan</h4><p>These durations are planning estimates. The follow-up depends on completing the review.</p>
        <div className={css.controls}>
          <label className="ix-field">Review minutes<input type="number" min={5} max={240} className="ix-select" value={duration.review}
            onChange={event => setDuration(d => ({ ...d, review: Number(event.target.value) }))} /></label>
          <label className="ix-field">Follow-up minutes<input type="number" min={5} max={240} className="ix-select" value={duration.followup}
            onChange={event => setDuration(d => ({ ...d, followup: Number(event.target.value) }))} /></label>
        </div>
        {preview?.proposed.map(a => <p key={a.id}>{a.title} · {a.minutes} min · {a.placement && !a.scheduleReason
          ? new Date(a.placement.start).toLocaleString('en-IN', { timeZone: timezone, dateStyle: 'medium', timeStyle: 'short' })
          : a.scheduleReason === 'weekly-capacity' || a.scheduleReason === 'daily-capacity' ? 'Workload limit reached'
            : a.scheduleReason === 'calendar-unverified' ? 'Working hours or limits need confirmation'
              : a.scheduleReason === 'prerequisite-not-scheduled' ? 'Review needs a placement first' : 'No verified placement'}</p>)}
        {!preview?.feasible && <p>Review your working times and limits or adjust the estimates to find a feasible plan.</p>}
        <div className={css.actions}><button className="small-button primary" disabled={!preview?.feasible} type="button" onClick={() => confirmPlan(row.id)}>Confirm and add to weekly plan</button>
          <button className="small-button" type="button" onClick={() => setReview(null)}>Cancel review</button></div>
      </div>}
      {show && review.kind === 'experiment' && proposal && <form className={css.review} aria-label="Review corrective experiment" onSubmit={event => confirmExperiment(row.id, event)}>
        <h4>Review corrective experiment</h4><p>{proposal.control} and {proposal.candidate}. Compare {metrics[proposal.metric].label.toLowerCase()} at {proposal.age} hours. Keep the {proposal.dimension === 'format' ? 'topic' : 'format'} and paid scope consistent.</p>
        <div className={css.controls}><label className="ix-field">Start<input className="ix-select" name="start" type="date" defaultValue={asOf} min={asOf} required /></label>
          <label className="ix-field">End<input className="ix-select" name="end" type="date" defaultValue={experimentDates(asOf).end} min={asOf} required /></label>
          <label className="ix-field">Posts per variation<input className="ix-select" name="target" type="number" min={3} max={100} defaultValue={3} required /></label>
        </div>
        <div className={css.actions}><button className="small-button primary" type="submit">Confirm and create comparison</button><button className="small-button" type="button" onClick={() => setReview(null)}>Cancel review</button></div>
      </form>}
    </article>
  }
  return <div className={'ix-root ' + css.root}>
    <div className="page-title-row"><div><div className="breadcrumb">Creator workspace / Analytics</div><h1 className="page-title">Areas to Improve</h1>
      <p className="page-subtitle">Review the evidence and choose a practical next step.</p></div></div>
    <Headline tone={mode ? 'neutral' : 'empty'} label="Private creator insights" title={mode ? 'Explore a controlled example' : 'Review what your current evidence supports'}
      why={mode ? 'The measurements and workflows here use a fictional account.' : 'Comparable observations help distinguish a meaningful change from an isolated result.'}
      controls={<DataSelect id="improvements-data" value={mode} onChange={value => { setMode(value); setReview(null); setFilter('all') }} examples={examples} />} example={!!mode} />
    <div className={css.controls}>
      {model.groups.length > 0 && <label className="ix-field">Improvement area<select className="ix-select" value={filter} onChange={event => setFilter(event.target.value as typeof filter)}>
        <option value="all">All areas</option>{families.filter(f => activeGroups.some(g => g.family === f)).map(f => <option key={f} value={f}>{familyLabels[f]}</option>)}
      </select></label>}
      <label className={css.checkbox}><input type="checkbox" checked={savedOnly} onChange={event => setSavedOnly(event.target.checked)} /> Saved improvements</label>
    </div>
    {!mode && <Explainer title="Optional improvement targets">
      <form key={JSON.stringify(preferences)} onSubmit={event => {
        event.preventDefault()
        const fields = new FormData(event.currentTarget)
        const share = (name: string) => fields.get(name) ? Number(fields.get(name)) / 100 : undefined
        const country = String(fields.get('country') ?? '').trim()
        const countryShare = share('countryShare')
        if (Boolean(country) !== (countryShare !== undefined)) { onToast('Enter a country and its target share together.'); return }
        try {
          setPreferences(writeImprovementPreferences(localStorage, actualIdentity, owner, {
            maxTopicShare: share('topic'), maxFormatShare: share('format'),
            ...(country && countryShare !== undefined ? { country: { label: country, share: countryShare } } : {}),
          }))
          onToast('Improvement targets saved.')
        } catch { onToast('Check the country and percentages. Targets could not be saved.') }
      }}>
        <p>Leave a field blank if it does not reflect your goals. Targets require comparable evidence before they can be assessed.</p>
        <div className={css.controls}>
          <label className="ix-field">Maximum share for one topic (%)<input name="topic" type="number" min="1" max="100" className="ix-select"
            defaultValue={preferences.maxTopicShare === undefined ? '' : Math.round(preferences.maxTopicShare * 100)} /></label>
          <label className="ix-field">Maximum share for one format (%)<input name="format" type="number" min="1" max="100" className="ix-select"
            defaultValue={preferences.maxFormatShare === undefined ? '' : Math.round(preferences.maxFormatShare * 100)} /></label>
          <label className="ix-field">Target country<input name="country" maxLength={80} className="ix-select" defaultValue={preferences.country?.label} /></label>
          <label className="ix-field">Follower audience target (%)<input name="countryShare" type="number" min="1" max="100" className="ix-select"
            defaultValue={preferences.country ? Math.round(preferences.country.share * 100) : ''} /></label>
        </div>
        <div className={css.actions}><button className="small-button" type="submit">Save improvement targets</button></div>
      </form>
    </Explainer>}
    {groups.map(g => <Section key={g.family} id={'improvements-' + g.family} title={familyLabels[g.family]}>
      <div className={css.cards}>{g.findings.map(rendered)}</div>
      {g.family === 'engagement' && data.patterns.length > 0 && <Explainer title="Observed contributing patterns">
        {data.patterns.map(pattern => <p key={pattern}>{pattern}</p>)}<p>These comparisons describe the observed mix and do not establish a cause.</p>
      </Explainer>}
    </Section>)}
    {savedOnly && [...saved.values()].filter(row => !findingIndex.has(row.id)).map((row, i) => (
      <Section key={row.id} id={'expired-improvement-' + i} title="No longer supported" subtitle="The evidence for this saved reference is no longer available.">
        <div className={css.actions}>
          {row.experiment && experiments.has(row.experiment) && <button type="button" className="small-button"
            onClick={() => onNavigate('Growth & experiments', (mode ? 'improvement-example:' : 'improvement-account:') + row.experiment)}>Open linked experiment</button>}
          {row.plan && row.plan.week === calendar?.week && persistedPlan.plans.some(p => p.account === input.identity.accountId &&
            p.week === row.plan!.week && row.plan!.ids.every(id => p.actions.some(a => a.id === id))) &&
            <button type="button" className="small-button" onClick={() => onNavigate('Growth & experiments', mode ? 'improvement-plan-example' : 'improvement-plan')}>Open linked weekly plan</button>}
          <button className="small-button" type="button" onClick={() => save(row.id, false)}>Remove saved reference</button>
        </div>
      </Section>
    ))}
    {noEvidence && <Section id="improvements-empty" title={savedOnly ? 'Saved improvements' : 'Current evidence'}>
      <EmptyState title={savedOnly ? 'No current saved findings' : model.all.length ? 'No supported shortfall in this view' : 'No eligible dated diagnostic evidence'}
        body={savedOnly ? 'Save a finding to track it here.' : model.all.length ? 'Results need a compatible comparison and meaningful measured gap.' :
          'The account sample lacks the dated, comparable analytics needed to identify a performance gap.'} />
    </Section>}
    {!savedOnly && model.unavailable.length > 0 && <Explainer title="Areas that need more evidence">
      <p>{model.unavailable.map(family => familyLabels[family]).join(', ')}.</p>
    </Explainer>}
    {!savedOnly && filter === 'all' && !groups.some(g => g.family === 'engagement') && data.patterns.length > 0 &&
      <Explainer title="Observed engagement patterns">
        {data.patterns.map(pattern => <p key={pattern}>{pattern}</p>)}
        <p>These comparisons describe the observed mix and do not establish a cause.</p>
      </Explainer>}
    <Footnote>These findings and follow-ups stay in the creator workspace. Completing a task does not establish a measured improvement.</Footnote>
  </div>
}
