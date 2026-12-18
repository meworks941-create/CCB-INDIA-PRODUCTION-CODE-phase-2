'use client'

import { FeatureSection, usePlan } from './subscription'
import { useMemo, useState, type FormEvent } from 'react'
import { ArrowRight, CalendarClock, CheckCircle2, Clock3, ExternalLink, Plus, ShieldCheck } from 'lucide-react'
import type { Application, ApplicationStatus } from '@/lib/ccb-data'
import type { CollaborationRecord, ProfessionalDemoState } from '@/lib/professional-data'
import { addDateDays, assessCapacity, availabilityReasonLabel, detectSchedulingConflicts, localDateTimeToInstant, localDateAt, resolveAvailability, weekdayForDate, updateAvailabilitySettings } from '@/lib/collaborations/scheduling'
import { calculateProgress, addDeliverable, amendCancelledScope, completeDeliverable, confirmCollaborationScope, prioritizeDeadlines, recordExternalFeedback, recordPublication, scheduleCommitment, submitDeliverable, transitionCollaboration, validateDependencies } from '@/lib/collaborations/workflow'
import type { C13Actor, CollaborationDeliverable, DeliverableType, DependencyRequirement } from '@/lib/collaborations/contracts'
import { allowedApplicationTransitions } from '@/lib/opportunity-applications'
import { EmptyState } from './insight-kit'
import styles from './collaboration-workspace.module.css'

type Props = {
  professional: ProfessionalDemoState
  applications: Application[]
  ownerCreatorId: string
  onChange: (update: (current: ProfessionalDemoState) => ProfessionalDemoState) => void
  onApplicationStatus: (id: string, status: ApplicationStatus) => void
  onToast: (message: string) => void
}

const typeLabels: Record<DeliverableType, string> = { reel: 'Instagram Reel', 'feed-post': 'Instagram feed post', story: 'Instagram Story', carousel: 'Carousel', custom: 'Custom deliverable' }
const lifeLabels: Record<string, string> = { 'awaiting-agreement': 'Scope to confirm', confirmed: 'Confirmed', 'in-progress': 'In progress', completed: 'Completed', cancelled: 'Cancelled' }
const stateLabels: Record<string, string> = { pending: 'Not started', 'in-progress': 'In progress', submitted: 'Awaiting review', resubmitted: 'Resubmitted', 'changes-requested': 'Changes requested', approved: 'Approved', completed: 'Completed', published: 'Published', cancelled: 'Cancelled' }
const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const

function operationId(prefix: string) {
  return `${prefix}-${typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`}`
}

function formatMinutes(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return 'Unavailable'
  const minutes = Math.round(value)
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`
}

function displayDate(value: string | undefined) {
  if (!value) return 'Not set'
  const [year, month, day] = value.split('-').map(Number)
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(year, month - 1, day, 12))
}

function toastForFailure(onToast: Props['onToast'], reason: string) {
  const copy: Record<string, string> = {
    'application-agreement-not-confirmed': 'Confirm the agreement in the application workspace before confirming collaboration scope.',
    'agreed-scope-required': 'Add at least one agreed deliverable and enter the confirmed scope.',
    'review-already-pending': 'The existing brand review must finish before another internal deliverable is submitted.',
    'invalid-content-url': 'Enter a valid HTTP or HTTPS link. CCB does not fetch or verify the page.',
    'required-deliverables-unresolved': 'Complete all required deliverables before closing this collaboration.',
    'prerequisite-unresolved': 'Complete the listed prerequisite before submitting this deliverable.',
    'duplicate-submission': 'This same reference and note were already submitted.',
    'owner-mismatch': 'This action is only available to the owning creator.',
    'scope-locked': 'The agreed scope is locked. Changes need a supported scope amendment.',
    'invalid-transition': 'That collaboration stage change is not allowed.',
    'terminal-collaboration': 'Completed and cancelled collaborations cannot accept more work.',
    'invalid-timezone': 'Enter a supported IANA timezone such as Asia/Kolkata.',
    'duplicate-or-invalid-date-exception': 'Each availability date can have only one valid exception.',
  }
  onToast(copy[reason] ?? `This change could not be saved (${reason}).`)
}

