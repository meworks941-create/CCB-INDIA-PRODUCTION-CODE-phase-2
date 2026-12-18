'use client'

import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { participantReports, partyName, subscribeModeration } from '@/lib/moderation/local'
import { categories, eligibleCategories, explanationLimit, validExplanation, type Category, type Target, type Status } from '@/lib/moderation/model'
import type { Actor } from '@/lib/connections/model'
import styles from './reporting.module.css'

export const caseStatus: Record<Status,string> = {
  submitted: 'Awaiting review', 'under-review': 'Under review', 'needs-information': 'Information requested',
  resolved: 'Resolved', dismissed: 'Dismissed', withdrawn: 'Withdrawn', reopened: 'Reopened'
}
export const targetLabel: Record<Target['kind'],string> = {
  profile: 'Professional profile', message: 'Private message', conversation: 'Conversation conduct',
  review: 'Published review', collaboration: 'Collaboration'
}
export const caseDate = (value: number) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(value)
type Source = ReturnType<typeof participantReports>
type Draft = { target: Target; title: string }
const ReportsContext = createContext<{ source: Source; open: (draft: Draft) => void; revision: number } | null>(null)

export function ReportProvider({ actor, children }: { actor?: Actor; children: ReactNode }) {
  const key = actor ? JSON.stringify(actor) : ''
  if (!key || !actor) return children
  return <ParticipantBoundary key={key} actor={actor}>{children}</ParticipantBoundary>
}
function ParticipantBoundary({ actor, children }: { actor: Actor; children: ReactNode }) {
  const source = useMemo(() => participantReports(actor), [actor.user,actor.side,actor.participant])
  const [draft, open] = useState<Draft | null>(null)
  const [revision, setRevision] = useState(0)
  useEffect(() => subscribeModeration(() => setRevision(value => value + 1)), [])
  return <ReportsContext.Provider value={{ source, open, revision }}>
    {children}
    {draft && <ReportDialog draft={draft} source={source} close={() => open(null)} />}
  </ReportsContext.Provider>
}

export function ReportButton({ target, label = 'Report', title }: { target: Target; label?: string; title?: string }) {
  const context = useContext(ReportsContext)
  if (!context) return null
  return <button className="small-button" type="button" onClick={() => context.open({
    target, title: title ?? (target.kind === 'profile' ? partyName(target.party) : targetLabel[target.kind])
  })}>{label}</button>
}

export function ReportDialog({ draft, source, close }: { draft: Draft; source: {submit:(input:{target:Target;category:Category;explanation:string;operation:string})=>Promise<{id:string}>}; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const busy = useRef(false)
  const title = useId()
  const [category, select] = useState<Category | ''>('')
  const [explanation, describe] = useState('')
  const [result, complete] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const receipt = useRef<{ category: Category; explanation: string; operation: string } | null>(null)
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!category || !validExplanation(explanation) || busy.current) return
    const input = receipt.current?.category === category && receipt.current.explanation === explanation
      ? receipt.current : { category, explanation, operation: crypto.randomUUID() }
    receipt.current = input
    busy.current = true
    setSaving(true)
    setError('')
    try { complete((await source.submit({ ...input, target: draft.target })).id) }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'The report could not be saved.') }
    finally { busy.current = false;setSaving(false) }
  }
  return <dialog ref={ref} aria-labelledby={title} className={styles.dialog} onCancel={event => { event.preventDefault();close() }}>
    <header className={styles.header}><h2 id={title}>Report {draft.title}</h2><button className="small-button" type="button" onClick={close}>Close</button></header>
    {result ? <section aria-live="polite"><p>Report received. Reference <strong>{result}</strong>.</p><p>Find the case under Safety reports.</p></section> :
      <form onSubmit={submit}>
        <label>Category<select value={category} onChange={event => select(event.target.value as Category)} required>
          <option value="">Choose a category</option>
          {eligibleCategories(draft.target.kind).map(id => <option key={id} value={id}>{categories[id].label}</option>)}
        </select></label>
        {(draft.target.kind === 'message' || draft.target.kind === 'conversation') &&
          <p>{draft.target.kind === 'message' ? 'The selected message will be sent as evidence.' : `${draft.target.messages.length} selected messages will be sent as evidence.`}</p>}
        <label>What happened?<textarea rows={5} value={explanation} onChange={event => describe(event.target.value)} /></label>
        <small>{explanation.length} / {explanationLimit}</small>
        <p>Reviewers receive the report and its selected evidence. The other party receives only applicable notices and may infer who reported the incident.</p>
        {error && <p role="alert">{error}</p>}
        <button className="small-button primary" type="submit" disabled={saving || !category || !validExplanation(explanation)}>{saving ? 'Submitting…' : 'Submit report'}</button>
      </form>}
  </dialog>
}

