'use client'
import {displayDate} from '@/lib/foundation/display-date'

import { useState, type FormEvent,type ReactNode } from 'react'
import { formatCampaignMoney } from '@/lib/campaigns/money'
import type { ExecutionAction } from '@/lib/collaborations/execution'
import type { ExecutionView } from '@/lib/collaborations/execution-view'
import type { WorkspaceRole } from '@/lib/ccb-data'
import { ReportButton } from './reporting'
import { ReviewCollaboration } from './reputation'
import styles from './execution-workspace.module.css'

const nextLabel: Record<string, string> = {
  submission: 'Awaiting Creator reference', review: 'Awaiting Brand review', revision: 'Awaiting Creator revision',
  publication: 'Awaiting publication reference', delivery: 'Awaiting Creator delivery confirmation',
  dependency: 'Prerequisite unresolved', fulfilled: 'Fulfilled', cancelled: 'Cancelled',
}
const eventLabel: Record<string, string> = { submitted: 'Submitted', resubmitted: 'Resubmitted', 'changes-requested': 'Revision requested', approved: 'Approved', published: 'Publication reference recorded', completed: 'Completed' }
const progressLabel = (n: number | null) => n === null ? 'Unavailable' : `${n.toLocaleString('en-IN', { maximumFractionDigits: 1 })}%`
const pageSize = 12

function SubmissionHistory({ history, timezone }: { history: ExecutionView['units'][number]['history']; timezone: string }) {
  const [page, setPage] = useState(0)
  const pages = Math.ceil(history.length / 10)
  const index = Math.min(page, pages - 1)
  const end = history.length - index * 10
  if (!history.length) return null
  return <details>
    <summary>History ({history.length})</summary>
    <ol>{history.slice(Math.max(0, end - 10), end).map(event => <li key={event.id}>v{event.version} {eventLabel[event.state]} · <time dateTime={event.at}>{new Date(event.at).toLocaleString('en-IN', { timeZone: timezone })}</time>
      {event.feedback && <p>{event.feedback}</p>}
      {event.source === 'creator-submission' && event.notes && <p>{event.notes}</p>}
      {event.reference && ['creator-submission', 'manual-publication'].includes(event.source) && <a href={event.reference} target="_blank" rel="noopener noreferrer">Open version reference</a>}
    </li>)}</ol>
    {pages > 1 && <div className={styles.actions}>
      <button type="button" className="small-button" disabled={index === 0} onClick={() => setPage(index - 1)}>Newer events</button>
      <button type="button" className="small-button" disabled={index + 1 >= pages} onClick={() => setPage(index + 1)}>Older events</button>
    </div>}
  </details>
}

type Props = {
  role: WorkspaceRole
  commercialSide?: 'brand' | 'agent'
  records: readonly ExecutionView[]
  onAction: (recordId: string, revision: number, action: ExecutionAction) => boolean | Promise<boolean>
  participantTools?: (record:ExecutionView)=>ReactNode
  onCampaigns: () => void
  onPayments: () => void
  reviewFirst?: boolean
  initialRecord?: string
}

