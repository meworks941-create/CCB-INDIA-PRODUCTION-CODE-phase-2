'use client'

import { FeatureSection, usePlan } from './subscription'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Area, AreaChart, CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { verifiedCreatorProfile } from '@/lib/ccb-data'
import { dayNumber, isoDay } from '@/lib/growth/contracts'
import { accountHistory, exampleHistory, forecastExamples, type ForecastExample } from '@/lib/growth-forecasting/adapters'
import { prepareForecast } from '@/lib/growth-forecasting/engine'
import { assessPace, followerPace, goalProgress, paceProjection } from '@/lib/growth-planner/calculations'
import { generatePlan, goalStatus, readPlanner, weekStart, type Goal, type PlannerState } from '@/lib/growth-planner/planner'
import { localDateAt } from '@/lib/collaborations/scheduling'
import type { PlannerContent } from '@/lib/growth-planner/constraints'
import { improvementExampleAccount } from '@/lib/improvements/workflow'
import { exampleEvidence, measuredEvidence, type EvidenceExample } from '@/lib/growth-planner/evidence'
import type { ProfessionalDemoState } from '@/lib/professional-data'
import { DEMO_STORAGE_KEY } from '@/lib/portfolio-data'
import { DataSelect, EmptyState, Explainer, Footnote, Headline, Metrics, Section, compact, kolkataToday, niceDate, signedNum } from './insight-kit'
import { schedulingAccount, WeeklyPlan } from './weekly-plan'