export function ConversationReport({ conversation }: { conversation: string }) {
  const context = useContext(ReportsContext)
  const [open, setOpen] = useState(false)
  const [selected, select] = useState<string[]>([])
  const [cursors, setCursors] = useState<number[]>([])
  if (!context) return null
  let rows: ReturnType<Source['selectedMessages']> = []
  if (open) try { rows = context.source.selectedMessages(conversation, cursors.at(-1)) } catch { /* Selection remains closed if authorization changed. */ }
  const messages = selected.filter(id => rows.some(row => row.id === id))
  return <div className={styles.selector}>
    <button className="small-button" type="button" aria-expanded={open} onClick={() => {setOpen(!open);select([]);setCursors([])}}>Report conversation</button>
    {open && <fieldset><legend>Select up to three recent messages</legend>
      {!rows.length && <p>There are no messages available to select.</p>}
      {rows.map(row => <label key={row.id} className={styles.messageChoice}>
        <input type="checkbox" checked={messages.includes(row.id)} disabled={messages.length >= 3 && !messages.includes(row.id)}
          onChange={event => select(event.target.checked ? [...messages,row.id] : messages.filter(id => id !== row.id))} />
        <span>{row.text}</span>
      </label>)}
      <div className={styles.reportActions}>
        {!!cursors.length && <button type="button" className="small-button" onClick={() => {setCursors(cursors.slice(0,-1));select([])}}>Newer messages</button>}
        {rows.length === 10 && <button type="button" className="small-button" onClick={() => {setCursors([...cursors, rows.at(-1)!.sequence]);select([])}}>Earlier messages</button>}
      </div>
      {!!messages.length && <ReportButton target={{ kind: 'conversation', conversation, messages }} label="Report selected messages" title="conversation conduct" />}
    </fieldset>}
  </div>
}

export function SafetyReports() {
  const context = useContext(ReportsContext)
  const [page, setPage] = useState(1)
  const [chosen, choose] = useState('')
  if (!context) return <p role="status">Safety reports are unavailable for this account.</p>
  try {
    const cases = context.source.list(page), notices = context.source.notices(), history = context.source.historical()
    const item = history.find(row => row.conversation === chosen)
    return <section className={styles.workspace} aria-label="Safety reports">
      <h1>Safety reports</h1>
      {!!notices.length && <section className="panel"><h2>Account notices</h2>{notices.map(row => <p key={row.id}>{caseDate(row.at)} · {row.notice}</p>)}</section>}
      <section className="panel" aria-label="Submitted reports"><h2>Your reports</h2>
        {!cases.rows.length && <p>No reports submitted.</p>}
        {cases.rows.map(row => <ReporterCase key={row.id + ':' + row.revision} row={row} source={context.source} />)}
        <Pagination current={cases.page} pages={cases.pages} update={setPage} />
      </section>
      {!!history.length && <section className="panel" aria-label="Report past interactions"><h2>Report a past interaction</h2>
        <label>Participant<select value={chosen} onChange={event => choose(event.target.value)}>
          <option value="">Choose a participant</option>
          {history.map(row => <option key={row.conversation} value={row.conversation}>{partyName(row.target)}</option>)}
        </select></label>
        {item && <><ReportButton target={{ kind:'profile',party:item.target }} label="Report profile" /><ConversationReport key={item.conversation} conversation={item.conversation} /></>}
      </section>}
    </section>
  } catch { return <p role="status">Safety reports are temporarily unavailable.</p> }
}

function ReporterCase({ row, source }: { row: ReturnType<Source['list']>['rows'][number]; source: Source }) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const receipt = useRef<{ kind: 'respond' | 'withdraw'; reason: string; operation: string } | null>(null)
  async function respond(kind: 'respond' | 'withdraw') {
    if (busy || (kind === 'withdraw' && !window.confirm('Withdraw this unreviewed report?'))) return
    const reason = kind === 'withdraw' ? 'Withdrawn by the reporting party.' : value
    const command = receipt.current?.kind === kind && receipt.current.reason === reason
      ? receipt.current : { kind, reason, operation: crypto.randomUUID() }
    receipt.current = command
    setBusy(true)
    try { await source.respond(row.id, { ...command, expected: row.revision }) }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not update this report.') }
    finally { setBusy(false) }
  }
  return <article className={styles.card}>
    <h3>{row.id} · {caseStatus[row.state]}</h3><small>{categories[row.category].label} · {caseDate(row.submittedAt)}</small>
    <details><summary>Your explanation</summary><p className={styles.text}>{row.explanation}</p>
      {row.history.map((response,index) => <p key={index} className={styles.text}>{caseDate(response.at)} · {response.text}</p>)}
    </details>
    {row.notice && <p>{row.notice}</p>}
    {row.state === 'submitted' && <button className="small-button" disabled={busy} onClick={() => void respond('withdraw')}>Withdraw report</button>}
    {row.state === 'needs-information' && <form onSubmit={event => {event.preventDefault();void respond('respond')}}>
      <p className={styles.text}>{row.request}</p>
      <label>Additional information<textarea rows={3} value={value} onChange={event => setValue(event.target.value)} /></label>
      <button className="small-button primary" disabled={busy || !validExplanation(value)}>Send information</button>
    </form>}
    {error && <p role="alert">{error}</p>}
  </article>
}
export function Pagination({ current, pages, update }: { current: number; pages: number; update: (page: number) => void }) {
  return pages > 1 && <nav className={styles.header} aria-label="Pages">
    <button className="small-button" disabled={current === 1} onClick={() => update(current - 1)}>Previous</button>
    <span>{current} / {pages}</span>
    <button className="small-button" disabled={current === pages} onClick={() => update(current + 1)}>Next</button>
  </nav>
}
