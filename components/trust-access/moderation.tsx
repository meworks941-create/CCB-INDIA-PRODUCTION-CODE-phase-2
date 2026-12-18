'use client'

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { caseReviewer, partyName, subscribeModeration } from '@/lib/moderation/local'
import { categories, statuses, targetKinds, validExplanation, type Action } from '@/lib/moderation/model'
import { caseDate, caseStatus, Pagination, targetLabel } from '../ccb/reporting'
import styles from '../ccb/reporting.module.css'

const labels: Record<Action,string> = {
  start: 'Start review and assign to me', 'request-information': 'Request information', respond: 'Information received',
  withdraw: 'Report withdrawn', dismiss: 'Dismiss without enforcement', resolve: 'Resolve without enforcement',
  warn: 'Issue a warning', 'restrict-social': 'Restrict social access', 'restrict-review': 'Restrict review visibility',
  reverse: 'Reverse restriction', reopen: 'Reopen case', note: 'Add internal note', inspect: 'Evidence accessed'
}
const notices = {
  warn: 'A reviewer recorded a warning about professional conduct.',
  'restrict-social': 'A reviewer restricted ordinary social access. Existing agreements and safety reporting remain available.',
  'restrict-review': 'A reviewer restricted the visibility of a published review.'
} as const
type Filter = Parameters<typeof caseReviewer.queue>[0]

export function ReportsModeration({initialCase=''}:{initialCase?:string}) {
  const [filter, setFilter] = useState<Filter>({})
  const [page, setPage] = useState(1)
  const [selected, select] = useState(initialCase)
  const [version, revision] = useState(0)
  useEffect(() => subscribeModeration(() => revision(value => value + 1)), [])
  const result = useMemo(() => {
    try { return caseReviewer.queue(filter, page) } catch { return null }
  }, [filter, page, version])
  if (!result) return <p role="alert">Moderation is unavailable. Confirm your reviewer session.</p>
  function update<K extends keyof Filter>(key: K, value: Filter[K]) {
    setFilter(current => ({ ...current, [key]: value }))
    setPage(1)
  }
  return <section className={styles.workspace} aria-label="Reports and moderation">
    <h2>Reports &amp; Moderation</h2>
    <p>{result.counts.submitted} awaiting review · {result.counts['under-review']} under review · {result.counts['needs-information']} awaiting information</p>
    <div className={styles.filters} aria-label="Case queue filters">
      <label>Report reference<input value={filter.query ?? ''} onChange={event => update('query',event.target.value)} /></label>
      <label>Status<select value={filter.state ?? ''} onChange={event => update('state',event.target.value)}>
        <option value="">All statuses</option>{statuses.map(status => <option key={status} value={status}>{caseStatus[status]}</option>)}
      </select></label>
      <label>Target<select value={filter.kind ?? ''} onChange={event => update('kind',event.target.value)}>
        <option value="">All targets</option>{targetKinds.map(kind => <option key={kind} value={kind}>{targetLabel[kind]}</option>)}
      </select></label>
      <label>Category<select value={filter.category ?? ''} onChange={event => update('category',event.target.value)}>
        <option value="">All categories</option>{Object.entries(categories).map(([key,value]) => <option key={key} value={key}>{value.label}</option>)}
      </select></label>
      <label>Assignment<select value={filter.assignment ?? ''} onChange={event => update('assignment',event.target.value)}>
        <option value="">All assignments</option><option value="mine">Assigned to me</option><option value="unassigned">Unassigned</option>
      </select></label>
    </div>
    <section className="panel" aria-label="Moderation queue">
      <h3>Case queue</h3>
      {!result.rows.length && <p>No cases match.</p>}
      {result.rows.map(row => <article className={styles.card} key={row.id}>
        <strong>{row.id} · {caseStatus[row.state]}</strong>
        <span>{categories[row.category].label} · {targetLabel[row.target]} · {caseDate(row.submittedAt)}</span>
        <button type="button" className="small-button" aria-pressed={selected === row.id} onClick={() => select(row.id)}>Open {row.id}</button>
      </article>)}
      <Pagination current={result.page} pages={result.pages} update={setPage} />
    </section>
    {selected && <CaseDetail key={selected} id={selected} version={version} />}
  </section>
}

