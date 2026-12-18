'use client'

import { useMemo, useState } from 'react'
import { localDateTimeToInstant } from '@/lib/collaborations/scheduling'
import { eligiblePlannerContent, plannerCalendar, selectPlannerContent, type PlannerContent } from '@/lib/growth-planner/constraints'
import { schedulePlan, type ScheduleReason } from '@/lib/growth-planner/schedule'
import { weeklyCompletion, type Action, type Plan, type PlannerState } from '@/lib/growth-planner/planner'
import type { ProfessionalDemoState } from '@/lib/professional-data'
import { EmptyState, Section, niceDate } from './insight-kit'
import styles from './growth-planner.module.css'

export const schedulingAccount = 'planner-controlled-example'
const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const
export const schedulingAvailability = { timezone: 'Asia/Kolkata', availableDays: weekdays, maxDailyWorkMinutes: 120, maxWeeklyWorkMinutes: 240,
  weeklyIntervals: Object.fromEntries(weekdays.map(day => [day, [{ start: '09:00', end: '15:00' }]])) }
const controlledContent: PlannerContent[] = [
  { id: 'example:reel', ownerId: schedulingAccount, title: 'Planning example reel', format: 'Reel', eligible: true },
  { id: 'example:carousel', ownerId: schedulingAccount, title: 'Planning example carousel', format: 'Carousel', eligible: true },
  { id: 'example:draft', ownerId: schedulingAccount, title: 'Unpublished example draft', format: 'Reel', eligible: false },
]
const reasons: Record<ScheduleReason, string> = {
  'invalid-activity': 'This activity has invalid dates, duration or ownership.',
  'invalid-dependency': 'Review the prerequisite list for repeated or self references.',
  'missing-prerequisite': 'A prerequisite is missing, unavailable or cancelled.',
  'prerequisite-not-scheduled': 'A prerequisite needs a valid placement first.',
  'dependency-cycle': 'A dependency cycle blocks this activity or one of its prerequisites.',
  'calendar-unverified': 'Working times or workload limits are incomplete. Review Availability and capacity.',
  'daily-capacity': 'This activity exceeds the remaining daily workload limit.',
  'weekly-capacity': 'This activity exceeds the remaining weekly workload limit.',
  'no-placement': 'No available interval fits this activity in the current plan. Review its duration, prerequisites or working intervals.',
  'locked-conflict': 'The locked time conflicts with current constraints. Review or unlock it before rescheduling.',
}