export function GrowthPlanner({ professional, onChange, content, onNavigate, privatePlanView }: {
  professional: ProfessionalDemoState
  onChange: (update: (current: ProfessionalDemoState) => ProfessionalDemoState) => void
  content: readonly PlannerContent[]
  onNavigate: (page: string) => void
  privatePlanView?: string
}) {
  const access=usePlan()
  const [example, setExample] = useState<ForecastExample | EvidenceExample | 'schedule-example' | 'improvement-plan-example' | ''>(privatePlanView === 'improvement-plan-example' ? privatePlanView : '')
  const [editing, setEditing] = useState<string | null>(null)
  const [target, setTarget] = useState('')
  const [deadline, setDeadline] = useState('')
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const today = localDateAt(new Date().toISOString(), example ? 'Asia/Kolkata' : professional.availability.timezone ?? 'Asia/Kolkata') ?? kolkataToday()
  const controlledAccount = example === 'schedule-example' ? schedulingAccount : example === 'improvement-plan-example' ? improvementExampleAccount(verifiedCreatorProfile.id) : null
  const evidence = useMemo(() => !controlledAccount && example.endsWith('-example') ? exampleEvidence(example as EvidenceExample) : null, [example, controlledAccount])
  const ownEvidence = useMemo(() => example === '' ? measuredEvidence(today) : [], [example, today])
  const dataset = useMemo(() => controlledAccount ? accountHistory(controlledAccount, [], today) : evidence ? { context: { account: evidence.account, source: 'example', zone: 'Asia/Kolkata' as const, provenance: 'simulated' as const }, records: [], asOf: evidence.asOf }
    : example ? exampleHistory(example as ForecastExample) : accountHistory(verifiedCreatorProfile.id, [], today), [example, today, evidence, controlledAccount])
  const forecast = useMemo(() => prepareForecast(dataset.records, dataset.context, dataset.asOf), [dataset])
  const pace = useMemo(() => followerPace(forecast.points, dataset.asOf), [forecast, dataset.asOf])
  const account = dataset.context.account
  const asOf = example ? dataset.asOf : today
  const observedDate = forecast.latest ? isoDay(forecast.latest.day) : null
  const current = forecast.latest?.followers ?? (example ? null : verifiedCreatorProfile.followers)
  const state = useMemo(() => readPlanner(professional.growthPlanner), [professional.growthPlanner])
  const goals = state.goals.filter(goal => goal.account === account)
  const week = weekStart(today)
  const plan = state.plans.find(item => item.account === account && item.week === week)
  useEffect(() => {
    if (privatePlanView) document.getElementById('planner-week')?.scrollIntoView({ block: 'start' })
  }, [privatePlanView])
  const hasNewCompletion = current !== null && !!observedDate && goals.some(goal =>
    !goal.completedAt && goalStatus(goal, current, observedDate, asOf) === 'completed')
  useEffect(() => {
    if (!access.fresh('FUN-006').allowed || !hasNewCompletion || current === null || !observedDate) return
    onChange(previous => {
      const data = readPlanner(previous.growthPlanner)
      const matches = data.goals.some(goal => goal.account === account && !goal.completedAt &&
        goalStatus(goal, current, observedDate, asOf) === 'completed')
      if (!matches) return previous
      return { ...previous, growthPlanner: { ...data, goals: data.goals.map(goal =>
        goal.account === account && !goal.completedAt && goalStatus(goal, current, observedDate, asOf) === 'completed'
          ? { ...goal, completedAt: observedDate } : goal) } }
    })
  }, [account, asOf, current, observedDate, onChange, hasNewCompletion])
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== DEMO_STORAGE_KEY || !event.newValue) return
      try {
        const saved = JSON.parse(event.newValue) as { professional?: { growthPlanner?: unknown } }
        const incoming = readPlanner(saved.professional?.growthPlanner)
        onChange(previous => JSON.stringify(readPlanner(previous.growthPlanner)) === JSON.stringify(incoming)
          ? previous : { ...previous, growthPlanner: incoming })
      } catch {
        // Ignore invalid external writes; the active workspace remains usable.
      }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [onChange])
  const update = (fn: (state: PlannerState) => PlannerState) =>
    onChange(previous => {
      let latest = readPlanner(previous.growthPlanner)
      try {
        const saved = localStorage.getItem(DEMO_STORAGE_KEY)
        if (saved) {
          const parsed = JSON.parse(saved) as { professional?: { growthPlanner?: unknown } }
          if (parsed.professional?.growthPlanner) latest = readPlanner(parsed.professional.growthPlanner)
        }
      } catch {
        // Keep the valid in-memory state if storage cannot be read.
      }
      return { ...previous, growthPlanner: fn(latest) }
    })
  const startForm = (goal?: Goal) => {
    setEditing(goal?.id ?? null); setTarget(goal ? String(goal.target) : '')
    setDeadline(goal?.deadline ?? ''); setError(''); setShowForm(true)
  }
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const value = Number(target)
    const goal = goals.find(item => item.id === editing)
    const baseline = goal?.baseline ?? current
    if (baseline === null) { setError('A follower count is needed before setting a goal.'); return }
    if (!Number.isSafeInteger(value) || value <= baseline) { setError('Enter a whole number above the starting follower count.'); return }
    if (!Number.isFinite(dayNumber(deadline)) || deadline <= asOf || (goal && deadline <= goal.start)) {
      setError('Choose a valid future target date.'); return
    }
    const entry: Goal = goal ? { ...goal, target: value, deadline } : {
      id: crypto.randomUUID(), account, baseline, target: value, start: asOf, deadline,
      createdAt: new Date().toISOString(), completedAt: null,
    }
    update(previous => ({ ...previous, goals: goal ? previous.goals.map(item => item.id === goal.id ? entry : item) : [...previous.goals, entry] }))
    setShowForm(false); setError('')
  }
  const generate = (previous: PlannerState) => {
    const momentum = forecast.momentum
    const growth = forecast.age !== null && forecast.age <= 2 && momentum.recent !== null && momentum.previous !== null ? { median: momentum.recent, previous: momentum.previous } : null
    return generatePlan(account, today, previous.goals, observedDate ? current : null, observedDate, growth, evidence?.actions ?? ownEvidence, { includeUnplaced: true })
  }
  const controls = <DataSelect id="planner-data" value={example} onChange={value => { setExample(value); setShowForm(false); setError('') }} examples={[...forecastExamples,
    { value: 'schedule-example' as const, label: 'Constrained scheduling example' },
    { value: 'improvement-plan-example' as const, label: 'Corrective plan example' },
    { value: 'content-example' as const, label: 'Content performance' }, { value: 'engagement-example' as const, label: 'Engagement performance' },
    { value: 'posting-example' as const, label: 'Posting activity' }]} />
  const n = (value: number) => compact(value, 1)

  return <div className="ix-root">
    <Headline tone="neutral" label="Growth planner" title="Set your next milestone and grow with purpose."
      controls={controls} example={!!example} />
    <FeatureSection id="FUN-006">{()=><Section id="planner-goals" title="Your growth goals" subtitle="Track a follower milestone from your starting count."
      actions={<button className="small-button primary" type="button" onClick={() => startForm()}>New goal</button>}>
      {showForm && <form className="toolkit-inline-form goal-form" onSubmit={save}>
        <label>Goal type<select value="Followers" disabled><option>Followers</option></select></label>
        <label>Starting followers<input value={goals.find(g => g.id === editing)?.baseline ?? current ?? ''} disabled /></label>
        <label>Target followers<input aria-label="Target followers" type="number" min="1" step="1" required value={target} onChange={event => setTarget(event.target.value)} /></label>
        <label>Target date<input aria-label="Target date" type="date" min={isoDay(dayNumber(asOf) + 1)} required value={deadline} onChange={event => setDeadline(event.target.value)} /></label>
        <button className="small-button primary" type="submit">{editing ? 'Save goal' : 'Create goal'}</button>
        <button className="small-button" type="button" onClick={() => setShowForm(false)}>Cancel</button>
        {error && <p role="alert">{error}</p>}
      </form>}
      {!goals.length ? <EmptyState compact title="Set your first growth goal" body="Choose a follower target and a date to begin tracking your progress." /> :
        <div className="ix-insights">{goals.map(goal => {
          const status = goalStatus(goal, current, observedDate, asOf)
          const progress = current === null || !observedDate ? null : goalProgress(goal, current, asOf)
          if (!progress || progress.state !== 'available') return <article className="ix-insight context" key={goal.id}>
            <h3>Reach {n(goal.target)} followers</h3>
            <p>{status === 'completed' ? 'Completed' : status === 'expired' ? 'Target date passed' : 'Due ' + niceDate(goal.deadline)}</p>
            <Metrics label="Goal summary" items={[{ label: 'Follower snapshot', value: current === null ? 'Unavailable' : n(current), note: 'Snapshot date unavailable' }, { label: 'Target', value: n(goal.target) }]} />
            <p>Progress and the required pace need a dated follower count.</p>
            {status === 'active' && <button type="button" className="small-button" onClick={() => startForm(goal)}>Edit goal</button>}
          </article>
          const feasibility = pace.state === 'available' && progress.daily !== null ? assessPace(progress.daily, pace.median) : null
          const labels = { comfortable: 'Comfortable pace', comparable: 'Achievable at current pace', challenging: 'Challenging', 'very ambitious': 'Very ambitious', 'needs improvement': 'Growth needs to improve', achieved: 'Goal reached', unavailable: 'More data needed' }
          const projection = pace.state === 'available' && status === 'active'
            ? paceProjection(current!, Math.min(30, progress.days), pace) : null
          const chart = projection?.state === 'available' ? [
            ...forecast.points.slice(-29).map(point => ({ date: isoDay(point.day), actual: point.followers, estimate: point.day === forecast.latest?.day ? point.followers : null })),
            { date: isoDay(forecast.latest!.day + Math.min(30, progress.days)), actual: null, estimate: projection.central },
          ] : []
          return <article className="ix-insight context" key={goal.id}>
            <h3>Reach {n(goal.target)} followers</h3>
            <p>{status === 'completed' ? 'Completed' : status === 'expired' ? 'Target date passed' : 'Due ' + niceDate(goal.deadline)}</p>
            <Metrics label="Goal progress" items={[{ label: 'Current followers', value: n(current!), note: observedDate ? 'Recorded ' + niceDate(observedDate) : 'Snapshot date unavailable' }, { label: 'Target', value: n(goal.target) }]} />
            <div className="toolkit-progress-track" role="progressbar" aria-label="Goal progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.displayed)}>
              <span style={{ width: progress.displayed + '%' }} /></div>
            <p>{progress.raw < 0 ? 'Your count is below the starting point.' : Math.round(progress.raw) + '% of planned growth completed.'}</p>
            {status === 'active' && <p>Needed weekly: {progress.weekly === null ? 'Unavailable' : Math.ceil(progress.weekly).toLocaleString('en-IN')} · Recent weekly pace: {pace.state === 'available' ? signedNum(7 * pace.median, 1) : 'More history needed'}</p>}
            {status === 'active' && <p>{feasibility ? labels[feasibility] : pace.state === 'stale' ? 'Refresh your follower history to compare your pace.' : 'More daily history is needed to compare your pace.'}</p>}
            {chart.length > 1 && <div className="ix-chart small" role="group" aria-label="Recorded followers and estimated growth">
              <ResponsiveContainer width="100%" height="100%"><AreaChart data={chart}><CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="date" tickFormatter={date => niceDate(date, false)} minTickGap={36} tick={{ fontSize: 12 }} />
                <YAxis domain={['auto','auto']} width={48} tick={{ fontSize: 12 }} />
                <Tooltip labelFormatter={date => niceDate(String(date))} />
                <Area dataKey="actual" name="Recorded" stroke="#438BEE" fill="none" dot={false} />
                <Line dataKey="estimate" name="Estimated" stroke="#6945ED" strokeDasharray="5 4" dot={false} connectNulls />
              </AreaChart></ResponsiveContainer></div>}
            {status === 'active' && <button type="button" className="small-button" onClick={() => startForm(goal)}>Edit goal</button>}
          </article>
        })}</div>}
      <Explainer><p>Progress compares your current followers with the count when you set the goal. Growth estimates use recent recorded daily changes when enough history is available.</p></Explainer>
    </Section>}</FeatureSection>
    {week && <FeatureSection id="C08-CR09-CR10">{()=><WeeklyPlan key={account} account={account} today={today} week={week} example={!!example} stored={plan}
      professional={professional} content={content} generate={generate} update={update} onNavigate={onNavigate} />}</FeatureSection>}
    <Footnote>{example ? 'Example data for a fictional account. Goals and plans are saved in this browser.' : 'Goals and plans are saved in this browser.'}</Footnote>
  </div>
}