function CaseDetail({ id, version }: { id: string; version: number }) {
  const [page, setPage] = useState(1)
  const [expected, setExpected] = useState<number | null>(null)
  const [action, setAction] = useState<Action | ''>('')
  const [reason, setReason] = useState('')
  const [restriction, setRestriction] = useState('')
  const [evidence, setEvidence] = useState<Awaited<ReturnType<typeof caseReviewer.inspect>> | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const receipt = useRef<{ fingerprint: string; operation: string } | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [])
  const row = useMemo(() => {
    try { return caseReviewer.detail(id,page) } catch { return null }
  }, [id,page,version])
  if (!row) return <p role="alert">This case is unavailable.</p>
  const current = row
  const reversible = row.restrictions.filter(value => !value.released)
  async function inspect() {
    if (busy) return
    setBusy(true);setMessage('')
    try { setEvidence(await caseReviewer.inspect(id,current.revision,crypto.randomUUID())) }
    catch { setEvidence(null);setMessage('Evidence is unavailable. Confirm your reviewer session.') }
    finally { setBusy(false) }
  }
  async function decide(event: FormEvent) {
    event.preventDefault()
    if (!action || action === 'respond' || action === 'withdraw' || action === 'inspect' || busy) return
    if (action !== 'start' && !validExplanation(reason)) return
    if (['dismiss','resolve','warn','restrict-social','restrict-review','reverse','reopen'].includes(action) &&
        !window.confirm(labels[action] + ' for ' + id + '?')) return
    const notice = notices[action as keyof typeof notices]
    const revision = expected ?? current.revision
    const fingerprint = JSON.stringify([action,reason,restriction,revision])
    const operation = receipt.current?.fingerprint === fingerprint ? receipt.current.operation : crypto.randomUUID()
    receipt.current = { fingerprint, operation }
    setBusy(true);setMessage('')
    try {
      await caseReviewer.change(id,{ kind:action,reason,notice,restriction:restriction || undefined,expected:revision,operation })
      setMessage('Decision recorded.');setReason('');setAction('');setRestriction('');setExpected(null)
    } catch (error) { setMessage(error instanceof Error ? error.message : 'The decision could not be saved.') }
    finally { setBusy(false) }
  }
  return <section className={'panel '+styles.detail} aria-label="Moderation case">
    <h3 ref={heading} tabIndex={-1}>{id} · {caseStatus[row.state]}</h3>
    <p>{targetLabel[row.target]} · {partyName(row.party)} · {categories[row.category].label}</p>
    <p>{row.reviewer ? 'Assigned to ' + row.reviewer : 'Unassigned'}</p>
    <h4>Reporter allegation</h4><p className={styles.text}>{row.explanation}</p>
    {row.request && <p className={styles.text}>Information requested: {row.request}</p>}
    <section aria-label="Restricted evidence" className={styles.card}><h4>Case evidence</h4>
      <p>{row.evidenceCount} selected source {row.evidenceCount === 1 ? 'record' : 'records'}. Access is recorded in case history.</p>
      <button type="button" className="small-button" disabled={busy} onClick={() => evidence ? setEvidence(null) : void inspect()}>{evidence ? 'Hide evidence' : 'Inspect selected evidence'}</button>
      {evidence?.map(item => <article key={item.reference} className={styles.card}>
        <strong>{item.fact}</strong>
        <small>Captured {caseDate(item.capturedAt)}{item.sourceTime ? ' · Source ' + caseDate(Date.parse(item.sourceTime)) : ''}</small>
        {item.excerpt && <p className={styles.text}>{item.excerpt}</p>}
      </article>)}
    </section>
    <section aria-label="Reviewer findings" className={styles.card}>
      <h4>Reviewer findings</h4>
      {row.restrictions.map(item => <p key={item.id}>{item.scope === 'social' ? 'Social access' : 'Review visibility'} · {item.released ? 'Reversed' : 'Active'}</p>)}
      <form onSubmit={decide}>
        <label>Action<select value={action} onChange={event => {setAction(event.target.value as Action);setRestriction('');setExpected(row.revision)}}>
          <option value="">Choose action</option>{row.actions.filter(kind => kind !== 'reverse' || reversible.length).map(kind => <option key={kind} value={kind}>{labels[kind]}</option>)}
        </select></label>
        {action === 'reverse' && <label>Restriction<select value={restriction} onChange={event => setRestriction(event.target.value)}>
          <option value="">Choose restriction</option>{reversible.map(item => <option key={item.id} value={item.id}>{item.scope === 'social' ? 'Social access' : 'Review visibility'} · {caseDate(item.effectiveAt)}</option>)}
        </select></label>}
        {action && action !== 'start' && <label>{action === 'request-information' ? 'Request to reporter' : 'Reason or internal note'}<textarea value={reason} rows={3} onChange={event => setReason(event.target.value)} /></label>}
        {action in notices && <p>{notices[action as keyof typeof notices]}</p>}
        {expected !== null && expected !== row.revision && <p role="status">This case changed. Select the action again after reviewing the latest case.</p>}
        <button className="small-button primary" disabled={expected !== row.revision || !action || busy || action !== 'start' && !validExplanation(reason) || action === 'reverse' && !restriction}>Record action</button>
        {message && <p role="status">{message}</p>}
      </form>
    </section>
    <section className={styles.card} aria-label="Case audit history"><h4>Case history</h4>
      <p>Report submitted · {caseDate(row.submittedAt)}</p>
      {row.audit.rows.map(entry => <article key={entry.operation} className={styles.card}>
        <strong>{labels[entry.kind]} · {entry.actor} · {caseDate(entry.at)}</strong>
        {entry.reason && <p className={styles.text}>{entry.reason}</p>}
      </article>)}
      <Pagination current={row.audit.page} pages={row.audit.pages} update={setPage} />
    </section>
  </section>
}
