'use client'
import {useState} from 'react'
import type { QueueIndex } from '../../lib/trust-access/repository'
import { labels, statuses, transitions, type Application, type Command, type Status } from '../../lib/trust-access/requests'
import { issue, styles, useLocalView } from './shared'

export interface ReviewSource {
  queue(query: string, status: Status | '', page: number): ReturnType<QueueIndex['query']>
  detail(requestId: string): Application | undefined
  change(requestId: string, command: Command): Promise<unknown>
  subscribe(refresh: () => void): () => void
}
const actionNames:Partial<Record<Status,string>>={review:'Begin review',information:'Request additional information',approved:'Approve access',rejected:'Reject request',revoked:'Revoke access'}
export function TrustReview({ source, initialRequest = '' }: { source: ReviewSource; initialRequest?: string }) {
  const [query,setQuery]=useState(''),[filter,setFilter]=useState<Status|''>(''),[page,setPage]=useState(1)
  const [id,select]=useState(initialRequest),[pending,setPending]=useState<{next:Status;revision:number;id:string}|null>(null)
  const [message,setMessage]=useState(''),[note,setNote]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
  const view = useLocalView(() => ({
    queue: source.queue(query, filter, page),
    detail: id ? source.detail(id) : undefined,
  }), source.subscribe)
  const data=view.value
  function open(nextId:string){select(nextId);setPending(null);setMessage('');setNote('');setError('')}
  async function decide(){
    if (!data || !pending || busy) return
    setBusy(true);setError('')
    try{
      await source.change(pending.id, { operation: crypto.randomUUID(), expected: pending.revision, next: pending.next, message, note })
      setPending(null);setMessage('');setNote('')
    }catch(e){setError(issue(e))}finally{setBusy(false)}
  }
  if (!data) return <p role={view.error ? 'alert' : 'status'}>{view.error || 'Loading requests...'}</p>
  const {queue,detail}=data
  return <section aria-labelledby="trust-access-heading">
    <h2 id="trust-access-heading">Trust &amp; Access</h2>
    {error&&<p className={styles.error} role="alert">{error}</p>}
    {detail?<><button className={styles.quiet} onClick={()=>open('')}>Back to request queue</button><h2>{detail.business}</h2><p>{labels[detail.status]} · Revision {detail.revision}</p>
    <dl>{Object.entries({Applicant:detail.name,Email:detail.form.email,Phone:detail.form.phone,Industry:detail.form.industry,Location:[detail.form.city,detail.form.state,detail.form.country].join(', '),Website:detail.form.link||'Not supplied',Business:detail.form.description,Reason:detail.form.reason,Consent:detail.form.consent?'Acknowledged':'Unavailable'}).map(([k,v])=><div key={k} style={{display:'contents'}}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    {pending?<form onSubmit={e=>{e.preventDefault();void decide()}}><h2>Confirm {actionNames[pending.next]?.toLowerCase()}</h2><label>Explanation for applicant<textarea maxLength={1000} required={pending.next!=='review'} value={message} onChange={e=>setMessage(e.target.value)}/></label><label>Private Admin note (optional)<textarea maxLength={1500} value={note} onChange={e=>setNote(e.target.value)}/></label><div className={styles.actions}><button disabled={busy}>Confirm decision</button><button type="button" className={styles.quiet} onClick={()=>setPending(null)}>Cancel</button></div></form>:
    <div className={styles.actions}>{transitions[detail.status].filter(s=>actionNames[s]).map(next=><button key={next} onClick={()=>{setMessage('');setNote('');setError('');setPending({next,id:detail.id,revision:detail.revision})}}>{actionNames[next]}</button>)}</div>}
    <h2>Decision history</h2><ol>{detail.history.map(h=><li key={h.revision}><strong>{labels[h.to]}</strong> · {h.actor} · {new Date(h.at).toLocaleString()} {h.message}{h.note&&<p>Private note · {h.note}</p>}</li>)}</ol></>:
    <><h2>Brand access requests</h2><p>{queue.pending} pending · {queue.completed} completed</p><div className={styles.grid}><label>Search requests<input type="search" placeholder="Applicant or organization" value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}}/></label><label>Status<select value={filter} onChange={e=>{setFilter(e.target.value as Status|'');setPage(1)}}><option value="">All statuses</option>{statuses.map(s=><option key={s} value={s}>{labels[s]}</option>)}</select></label></div>
    {queue.rows.map(row=><article className={styles.row} key={row.id}><div><strong>{row.business}</strong><small>{row.name} · {labels[row.status]}</small></div><button className={styles.quiet} aria-label={'Review '+row.business} onClick={()=>open(row.id)}>Review</button></article>)}
    {!queue.total&&<p role="status">No requests match this view.</p>}<div className={styles.actions}><button className={styles.quiet} disabled={queue.page<=1} onClick={()=>setPage(queue.page-1)}>Previous</button>Page {queue.page} of {queue.pages}<button className={styles.quiet} disabled={queue.page>=queue.pages} onClick={()=>setPage(queue.page+1)}>Next</button></div></>}
  </section>
}