export function ExecutionWorkspace({ role, commercialSide = 'brand', records, onAction, onCampaigns, onPayments, reviewFirst = false, initialRecord = '',participantTools }: Props) {
  const reviewer = commercialSide === 'agent' ? 'Agency' : 'Brand'
  const [selectedId, select] = useState(initialRecord)
  const [filter, setFilter] = useState('all')
  const [offset, paginate] = useState(0)
  const selected = records.find(record => record.id === selectedId) ??
    (reviewFirst ? records.find(record => record.bottlenecks.review) : undefined) ?? records[0]
  const matching = selected?.units.filter(row => filter === 'all' || filter === 'overdue' && row.deadline === 'overdue' || row.next === filter) ?? []
  const page = Math.min(offset, Math.max(0, Math.ceil(matching.length / pageSize) - 1))
  const active = selected && ['Open', 'Active'].includes(selected.campaignStatus)
  const inProgress = active && selected.lifecycle === 'in-progress'
  const reviewCount = records.reduce((total, row) => total + (row.bottlenecks.review ?? 0), 0)
  const campaignProgress = records.reduce((summary, row) => {
    if (row.campaignId === selected?.campaignId) {
      summary.collaborations++
      summary.completed += row.progress.completed
      summary.total += row.progress.total
    }
    return summary
  }, { collaborations: 0, completed: 0, total: 0 })
  const act = (action: ExecutionAction) => selected ? onAction(selected.id, selected.revision, action) : false
  async function formAction(event: FormEvent<HTMLFormElement>, build: (values: FormData, submitter: string) => ExecutionAction) {
    event.preventDefault()
    const form = event.currentTarget
    const submitter = (event.nativeEvent as SubmitEvent).submitter
    if (await act(build(new FormData(form), submitter instanceof HTMLButtonElement ? submitter.value : ''))) form.reset()
  }
  return <section className={`panel ${styles.root}`} aria-label="Campaign execution" data-testid="b11-execution">
    <div className="panel-head"><div><h2 className="panel-title">{reviewFirst ? 'Content approvals' : 'Campaign execution'}</h2>
      <p className="panel-description">Track agreed work and review the exact content reference submitted for each deliverable.</p></div>
      {role === 'brand' && <span>{reviewCount} awaiting review</span>}
    </div>
    {!selected ? <p>No agreed collaborations are available for this workspace.</p> : <>
      <div className={styles.controls}>
        <label>Collaboration<select value={selected.id} onChange={event => { select(event.target.value); paginate(0) }}>
          {records.map(record => <option key={record.id} value={record.id}>{record.campaign} · {role === 'brand' ? record.creator : record.brand}</option>)}
        </select></label>
        <label>Show deliverables<select value={filter} onChange={event => { setFilter(event.target.value); paginate(0) }}>
          <option value="all">All assigned work</option><option value="review">Awaiting {reviewer} review</option>
          <option value="revision">Awaiting Creator revision</option><option value="overdue">Overdue actions</option>
          <option value="fulfilled">Fulfilled</option>
        </select></label>
      </div>
      <h3>{selected.campaign}</h3>
      {participantTools ? participantTools(selected) : <><ReportButton key={selected.id + ':report'} target={{ kind:'collaboration', collaboration:selected.id }} title={selected.campaign} label="Report collaboration conduct" />
      {selected.lifecycle === 'completed' && <ReviewCollaboration key={selected.id} id={selected.id} />}</>}
      {role === 'brand' && campaignProgress.collaborations > 1 &&
        <p>Campaign total · {campaignProgress.completed}/{campaignProgress.total} deliverables fulfilled across {campaignProgress.collaborations} agreed collaborations</p>}
      <p>{selected.lifecycle === 'awaiting-agreement' || selected.lifecycle === 'confirmed' ? 'Ready for Creator to start' :
        selected.lifecycle === 'completed' ? 'Collaboration completed' : selected.lifecycle === 'cancelled' ? 'Collaboration cancelled' : 'Execution in progress'}
        {' · '}{formatCampaignMoney({ currency: selected.currency, minorUnits: selected.amount })} agreed compensation</p>
      <dl className={styles.metrics}>
        <div><dt>Fulfilled</dt><dd>{selected.progress.completed}/{selected.progress.total} · {progressLabel(selected.progress.fulfillment)}</dd></div>
        <div><dt>Submitted</dt><dd>{selected.progress.submitted}/{selected.progress.total} · {progressLabel(selected.progress.submission)}</dd></div>
        <div><dt>Approved</dt><dd>{selected.progress.approved}/{selected.progress.total} · {progressLabel(selected.progress.approval)}</dd></div>
        <div><dt>Overdue actions</dt><dd>{selected.overdue}</dd></div>
      </dl>
      <div className={styles.status}>
        <p>{selected.revisions.remaining === null ? 'Agreed revision allowance unavailable' : `${selected.revisions.remaining} revision rounds remaining for this collaboration`} · {selected.timezone}</p>
        <p>{selected.completionEligible ? 'Ready for Creator completion.' : selected.lifecycle === 'in-progress' ? 'Completion requires all agreed deliverables, approvals and publication references where applicable.' : ''}</p>
        {role === 'creator' && active && ['awaiting-agreement', 'confirmed'].includes(selected.lifecycle) &&
          <button type="button" className="small-button primary" onClick={() => act({ kind: 'start' })}>Start execution</button>}
        {role === 'creator' && inProgress && <button type="button" className="small-button primary" disabled={!selected.completionEligible} onClick={() => act({ kind: 'finish' })}>Complete collaboration</button>}
        {role === 'brand' && <button type="button" className="small-button" onClick={onCampaigns}>Manage campaign status</button>}
        <button type="button" className="small-button" onClick={onPayments}>{role==='creator'?'Campaign earnings':'Campaign payments'}</button>
      </div>
      {!matching.length && <p>No deliverables match this filter.</p>}
      <div className={styles.units}>
        {matching.slice(page * pageSize, (page + 1) * pageSize).map(unit => {
          const current = unit.current
          return <article key={unit.id} data-testid="b11-unit" className={styles.unit}>
            <div className={styles.heading}><h4>{unit.title}</h4><strong>{unit.next === 'review' ? 'Awaiting ' + reviewer + ' review' : nextLabel[unit.next]}</strong></div>
            <p>{unit.requirements}</p>
            <p>{unit.dueDate ? `Agreed deadline ${displayDate(unit.dueDate)}` : 'Agreed deadline unavailable'}
              {unit.deadline === 'overdue' ? ' · Overdue' : unit.deadline === 'approaching' ? ' · Due within three days' : ''}
              {unit.deadline !== 'overdue' && unit.deliveryStatus === 'overdue' && unit.next !== 'fulfilled' ? ' · Overall delivery deadline passed' : ''}
              {unit.pendingHours !== null && unit.pendingHours >= 1 ? ` · Waiting ${Math.floor(unit.pendingHours)} h` : ''}</p>
            {current && <p>Current submission v{current.version} · {current.notes}{' '}
              {current.reference && <a href={current.reference} target="_blank" rel="noopener noreferrer">Open reference</a>}</p>}
            {unit.feedback && <p>{reviewer} feedback · {unit.feedback}</p>}
            <SubmissionHistory history={unit.history} timezone={selected.timezone} />
            {role === 'creator' && inProgress && ['submission', 'revision'].includes(unit.next) &&
              <form key={current?.id ?? 'first'} onSubmit={event => formAction(event, values => ({
                kind: 'submit', unitId: unit.id, format: unit.format, reference: String(values.get('reference')), description: String(values.get('description')),
              }))}>
                <label>Public HTTPS reference<input name="reference" type="url" maxLength={2048} required /></label>
                <label>Caption or description<textarea name="description" maxLength={2000} required /></label>
                <button type="submit" className="small-button primary">{current ? 'Submit revised version' : 'Submit for delivery'}</button>
              </form>}
            {role === 'brand' && inProgress && unit.next === 'review' && current &&
              <form key={current.id} onSubmit={event => formAction(event, (values, decision) => ({
                kind: 'review', unitId: unit.id, submissionId: current.id,
                decision: decision === 'changes-requested' ? 'changes-requested' : 'approved', feedback: String(values.get('feedback')),
              }))}>
                <label>Review feedback<textarea name="feedback" maxLength={2000} placeholder="Required when requesting a revision" /></label>
                <div className={styles.actions}>
                  <button className="small-button" type="submit" value="changes-requested" disabled={!selected.revisions.remaining}>Request revision</button>
                  <button className="small-button primary" type="submit" value="approved">Approve v{current.version}</button>
                </div>
              </form>}
            {role === 'creator' && inProgress && unit.next === 'publication' && current &&
              <form onSubmit={event => formAction(event, values => ({ kind: 'publication', unitId: unit.id, submissionId: current.id, reference: String(values.get('publication')) }))}>
                <label>Public publication reference<input name="publication" type="url" required maxLength={2048} /></label>
                <button type="submit" className="small-button primary">Record creator-reported publication</button>
              </form>}
            {role === 'creator' && inProgress && unit.next === 'delivery' && current &&
              <button type="button" className="small-button primary" onClick={() => act({ kind: 'fulfill', unitId: unit.id, submissionId: current.id })}>Confirm delivery</button>}
          </article>
        })}
      </div>
      {matching.length > pageSize && <nav className={styles.actions} aria-label="Deliverable pages">
        <button type="button" className="small-button" disabled={page === 0} onClick={() => paginate(page - 1)}>Previous</button>
        <span>Page {page + 1} of {Math.ceil(matching.length / pageSize)}</span>
        <button type="button" className="small-button" disabled={(page + 1) * pageSize >= matching.length} onClick={() => paginate(page + 1)}>Next</button>
      </nav>}
      <div className={styles.status}>
        <h4>Delivery evidence</h4>
        <p>Observed on-time submissions · {progressLabel(selected.reliability.punctuality)} ({selected.reliability.onTime}/{selected.reliability.timed} eligible)</p>
        <p>Median {reviewer} review time · {selected.reliability.reviewMedianHours === null ? 'Unavailable' : `${selected.reliability.reviewMedianHours.toFixed(1)} h`}</p>
        {selected.performance ? <>
          <p>Gross content views · {selected.performance.grossViews?.toLocaleString('en-IN') ?? 'Unavailable'} ({selected.performance.withViews}/{selected.performance.eligibleMedia} eligible posts)</p>
          <p>Interactions per summed post reach · {progressLabel(selected.performance.weightedEngagement)}</p>
          <p>Agreed compensation per gross view · {selected.performance.efficiency.perView === null ? 'Unavailable' : `${selected.performance.currency} ${selected.performance.efficiency.perView.toLocaleString('en-IN', { maximumFractionDigits: 4 })}`}</p>
          <p>Agreed compensation per thousand gross views · {selected.performance.efficiency.perThousand === null ? 'Unavailable' : `${selected.performance.currency} ${selected.performance.efficiency.perThousand.toFixed(2)}`}</p>
          <p>{selected.performance.context.basis==='lifetime'?'Lifetime snapshots collected from ':''}{selected.performance.context.start} through {selected.performance.context.end} (exclusive) · {selected.performance.context.scope}</p>
        </> : <p>Campaign performance unavailable until qualified account evidence is shared for these published references.</p>}
      </div>
    </>}
  </section>
}