export function WeeklyPlan({ account, today, week, example, stored, professional, content, generate, update, onNavigate }: {
  account: string
  today: string
  week: string
  example: boolean
  stored: Plan | undefined
  professional: ProfessionalDemoState
  content: readonly PlannerContent[]
  generate: (state: PlannerState) => Plan | null
  update: (change: (state: PlannerState) => PlannerState) => void
  onNavigate: (page: string) => void
}) {
  const [picker, setPicker] = useState<string | null>(null)
  const [format, setFormat] = useState('')
  const [query, setQuery] = useState('')
  const controlled = account === schedulingAccount || account.startsWith('improvement-example:')
  const timezone = example ? 'Asia/Kolkata' : professional.availability.timezone ?? 'Asia/Kolkata'
  const calendar = useMemo(() => plannerCalendar({ account, week,
    start: controlled ? Date.parse(localDateTimeToInstant(today, '09:00', timezone) ?? '') : Date.now(),
    availability: controlled ? schedulingAvailability : example ? { timezone } : professional.availability,
    collaborations: example ? [] : professional.deals,
  }), [account, controlled, example, professional.availability, professional.deals, timezone, today, week])
  const reassessed = useMemo(() => stored ? schedulePlan(stored, calendar) : null, [stored, calendar])
  const plan = reassessed?.plan
  const completion = plan ? weeklyCompletion(plan.actions) : null
  const contentIndex = useMemo(() => eligiblePlannerContent(controlled ? controlledContent : content, account), [account, content, controlled])
  const place = (candidate: Plan) => schedulePlan(candidate, { ...calendar, start: controlled ? calendar.start : Date.now() }).plan
  const editPlan = (change: (item: Plan, previous: PlannerState) => Plan) => update(previous => ({
    ...previous, plans: previous.plans.map(item => item.account === account && item.week === week
      ? place(change(item, previous)) : item),
  }))
  const create = () => update(previous => {
    if (previous.plans.some(item => item.account === account && item.week === week)) return previous
    const next = generate(previous)
    return next ? { ...previous, plans: [...previous.plans, place(next)] } : previous
  })
  const refresh = () => editPlan((item, previous) => {
    const known = new Set(item.actions.map(a => a.id))
    const fresh = generate(previous)?.actions ?? []
    return { ...item, actions: [...item.actions, ...fresh.filter(a => !known.has(a.id)).slice(0, Math.max(0, 5 - item.actions.length))] }
  })
  const editAction = (id: string, change: (action: Action, all: readonly Action[]) => Action) => editPlan(item =>
    ({ ...item, actions: item.actions.map(action => action.id === id ? change(action, item.actions) : action) }))
  const toggle = (id: string, complete: boolean) => {
    const performedAt = controlled ? calendar.start : Date.now()
    editAction(id, (action, all) => {
      if (complete && (action.dependencies ?? []).some(parent => !all.some(p => p.id === parent && p.complete && Number.isFinite(p.completedAt)))) return action
      if (!complete && all.some(p => p.complete && p.dependencies?.includes(id))) return action
      return { ...action, complete, completedAt: complete ? performedAt : undefined }
    })
  }
  const changeReference = (activityId: string, id: string | null) => {
    const selected = selectPlannerContent(contentIndex, account, id)
    if (selected.ok) editAction(activityId, action => ({ ...action, contentId: selected.id }))
  }
  const filtered = [...contentIndex.values()].filter(row => (!format || row.format === format) && row.title.toLowerCase().includes(query.trim().toLowerCase()))
  const time = (epoch: number) => new Intl.DateTimeFormat('en-IN', { timeZone: timezone, hour: '2-digit', minute: '2-digit' }).format(epoch)
  return <Section id="planner-week" title="Your weekly plan" subtitle={'Week of ' + niceDate(week)}
    actions={!plan ? <button className="small-button primary" onClick={create}>Create weekly plan</button> : <button className="small-button" onClick={refresh}>Update plan</button>}>
    {!plan || !completion ? <EmptyState compact title="Your week is ready to plan" body="Create a plan with a few manageable next steps." /> : <>
      <p>{completion.completed} of {completion.total} actions completed</p>
      <div className="toolkit-progress-track" role="progressbar" aria-label="Weekly completion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(completion.percent)}><span style={{ width: completion.percent + '%' }} /></div>
      {reassessed.state === 'unverified' && <p>Set working times and workload limits to verify placements. {!example &&
        <button type="button" className="small-button" onClick={() => onNavigate('Collaborations')}>Open collaboration settings</button>}</p>}
      <div className={styles.actions}>{plan.actions.map(action => {
        const selected = action.contentId ? contentIndex.get(action.contentId) : undefined
        const pending = !action.complete && (action.dependencies ?? []).some(id => !plan.actions.some(p => p.id === id && p.complete && Number.isFinite(p.completedAt)))
        const dependentDone = action.complete && plan.actions.some(p => p.complete && p.dependencies?.includes(action.id))
        const placement = action.placement
        return <article key={action.id} className={styles.scheduleCard}>
          <label className={'toolkit-action-row' + (action.complete ? ' done' : '')}>
            <input type="checkbox" checked={action.complete} disabled={pending || dependentDone || action.cancelled} onChange={event => toggle(action.id, event.target.checked)} />
            <span><strong>{action.title}</strong><small>{action.description} · About {action.minutes} min</small></span>
          </label>
          {placement && <p>{action.locked ? 'Locked · ' : ''}{niceDate(placement.date, false)} · {time(placement.start)}–{time(placement.end)} ({timezone})</p>}
          {action.scheduleReason && !action.complete && <p>{placement ? 'Review placement. ' : 'Unscheduled. '}{reasons[action.scheduleReason] ?? 'Review the current planning constraints.'}</p>}
          {pending && <p>Complete the prerequisite before marking this activity done.</p>}
          {selected?.eligible && <p>Selected content: {selected.title}</p>}
          {action.contentId && !selected?.eligible && <p>The selected content is no longer available to this plan.</p>}
          <div className={styles.scheduleButtons}>
            <button type="button" className="small-button" aria-expanded={picker === action.id} onClick={() => { setPicker(picker === action.id ? null : action.id); setQuery(''); setFormat('') }}>Choose content</button>
            {action.contentId && <button type="button" className="small-button" onClick={() => changeReference(action.id, null)}>Remove content reference</button>}
            {!action.complete && (action.locked || placement && !action.scheduleReason) &&
              <button type="button" className="small-button" onClick={() => editAction(action.id, a => ({
                ...a, locked: !a.locked, placement: a.locked ? undefined : placement,
              }))}>{action.locked ? 'Unlock time' : 'Lock time'}</button>}
          </div>
          {!action.complete && plan.actions.length > 1 && <details className="ix-explainer"><summary>Prerequisites</summary>
            <div className={styles.pickerList}>{plan.actions.filter(p => p.id !== action.id && !p.cancelled).map(p => (
              <label key={p.id}><input type="checkbox" checked={action.dependencies?.includes(p.id) ?? false} onChange={event => {
                const checked = event.target.checked
                editAction(action.id, a => ({ ...a, dependencies: checked ? [...new Set([...(a.dependencies ?? []), p.id])] : (a.dependencies ?? []).filter(id => id !== p.id) }))
              }} /> {p.title}</label>))}</div>
          </details>}
          {picker === action.id && <section className={styles.contentPicker} aria-label="Eligible content browser">
            <div className={styles.scheduleButtons}>
              <label className="ix-field">Search content<input className="ix-select" value={query} onChange={event => setQuery(event.target.value)} /></label>
              <label className="ix-field">Format<select className="ix-select" value={format} onChange={event => setFormat(event.target.value)}>
                <option value="">All formats</option>{[...new Set([...contentIndex.values()].map(row => row.format))].sort().map(value => <option key={value}>{value}</option>)}
              </select></label>
            </div>
            {filtered.length ? <div className={styles.pickerList}>{filtered.map(row =>
              <button key={row.id} type="button" className="small-button" disabled={!row.eligible || action.contentId === row.id}
                onClick={() => { changeReference(action.id, row.id); setPicker(null) }}>
                {row.title} · {row.format}{row.eligible ? action.contentId === row.id ? ' · Selected' : '' : ' · Unavailable'}
              </button>)}</div> : <EmptyState compact title="No matching content" body="Change the search or select another format." />}
          </section>}
        </article>
      })}</div>
    </>}
  </Section>
}