export function CollaborationWorkspace({ professional, applications, ownerCreatorId, onChange, onApplicationStatus, onToast }: Props) {
  const [selectedId, setSelectedId] = useState('')
  const [query, setQuery] = useState('')
  const [lifecycleFilter, setLifecycleFilter] = useState('All stages')
  const [sourceFilter, setSourceFilter] = useState('All sources')
  const [timeFilter, setTimeFilter] = useState('All dates')
  const records = useMemo(() => professional.deals.filter((deal) => deal.workflow?.ownerCreatorId === ownerCreatorId), [ownerCreatorId, professional.deals])
  const availability = professional.availability
  const timezone = availability.timezone ?? 'Asia/Kolkata'
  const now = new Date().toISOString()
  const today = localDateAt(now, timezone) ?? localDateAt(now, 'Asia/Kolkata') ?? '1970-01-01'
  const monthEnd = addDateDays(today, 30) ?? today
  const filteredRecords = useMemo(() => records.filter((record) => {
    const workflow = record.workflow!
    if (workflow.negotiation?.agreement) return false
    if (query && !`${record.title} ${record.brand} ${record.notes}`.toLowerCase().includes(query.toLowerCase())) return false
    if (lifecycleFilter !== 'All stages' && workflow.lifecycle !== lifecycleFilter) return false
    if (sourceFilter === 'CCB applications' && workflow.sourceKind !== 'internal') return false
    if (sourceFilter === 'External' && workflow.sourceKind !== 'external') return false
    if (timeFilter === 'Upcoming 30 days' && !workflow.deliverables.some((item) => item.dueDate && item.dueDate >= today && item.dueDate <= monthEnd)) return false
    if (timeFilter === 'Past due' && !workflow.deliverables.some((item) => item.dueDate && item.dueDate < today && !['completed', 'published', 'cancelled'].includes(item.state))) return false
    return true
  }), [lifecycleFilter, monthEnd, query, records, sourceFilter, timeFilter, today])
  const selected = filteredRecords.find((record) => record.id === selectedId) ?? filteredRecords[0]
  const weekDay = weekdayForDate(today)
  const dayIndex = weekDay ? weekdays.indexOf(weekDay) : 0
  const weekStart = addDateDays(today, -dayIndex) ?? today
  const weekEnd = addDateDays(weekStart, 6) ?? weekStart
  const commitments = useMemo(() => records.flatMap((record) => record.workflow?.commitments ?? []), [records])
  const deliverables = useMemo(() => records.flatMap((record) => record.workflow?.deliverables ?? []), [records])
  const availabilityByCreator = useMemo(() => ({ [ownerCreatorId]: availability }), [availability, ownerCreatorId])
  const availabilityResult = useMemo(() => resolveAvailability(availability, today, addDateDays(today, 6) ?? today, commitments, ownerCreatorId), [availability, commitments, ownerCreatorId, today])
  const conflicts = useMemo(() => detectSchedulingConflicts({ commitments, availabilityByCreator, deliverables }), [availabilityByCreator, commitments, deliverables])
  const capacity = useMemo(() => assessCapacity({ collaborations: records, ownerCreatorId, availability, startDate: weekStart, endDateInclusive: weekEnd, timezone }), [availability, ownerCreatorId, records, timezone, weekEnd, weekStart])
  const priority = useMemo(() => prioritizeDeadlines(records, today, timezone, ownerCreatorId).slice(0, 5), [ownerCreatorId, records, today, timezone])
  const progress = selected ? calculateProgress(selected, today) : null
  const dependencyState = selected?.workflow ? validateDependencies(selected.workflow.deliverables) : null
  const selectedApplication = selected?.applicationId ? applications.find((application) => application.id === selected.applicationId) : undefined
  const actor: C13Actor = { role: 'creator', id: ownerCreatorId }

  const replaceRecord = (updated: CollaborationRecord) => onChange((current) => ({ ...current, deals: current.deals.map((deal) => deal.id === updated.id ? updated : deal) }))
  const patchAvailability = (next: ProfessionalDemoState['availability']) => {
    const result = updateAvailabilitySettings({ current: availability, next, actor, ownerCreatorId })
    if (!result.ok) { toastForFailure(onToast, result.reason); return false }
    onChange((current) => ({ ...current, availability: result.value }))
    return true
  }

  const onAddDeliverable = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selected) return
    const form = new FormData(event.currentTarget)
    const id = operationId('deliverable')
    const dependencies = form.getAll('dependencies').filter((value): value is string => typeof value === 'string' && !!value).map((deliverableId) => ({ deliverableId, requires: String(form.get('dependencyRequirement') || 'completed') as DependencyRequirement }))
    const effortText = String(form.get('effort') || '')
    const result = addDeliverable(selected, actor, {
      id,
      type: String(form.get('type')) as DeliverableType,
      title: String(form.get('title') || '').trim(),
      description: String(form.get('description') || '').trim(),
      requirements: String(form.get('requirements') || '').trim(),
      dueDate: String(form.get('dueDate') || '') || undefined,
      mandatory: form.get('mandatory') === 'on',
      dependencies,
      requiresApproval: form.get('requiresApproval') === 'on',
      requiresPublication: form.get('requiresPublication') === 'on',
      estimatedEffortMinutes: effortText ? Number(effortText) : undefined,
    }, operationId('add-deliverable'), new Date().toISOString())
    if (!result.ok) { toastForFailure(onToast, result.reason); return }
    replaceRecord(result.value)
    event.currentTarget.reset()
    onToast('Deliverable added to the unconfirmed scope. Confirm the full scope before scheduling work.')
  }

  const onConfirmScope = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selected?.workflow) return
    const form = new FormData(event.currentTarget)
    const result = confirmCollaborationScope(selected, actor, String(form.get('scope') || ''), operationId('confirm-scope'), new Date().toISOString(), selectedApplication?.status, { startDate: String(form.get('startDate') || '') || undefined, endDate: String(form.get('endDate') || '') || undefined })
    if (!result.ok) { toastForFailure(onToast, result.reason); return }
    replaceRecord(result.value)
    onToast('The collaboration scope is confirmed. Dates and working intervals remain separate scheduling choices.')
  }

  const onSchedule = (event: FormEvent<HTMLFormElement>, deliverable: CollaborationDeliverable) => {
    event.preventDefault()
    if (!selected?.workflow) return
    const form = new FormData(event.currentTarget)
    const localDate = String(form.get('date') || '')
    const endDate = String(form.get('endDate') || localDate)
    const startAt = localDateTimeToInstant(localDate, String(form.get('startTime') || ''), timezone)
    const endAt = localDateTimeToInstant(endDate, String(form.get('endTime') || ''), timezone)
    if (!startAt || !endAt) { onToast('Choose valid local dates and times for your timezone.'); return }
    const allocation = String(form.get('effort') || '')
    const commitment = { id: operationId('commitment'), collaborationId: selected.id, deliverableId: deliverable.id, ownerCreatorId, startAt, endAt, certainty: String(form.get('certainty')) as 'confirmed' | 'tentative', state: 'scheduled' as const, allocatedMinutes: allocation ? Number(allocation) : undefined, deadlineDate: deliverable.dueDate }
    const proposedConflicts = detectSchedulingConflicts({ commitments, availabilityByCreator, proposedCommitment: commitment, deliverables })
    const result = scheduleCommitment(selected, actor, commitment, operationId('schedule-work'), new Date().toISOString())
    if (!result.ok) { toastForFailure(onToast, result.reason); return }
    replaceRecord(result.value)
    event.currentTarget.reset()
    onToast(proposedConflicts.length ? `Work interval saved with a conflict to review: ${proposedConflicts[0].explanation}` : 'Work interval added. CCB has not changed any other commitments.')
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>, deliverable: CollaborationDeliverable) => {
    event.preventDefault()
    if (!selected || !selected.workflow) return
    const allowedAppStages = selectedApplication ? allowedApplicationTransitions('creator', selectedApplication.status) : []
    if (selected.workflow.sourceKind === 'internal' && (!selectedApplication || !allowedAppStages.includes('Submitted'))) {
      onToast('The shared application must be in an agreed, creator-submittable stage before this deliverable can be submitted.')
      return
    }
    const form = new FormData(event.currentTarget)
    const result = submitDeliverable(selected, actor, { deliverableId: deliverable.id, url: String(form.get('url') || ''), notes: String(form.get('notes') || ''), operationId: operationId('submit'), at: new Date().toISOString() })
    if (!result.ok) { toastForFailure(onToast, result.reason); return }
    replaceRecord(result.value)
    if (selected.workflow.sourceKind === 'internal' && selectedApplication) onApplicationStatus(selectedApplication.id, 'Submitted')
    event.currentTarget.reset()
    onToast('Submission reference saved. CCB has not fetched or verified the link.')
  }

  const onLifecycle = (next: 'in-progress' | 'cancelled' | 'completed') => {
    if (!selected) return
    const result = transitionCollaboration(selected, actor, next, operationId(`collaboration-${next}`), new Date().toISOString(), selectedApplication?.status)
    if (!result.ok) { toastForFailure(onToast, result.reason); return }
    replaceRecord(result.value)
    onToast(next === 'completed' ? 'Collaboration marked complete after required work was resolved.' : next === 'cancelled' ? 'Collaboration cancelled. Existing history remains available.' : 'Collaboration work started.')
  }

  const onExternalReview = (event: FormEvent<HTMLFormElement>, deliverable: CollaborationDeliverable) => {
    event.preventDefault()
    if (!selected) return
    const form = new FormData(event.currentTarget)
    const result = recordExternalFeedback(selected, actor, deliverable.id, String(form.get('decision')) as 'changes-requested' | 'approved', String(form.get('note') || ''), operationId('external-feedback'), new Date().toISOString())
    if (!result.ok) { toastForFailure(onToast, result.reason); return }
    replaceRecord(result.value)
    event.currentTarget.reset()
    onToast('Feedback recorded by you as creator-reported; CCB did not verify the brand response.')
  }

  const onPublication = (event: FormEvent<HTMLFormElement>, deliverable: CollaborationDeliverable) => {
    event.preventDefault()
    if (!selected) return
    const form = new FormData(event.currentTarget)
    const result = recordPublication(selected, actor, deliverable.id, String(form.get('url') || ''), operationId('publication'), new Date().toISOString())
    if (!result.ok) { toastForFailure(onToast, result.reason); return }
    replaceRecord(result.value)
    onToast('Publication reference recorded. CCB has not verified the post or publishing account.')
  }

  return <section className={styles.workspace} aria-label="Collaboration management and availability">
    <div className={styles.heading}><div><span className="breadcrumb">Creator workspace / Collaborations</span><h2>Collaborations and availability</h2><p>Keep agreed work, review steps and scheduling together. Application acceptance alone does not confirm a scope or schedule.</p></div><span className="data-badge">Private creator workspace</span></div>

    <div className={styles.summaryGrid}>
      <article className={styles.summary}><span>Managed collaborations</span><strong>{records.length}</strong><small>Accepted CCB applications and manually recorded external work</small></article>
      <article className={styles.summary}><span>Creator actions</span><strong>{priority.filter((item) => item.actionable).length}</strong><small>Prioritized by confirmed deadlines and prerequisite status</small></article>
      <article className={styles.summary}><span>Awaiting review</span><strong>{records.reduce((sum, item) => sum + (item.workflow?.deliverables.filter((deliverable) => deliverable.state === 'submitted' || deliverable.state === 'resubmitted').length ?? 0), 0)}</strong><small>Review waits are not counted as creator failures</small></article>
      <article className={styles.summary}><span>Scheduling conflicts</span><strong>{conflicts.length}</strong><small>Shown for review; commitments are never moved automatically</small></article>
    </div>

    {records.length ? <div className={styles.detailGrid}>
      <section className="panel">
        <div className="panel-head"><div><h3 className="panel-title">Your collaborations</h3><p className="panel-description">Scope and lifecycle are tracked separately from the older business pipeline.</p></div><span className="result-count">{records.length} records</span></div>
        <div className={styles.filters}><label>Search<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Brand or collaboration" /></label><label>Stage<select value={lifecycleFilter} onChange={(event) => setLifecycleFilter(event.target.value)}>{['All stages', 'awaiting-agreement', 'confirmed', 'in-progress', 'completed', 'cancelled'].map((status) => <option key={status} value={status}>{status === 'All stages' ? status : lifeLabels[status]}</option>)}</select></label><label>Source<select value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)}><option>All sources</option><option>CCB applications</option><option>External</option></select></label><label>Dates<select value={timeFilter} onChange={(event) => setTimeFilter(event.target.value)}><option>All dates</option><option>Upcoming 30 days</option><option>Past due</option></select></label></div>
        <div className={styles.recordList}>
          {filteredRecords.map((record) => {
            const itemProgress = calculateProgress(record, today)
            const workflow = record.workflow!
            return <button type="button" key={record.id} className={`${styles.record} ${selected?.id === record.id ? styles.selected : ''}`} onClick={() => setSelectedId(record.id)} aria-pressed={selected?.id === record.id}>
              <span className={styles.recordTop}><strong>{record.title}</strong><span className={styles.status}>{lifeLabels[workflow.lifecycle]}</span></span>
              <span>{record.brand} · {workflow.sourceKind === 'external' ? 'Manually managed · creator-reported' : 'CCB application'}</span>
              <span className={styles.recordBottom}>{itemProgress.assessable ? `${itemProgress.requiredCompleted}/${itemProgress.requiredTotal} required complete` : 'Scope not assessable'}<span>{record.workflow?.deliverables.some((item) => item.dueDate) ? 'Deadlines set' : 'No deliverable deadlines'}</span></span>
            </button>
          })}
          {!filteredRecords.length && <EmptyState compact title="No matching collaborations" body="Adjust your search, stage, source or date filter." />}
        </div>
      </section>

      {selected && selected.workflow ? <section className={`panel ${styles.selectedPanel}`}>
        <div className="panel-head"><div><span className="toolkit-eyebrow">{selected.workflow.sourceKind === 'external' ? 'Creator-reported external collaboration' : 'CCB application'}{selected.workflow.brandId ? ` · ${selected.workflow.brandId}` : ''}</span><h3 className="panel-title">{selected.title}</h3><p className="panel-description">{selected.brand} · {lifeLabels[selected.workflow.lifecycle]} · {selected.workflow.sourceKind === 'external' ? 'Private to your creator workspace' : `Application ${selected.applicationId}`}</p></div><span className="status-pill">{selected.workflow.scopeConfirmed ? 'Scope confirmed' : 'Scope to confirm'}</span></div>
        {selected.description && <p className={styles.description}>{selected.description}</p>}
        <div className={styles.factRow}><span>{selected.workflow.scopeConfirmed ? 'Start' : 'Proposed start'} <strong>{displayDate(selected.startDate)}</strong></span><span>{selected.workflow.scopeConfirmed ? 'End' : 'Proposed end'} <strong>{displayDate(selected.endDate)}</strong></span><span>Review <strong>{selected.workflow.deliverables.some((item) => item.state === 'submitted' || item.state === 'resubmitted') ? 'Awaiting an outcome' : 'No pending review'}</strong></span></div>
        {selected.workflow.scopeConfirmed && <p className={styles.scopeSummary}><strong>Agreed scope</strong>{selected.deliverables}</p>}
        <div className={styles.progressBlock}><div><strong>Required work</strong><span>{progress?.assessable ? `${progress.requiredCompleted} of ${progress.requiredTotal} complete · ${Math.round(progress.progressPercent ?? 0)}%` : 'Not assessable until required scope is defined'}</span></div>{progress?.assessable && <div className={styles.progressTrack} role="progressbar" aria-valuenow={progress.progressPercent ?? 0} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${progress.progressPercent}%` }} /></div>}{progress?.reason && <small>{progress.reason}</small>}</div>
        {selected.notes && <p className={styles.privateNote}><ShieldCheck size={14} /> Private creator notes: {selected.notes}</p>}
        {selected.workflow.deliverables.length ? <div className={styles.deliverableList}>
          {selected.workflow.deliverables.map((deliverable) => <article key={deliverable.id} className={styles.deliverable}>
            <div className={styles.deliverableHead}><div><span className="toolkit-eyebrow">{typeLabels[deliverable.type]} · {deliverable.mandatory ? 'Required' : 'Optional'}</span><h4>{deliverable.title}</h4></div><span className={styles.status}>{stateLabels[deliverable.state]}</span></div>
            {deliverable.description && <p>{deliverable.description}</p>}<p>{deliverable.requirements}</p>
            <div className={styles.deliverableMeta}><span>Due {displayDate(deliverable.dueDate)}</span><span>{deliverable.requiresApproval ? 'Review required' : 'No review required'}</span><span>{deliverable.requiresPublication ? 'Publication required' : 'Publication not required'}</span>{deliverable.estimatedEffortMinutes !== undefined && <span>Estimate {formatMinutes(deliverable.estimatedEffortMinutes)}</span>}</div>
            {deliverable.dependencies.length > 0 && <p className={styles.dependencyNote}>Prerequisites: {deliverable.dependencies.map((item) => selected.workflow!.deliverables.find((candidate) => candidate.id === item.deliverableId)?.title ?? 'Missing item').join(', ')}{dependencyState?.errors.some((error) => error.deliverableId === deliverable.id && error.code === 'unresolved-prerequisite') ? ' · Waiting for prerequisite completion' : ''}</p>}
            {deliverable.submissionHistory.length > 0 && <details className={styles.history}><summary>Submission and review history ({deliverable.submissionHistory.length})</summary><ol>{deliverable.submissionHistory.map((submission) => <li key={submission.id}><span><strong>Version {submission.version} · {submission.state}</strong><small>{submission.source === 'manual-external-review' ? 'Creator-recorded external feedback' : submission.source === 'brand-review' ? 'Existing CCB brand review' : submission.source === 'manual-publication' ? 'Creator-recorded publication' : 'Creator submission'}</small>{submission.reviewerNote && <small>{submission.reviewerNote}</small>}</span><time dateTime={submission.submittedAt}>{new Date(submission.submittedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</time><a href={submission.url} target="_blank" rel="noreferrer" aria-label={`Open submitted reference for ${deliverable.title}`}><ExternalLink size={13} /> Open link</a></li>)}</ol></details>}
            {selected.workflow!.lifecycle === 'in-progress' && ['pending', 'in-progress', 'changes-requested'].includes(deliverable.state) && <form className={styles.submitForm} onSubmit={(event) => onSubmit(event, deliverable)}><label>Content reference URL<input name="url" type="url" required placeholder="https://…" /></label><label>Notes<input name="notes" placeholder="Optional context for the reviewer" /></label><button className="small-button primary" type="submit">{deliverable.state === 'changes-requested' ? 'Resubmit for review' : 'Submit for review'}</button></form>}
            {selected.workflow?.lifecycle === 'in-progress' && (deliverable.state === 'pending' || deliverable.state === 'in-progress') && !deliverable.requiresApproval && !deliverable.requiresPublication && <button className="small-button" type="button" onClick={() => { const result = completeDeliverable(selected, actor, deliverable.id, operationId('complete-deliverable'), new Date().toISOString()); if (result.ok) { replaceRecord(result.value); onToast(selected.workflow?.sourceKind === 'external' ? 'Completion recorded by you as creator-reported.' : 'Deliverable marked complete.') } else toastForFailure(onToast, result.reason) }}><CheckCircle2 size={13} /> Mark complete</button>}
            {selected.workflow!.sourceKind === 'external' && (deliverable.state === 'submitted' || deliverable.state === 'resubmitted') && <form className={styles.submitForm} onSubmit={(event) => onExternalReview(event, deliverable)}><label>Record feedback manually<select name="decision"><option value="changes-requested">Changes requested</option><option value="approved">Approved</option></select></label><label>Feedback note<input name="note" placeholder="Optional private note" /></label><button className="small-button" type="submit">Save creator-reported feedback</button></form>}
            {deliverable.requiresPublication && (deliverable.state === 'approved' || (!deliverable.requiresApproval && deliverable.state === 'in-progress')) && <form className={styles.submitForm} onSubmit={(event) => onPublication(event, deliverable)}><label>Published post URL<input name="url" type="url" required placeholder="https://…" /></label><button className="small-button primary" type="submit">Record publication</button><small className="field-hint">The link is recorded by you; CCB does not verify the post.</small></form>}
            {selected.workflow!.lifecycle === 'in-progress' && <details className={styles.schedule}>
              <summary><CalendarClock size={14} /> Plan work interval</summary>
              <form className={styles.submitForm} onSubmit={(event) => onSchedule(event, deliverable)}><label>Start date<input name="date" type="date" required /></label><label>Start time<input name="startTime" type="time" required /></label><label>End date<input name="endDate" type="date" required /></label><label>End time<input name="endTime" type="time" required /></label><label>Commitment<select name="certainty"><option value="confirmed">Confirmed</option><option value="tentative">Tentative</option></select></label><label>Effort in minutes (optional)<input name="effort" type="number" min="0" /></label><button className="small-button" type="submit">Add scheduled work</button></form>
              {selected.workflow!.commitments.filter((item) => item.deliverableId === deliverable.id).map((commitment) => <small key={commitment.id}>{commitment.certainty} · {new Date(commitment.startAt).toLocaleString('en-IN')}–{new Date(commitment.endAt).toLocaleString('en-IN')} · {commitment.state}</small>)}
            </details>}
            {deliverable.scopeRemoval && deliverable.state !== 'cancelled' && <p className={styles.dependencyNote}>Scope removal is awaiting the other party’s confirmation.</p>}
            {selected.workflow!.sourceKind === 'external' && deliverable.mandatory && !['completed', 'published', 'cancelled'].includes(deliverable.state) && <button className="small-button" type="button" onClick={() => { const result = amendCancelledScope(selected, actor, deliverable.id, operationId('external-scope-removal'), new Date().toISOString()); if (result.ok) { replaceRecord(result.value); onToast('External deliverable removed from your manually agreed scope.') } else toastForFailure(onToast, result.reason) }}>Remove from my external scope</button>}
          </article>)}
        </div> : <EmptyState compact title="No agreed deliverables yet" body="Add structured deliverables from the confirmed agreement before tracking progress or deadlines." />}

        {selected.workflow.lifecycle === 'awaiting-agreement' && <div className={styles.scopeTools}>
          <details open={selected.workflow.deliverables.length === 0}>
            <summary><Plus size={14} /> Define agreed deliverables</summary>
            <form className={styles.submitForm} onSubmit={onAddDeliverable}>
              <label>Content type<select name="type">{Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <label>Title<input name="title" required maxLength={120} /></label>
              <label>Description<input name="description" maxLength={300} /></label>
              <label>Requirements<textarea name="requirements" required maxLength={1000} placeholder="What was explicitly agreed?" /></label>
              <label>Deadline<input name="dueDate" type="date" /></label>
              <label>Effort estimate in minutes (optional)<input name="effort" type="number" min="0" /></label>
              {selected.workflow.deliverables.length > 0 && <label>Prerequisites<select name="dependencies" multiple size={Math.min(4, selected.workflow.deliverables.length)}>{selected.workflow.deliverables.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>}
              {selected.workflow.deliverables.length > 0 && <label>Prerequisite completion requires<select name="dependencyRequirement"><option value="completed">Completion</option><option value="approved">Approval</option><option value="published">Publication</option></select></label>}
              <label className={styles.checkbox}><input name="mandatory" type="checkbox" defaultChecked /> Required deliverable</label>
              <label className={styles.checkbox}><input name="requiresApproval" type="checkbox" defaultChecked /> Brand review required</label>
              <label className={styles.checkbox}><input name="requiresPublication" type="checkbox" /> Publication required</label>
              <button className="small-button primary" type="submit">Add deliverable</button>
            </form>
          </details>
          {!!selected.workflow.deliverables.length && <form className={styles.confirmForm} onSubmit={onConfirmScope}><label>Agreed scope summary<textarea name="scope" required maxLength={2000} defaultValue={selected.deliverables} placeholder="Describe the terms you and the brand agreed." /></label><div className={styles.submitForm}><label>Agreed collaboration start<input name="startDate" type="date" defaultValue={selected.startDate} /></label><label>Agreed collaboration end<input name="endDate" type="date" defaultValue={selected.endDate} /></label></div><button type="submit" className="small-button primary">Confirm scope and dates</button><small>{selected.workflow.sourceKind === 'internal' ? 'Available after the shared application shows agreement confirmed. Work intervals and individual deadlines are scheduled separately.' : 'This is your private record of terms you manually agreed. No external review or confirmation is verified.'}</small></form>}
        </div>}
        {selected.workflow.lifecycle === 'confirmed' && <div className={styles.actionBar}><span>Scope is confirmed. Planned work intervals are optional and do not imply all-day bookings.</span><button className="small-button primary" type="button" onClick={() => onLifecycle('in-progress')}>Start collaboration <ArrowRight size={13} /></button></div>}
        {selected.workflow.lifecycle === 'in-progress' && <div className={styles.actionBar}><span>Deadlines are markers; only scheduled work intervals block time.</span>{progress?.assessable && progress.progressPercent === 100 && <button className="small-button primary" type="button" onClick={() => onLifecycle('completed')}>Complete collaboration</button>}<button className="small-button" type="button" onClick={() => onLifecycle('cancelled')}>Cancel collaboration</button></div>}
      </section> : <section className="panel"><EmptyState compact title="No selected collaboration" body="Adjust the filters to see another collaboration." /></section>}
    </div> : <EmptyState title="No collaborations in progress yet" body="Accepted CCB applications appear here with scope awaiting confirmation. External collaborations can be recorded in the existing private deal form below." />}

    <div className={styles.insightGrid}>
      <section className="panel"><div className="panel-head"><div><h3 className="panel-title">Coming up</h3><p className="panel-description">Deadlines are prioritized in your timezone.</p></div></div>{priority.length ? <ol className={styles.priorityList}>{priority.map((item) => <li key={`${item.collaborationId}-${item.deliverableId}`}><span><strong>{item.title}</strong><small>{item.brand} · {displayDate(item.deadline)} · {item.urgency.replaceAll('-', ' ')}</small></span>{item.urgency === 'awaiting-review' ? <span>With reviewer</span> : item.urgency === 'blocked' ? <span>Prerequisite pending</span> : item.actionable ? <span>Your next step</span> : <span>Not actionable</span>}</li>)}</ol> : <EmptyState compact title="No deliverable deadlines" body="Due dates appear when they are part of an agreed scope." />}</section>
    <FeatureSection id="FUN-050">{()=><>
      <section className="panel"><div className="panel-head"><div><h3 className="panel-title">Availability and workload</h3><p className="panel-description">Availability for {displayDate(today)} to {displayDate(addDateDays(today, 6) ?? today)} · {timezone}</p></div></div>
        <div className={styles.availabilityState}><strong>{availabilityResult.state.replaceAll('-', ' ')}</strong><span>{availabilityResult.knownAvailableMinutes === null ? 'Exact working minutes not configured' : `${formatMinutes(availabilityResult.knownAvailableMinutes)} known available`}</span></div>
        {availabilityResult.reasonCodes.length > 0 && <p className={styles.limitation}>{availabilityReasonLabel(availabilityResult.reasonCodes[0])}{availabilityResult.reasonCodes.length > 1 ? ` ${availabilityResult.reasonCodes.length - 1} additional availability note${availabilityResult.reasonCodes.length === 2 ? '' : 's'} apply.` : ''}</p>}
        {availabilityResult.limitations.map((item) => <p key={item} className={styles.limitation}>{item}</p>)}
        <div className={styles.capacityLine}><span>This week’s scheduled work</span><strong>{formatMinutes(capacity.weekly?.knownWorkMinutes ?? 0)}{capacity.weekly?.capacityMinutes !== null && capacity.weekly?.capacityMinutes !== undefined ? ` / ${formatMinutes(capacity.weekly.capacityMinutes)}` : ' · capacity not set'}</strong></div>
        {capacity.weekly && <small>{formatMinutes(capacity.weekly.confirmedWorkMinutes)} confirmed · {formatMinutes(capacity.weekly.tentativeWorkMinutes)} tentative · {capacity.weekly.state.replaceAll('-', ' ')}{capacity.weekly.remainingMinutes !== null ? ` · ${formatMinutes(capacity.weekly.remainingMinutes)} remaining` : ''}{capacity.weekly.overloadMinutes ? ` · ${formatMinutes(capacity.weekly.overloadMinutes)} over limit` : ''}</small>}
        {capacity.daily && <div className={styles.capacityLine}><span>Peak daily scheduled work</span><strong>{formatMinutes(capacity.daily.knownWorkMinutes)}{capacity.daily.capacityMinutes !== null ? ` / ${formatMinutes(capacity.daily.capacityMinutes)}` : ' · daily capacity not set'}</strong></div>}
        <div className={styles.capacityLine}><span>Active collaborations</span><strong>{capacity.activeCollaborations.count}{capacity.activeCollaborations.limit !== null ? ` / ${capacity.activeCollaborations.limit}` : ' · limit not set'}{capacity.activeCollaborations.excess ? ` · ${capacity.activeCollaborations.excess} over limit` : ''}</strong></div>
        {capacity.weekly?.unscheduledEstimateMinutes ? <p className={styles.limitation}>{formatMinutes(capacity.weekly.unscheduledEstimateMinutes)} of estimated work is not assigned to a date and is excluded from booked minutes.</p> : null}
        {capacity.weekly?.unknownEffortCount ? <p className={styles.limitation}>{capacity.weekly.unknownEffortCount} work item{capacity.weekly.unknownEffortCount === 1 ? '' : 's'} need an effort estimate or a schedule before workload can be fully assessed.</p> : null}
      </section>
    </>}</FeatureSection>
    </div>
    <AvailabilitySettingsForm availability={availability} onSave={patchAvailability} onToast={onToast} />
    {conflicts.length > 0 && <section className={`panel ${styles.conflicts}`}><div className="panel-head"><div><h3 className="panel-title">Scheduling conflicts to review</h3><p className="panel-description">No records were rescheduled or cancelled automatically.</p></div></div><ul>{conflicts.slice(0, 8).map((item) => <li key={item.id}><strong>{item.severity === 'blocking' ? 'Conflict' : 'Potential conflict'}</strong><span>{item.explanation}</span><small>{item.commitmentIds.join(' · ')}</small></li>)}</ul></section>}
    <p className={styles.privacy}><Clock3 size={13} /> Detailed availability, private notes, workload and submission history are creator-side demo data. Local permission checks are not production authorization.</p>
  </section>
}

export function AvailabilitySettingsForm({ availability, onSave, onToast }: { availability: ProfessionalDemoState['availability']; onSave: (next: ProfessionalDemoState['availability']) => boolean; onToast: Props['onToast'] }) {
  const timezone = availability.timezone ?? 'Asia/Kolkata'
  const update = (patch: Partial<ProfessionalDemoState['availability']>) => onSave({ ...availability, ...patch })
  const optionalMinutes = (value: string) => value.trim() ? Number(value) : undefined
  const configuredWeeklyIntervals = weekdays.flatMap((day) => (availability.weeklyIntervals?.[day] ?? []).map((interval, index) => ({ day, interval, index })))
  const configuredUnavailableIntervals = availability.unavailableIntervals ?? []
  const addInterval = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const day = String(form.get('day')) as typeof weekdays[number]
    const interval = { start: String(form.get('start')), end: String(form.get('end')) }
    const weeklyIntervals = { ...availability.weeklyIntervals, [day]: [...(availability.weeklyIntervals?.[day] ?? []), interval] }
    if (update({ weeklyIntervals })) { event.currentTarget.reset(); onToast('Recurring working interval saved in your timezone.') }
  }
  const addException = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const date = String(form.get('date'))
    const state = String(form.get('state')) as 'available' | 'partially-available' | 'unavailable'
    const intervals = state === 'partially-available' ? [{ start: String(form.get('start')), end: String(form.get('end')) }] : undefined
    const exception = { date, state, ...(intervals ? { intervals } : {}), privateReason: String(form.get('reason') || '').trim() || undefined }
    const dateExceptions = [...(availability.dateExceptions ?? []).filter((item) => item.date !== date), exception]
    const unavailableDates = (availability.unavailableDates ?? []).filter((item) => item !== date)
    if (update({ dateExceptions, unavailableDates })) { event.currentTarget.reset(); onToast('Date-specific availability saved. Private notes are not shared with brands.') }
  }
  const addUnavailableInterval = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const date = String(form.get('date'))
    const endDate = String(form.get('endDate') || date)
    const startAt = localDateTimeToInstant(date, String(form.get('start')), timezone)
    const endAt = localDateTimeToInstant(endDate, String(form.get('end')), timezone)
    if (!startAt || !endAt) { onToast('Choose valid local dates and times for your timezone.'); return }
    const unavailableIntervals = [...(availability.unavailableIntervals ?? []), { startAt, endAt, privateReason: String(form.get('reason') || '').trim() || undefined }]
    if (update({ unavailableIntervals })) { event.currentTarget.reset(); onToast('Private unavailable interval saved.') }
  }
  const saveTimezone = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const value = String(new FormData(event.currentTarget).get('timezone') || '').trim()
    if (update({ timezone: value })) onToast('Timezone updated. Dates and working hours now resolve against this setting.')
  }

  return <section className="panel panel-spaced"><div className="panel-head"><div><h3 className="panel-title">Your availability settings</h3><p className="panel-description">Only your short availability summary is prepared for future sharing; date details, reasons and workload remain creator-side.</p></div></div>
    <div className="availability-toolbar"><label>Status<select value={availability.status} onChange={(event) => update({ status: event.target.value as ProfessionalDemoState['availability']['status'] })}><option>Available</option><option>Limited</option><option>Unavailable</option></select></label><label>Maximum active collaborations<input type="number" min="0" max="10000" value={availability.maxConcurrent} onChange={(event) => update({ maxConcurrent: Number(event.target.value) })} /></label><label>Preferred duration<select value={availability.preferredDuration} onChange={(event) => update({ preferredDuration: event.target.value })}><option>1–2 weeks</option><option>2–4 weeks</option><option>1–2 months</option><option>Long-term</option></select></label></div>
    <div className="toolkit-chip-row format-preferences">{['Reel', 'Story', 'Carousel', 'Photo', 'UGC'].map((format) => { const selected = availability.preferredFormats.includes(format); return <button key={format} className={selected ? 'selected' : ''} aria-pressed={selected} onClick={() => update({ preferredFormats: selected ? availability.preferredFormats.filter((item) => item !== format) : [...availability.preferredFormats, format] })}>{format}</button> })}</div>
    <div className="toolkit-calendar-inline">{weekdays.map((day) => { const selected = availability.availableDays.includes(day); return <button key={day} type="button" className={selected ? 'active' : ''} aria-pressed={selected} onClick={() => update({ availableDays: selected ? availability.availableDays.filter((item) => item !== day) : [...availability.availableDays, day] })}>{day.slice(0, 3)}</button> })}</div>
    <form className="toolkit-availability-block-form" onSubmit={(event) => { event.preventDefault(); const date = String(new FormData(event.currentTarget).get('blockedDate') || ''); if (!date) return; if (update({ unavailableDates: [...new Set([...availability.unavailableDates, date])].sort(), dateExceptions: availability.dateExceptions?.filter((item) => item.date !== date) })) { event.currentTarget.reset(); onToast('Unavailable date added to your private calendar.') } }}><label>Block date<input name="blockedDate" type="date" required /></label><button className="small-button" type="submit">Add unavailable date</button></form>
    <div className="toolkit-blocked-dates">{availability.unavailableDates.map((date) => <button key={date} className="toolkit-chip" aria-label={`Remove unavailable date ${displayDate(date)}`} onClick={() => update({ unavailableDates: availability.unavailableDates.filter((item) => item !== date) })}>{displayDate(date)} ×</button>)}</div>
    <details className={styles.settingsDisclosure}><summary>Working hours, exceptions and capacity</summary>
      <form className={styles.submitForm} onSubmit={saveTimezone}><label>Creator timezone<input name="timezone" required defaultValue={timezone} placeholder="Asia/Kolkata" /></label><button className="small-button" type="submit">Save timezone</button></form>
      <form className={styles.submitForm} onSubmit={addInterval}><label>Weekday<select name="day">{weekdays.map((day) => <option key={day}>{day}</option>)}</select></label><label>Start time<input name="start" type="time" required /></label><label>End time<input name="end" type="time" required /></label><button className="small-button" type="submit">Add recurring hours</button></form>
      <div className={styles.exceptionList}>{configuredWeeklyIntervals.map(({ day, interval, index }) => <span key={`${day}-${interval.start}-${interval.end}-${index}`}>{day} · {interval.start}–{interval.end}<button type="button" aria-label={`Remove ${day} working interval ${interval.start} to ${interval.end}`} onClick={() => { const next = { ...availability.weeklyIntervals, [day]: (availability.weeklyIntervals?.[day] ?? []).filter((_, itemIndex) => itemIndex !== index) }; update({ weeklyIntervals: next }) }}>×</button></span>)}</div>
      <form className={styles.submitForm} onSubmit={addException}><label>Date<input name="date" type="date" required /></label><label>Override<select name="state"><option value="unavailable">Unavailable all day</option><option value="available">Available that day</option><option value="partially-available">Available during selected hours</option></select></label><label>Available from<input name="start" type="time" /></label><label>Available until<input name="end" type="time" /></label><label>Private reason<input name="reason" maxLength={300} placeholder="Optional, only for you" /></label><button className="small-button" type="submit">Save date exception</button></form>
      <div className={styles.exceptionList}>{(availability.dateExceptions ?? []).map((exception) => <span key={exception.date}>{displayDate(exception.date)} · {exception.state.replaceAll('-', ' ')}<button type="button" aria-label={`Remove availability exception for ${displayDate(exception.date)}`} onClick={() => update({ dateExceptions: availability.dateExceptions?.filter((item) => item.date !== exception.date) })}>×</button></span>)}</div>
      <form className={styles.submitForm} onSubmit={addUnavailableInterval}><label>Unavailable date<input name="date" type="date" required /></label><label>From<input name="start" type="time" required /></label><label>Until date<input name="endDate" type="date" required /></label><label>Until<input name="end" type="time" required /></label><label>Private reason<input name="reason" maxLength={300} /></label><button className="small-button" type="submit">Block time interval</button></form>
      <div className={styles.exceptionList}>{configuredUnavailableIntervals.map((interval, index) => <span key={`${interval.startAt}-${index}`}>{new Date(interval.startAt).toLocaleString('en-IN', { timeZone: timezone })} – {new Date(interval.endAt).toLocaleString('en-IN', { timeZone: timezone })}{interval.privateReason ? ` · ${interval.privateReason}` : ''}<button type="button" aria-label={`Remove unavailable period ${index + 1}`} onClick={() => update({ unavailableIntervals: configuredUnavailableIntervals.filter((_, itemIndex) => itemIndex !== index) })}>×</button></span>)}</div>
      <form className={styles.submitForm} onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget); if (update({ maxDailyWorkMinutes: optionalMinutes(String(form.get('daily') || '')), maxWeeklyWorkMinutes: optionalMinutes(String(form.get('weekly') || '')), bufferBeforeMinutes: Number(form.get('before') || 0), bufferAfterMinutes: Number(form.get('after') || 0) })) onToast('Work capacity and scheduling buffers saved.') }}><label>Daily work limit (minutes)<input name="daily" type="number" min="0" defaultValue={availability.maxDailyWorkMinutes} /></label><label>Weekly work limit (minutes)<input name="weekly" type="number" min="0" defaultValue={availability.maxWeeklyWorkMinutes} /></label><label>Buffer before work (minutes)<input name="before" type="number" min="0" defaultValue={availability.bufferBeforeMinutes ?? 0} /></label><label>Buffer after work (minutes)<input name="after" type="number" min="0" defaultValue={availability.bufferAfterMinutes ?? 0} /></label><button className="small-button" type="submit">Save work limits</button></form>
      <p className="field-hint">An empty working-hours schedule means only day-level availability is known. Deadlines do not reserve a full day.</p>
    </details>
  </section>
}
