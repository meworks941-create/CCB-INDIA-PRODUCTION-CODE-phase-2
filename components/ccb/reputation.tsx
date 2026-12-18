'use client'

import { createContext, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Star } from 'lucide-react'
import type { Actor } from '@/lib/connections/model'
import { authorizedReviews, subscribeReviews, type ProfileReputation } from '@/lib/reputation/local'
import { reviewPolicy, validFeedback, type Party } from '@/lib/reputation/model'
import { ReportButton } from './reporting'
import styles from './reputation.module.css'

type Source = ReturnType<typeof authorizedReviews>
type View = ReturnType<Source['read']>
const ReviewContext = createContext<{ source: Source; view: View | null; owner: Party } | null>(null)
const displayDate = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' })
const average = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export function ReviewProvider({ actor, children }: { actor?: Actor; children: ReactNode }) {
  const [version, refresh] = useState(0)
  const actorKey = actor ? JSON.stringify(actor) : ''
  const source = useMemo(() => actorKey ? authorizedReviews(JSON.parse(actorKey)) : null, [actorKey])
  useEffect(() => {
    if (!source) return
    const update = () => refresh(value => value + 1)
    const unsubscribe = subscribeReviews(update)
    const process = () => { void source.release().catch(() => {}) }
    const interval = window.setInterval(process, 30_000)
    process()
    window.addEventListener('pageshow', process)
    window.addEventListener('focus', process)
    return () => { unsubscribe(); clearInterval(interval); window.removeEventListener('pageshow', process); window.removeEventListener('focus', process) }
  }, [source])
  const view = useMemo(() => {
    try { return source?.read() ?? null } catch { return null }
  }, [source, version])
  return <ReviewContext.Provider value={source && actor ? { source, view, owner: { side: actor.side, id: actor.participant } } : null}>
    {children}
  </ReviewContext.Provider>
}

export function ReviewCollaboration({ id }: { id: string }) {
  const context = useContext(ReviewContext)
  const eligibility = context?.view?.collaboration(id)
  if (!context || !eligibility) return null
  if (eligibility.own) return <section className={styles.box} aria-label="Your collaboration review">
    <h3>{eligibility.own.publishedAt === null ? 'Review submitted · Pending publication' : 'Review published'}</h3>
    <p>{eligibility.own.rating} of 5 stars</p><p className={styles.text}>{eligibility.own.text}</p>
  </section>
  return <ReviewForm key={id} id={id} target={eligibility.target} source={context.source} />
}

export function ReviewForm({ id, target, source }: { id: string; target: string; source: {submit:(id:string,feedback:{rating:number;text:string;operation:string})=>Promise<unknown>} }) {
  const [opened, open] = useState(false)
  const [rating, setRating] = useState(0)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const operation = useRef<{ rating: number; text: string; operation: string } | null>(null)
  const busy = useRef(false)
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy.current || !validFeedback({ rating, text })) return
    const command = operation.current?.rating === rating && operation.current.text === text
      ? operation.current : { rating, text, operation: crypto.randomUUID() }
    operation.current = command
    busy.current = true
    setSaving(true)
    setError('')
    try { await source.submit(id, command) }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Review could not be saved.') }
    finally { setSaving(false); busy.current = false }
  }
  if (!opened) return <button type="button" className="small-button primary" onClick={() => open(true)}>Leave a review</button>
  return <form className={styles.box} aria-label="Collaboration review" onSubmit={submit}>
    <h3>Review {target}</h3>
    <fieldset className={styles.stars}><legend>Overall rating</legend>
      {[1,2,3,4,5].map(value => <label key={value} data-filled={value <= rating}>
        <input type="radio" name="rating" value={value} checked={rating === value} onChange={() => setRating(value)} />
        <Star aria-hidden="true" size={21} /><span className="sr-only">{value} {value === 1 ? 'star' : 'stars'}</span>
      </label>)}
    </fieldset>
    <label className={styles.field}>Written feedback<textarea rows={4} value={text} onChange={event => setText(event.target.value)} /></label>
    <p>{text.length.toLocaleString('en-IN')} / {reviewPolicy.maxText.toLocaleString('en-IN')} characters</p>
    <p>Reviews stay confidential until both sides submit or 14 days have passed since completion. Submitted feedback is final in this demo.</p>
    {error && <p role="alert">{error}</p>}
    <button type="submit" className="small-button primary" disabled={saving || !validFeedback({ rating, text })}>{saving ? 'Submitting…' : 'Submit review'}</button>
  </form>
}

function Pages({ page, pages, change }: { page: number; pages: number; change: (page: number) => void }) {
  if (pages <= 1) return null
  return <nav aria-label="Review pages" className={styles.pages}>
    <button type="button" className="small-button" disabled={page === 1} onClick={() => change(page - 1)}>Previous</button>
    <span>{page} / {pages}</span>
    <button type="button" className="small-button" disabled={page === pages} onClick={() => change(page + 1)}>Next</button>
  </nav>
}

export function ReputationSection({ party, compact = false }: { party: Party; compact?: boolean }) {
  const context = useContext(ReviewContext)
  const [page, setPage] = useState(1)
  const result = context?.view?.profile(party, compact ? undefined : page)
  if (context && !context.view && !compact) return <p role="status">Reputation temporarily unavailable.</p>
  if (!result) return null
  const { summary } = result
  if (compact) return summary.count ? <span className={styles.rating}>{average.format(summary.average!)} ★ · {summary.count} verified {summary.count === 1 ? 'review' : 'reviews'}</span> : null
  return <ReputationDisplay value={result} changePage={setPage} reporting />
}

export function ReputationDisplay({ value, changePage, reporting = false }: {
  value: ProfileReputation | null; changePage: (page: number) => void; reporting?: boolean
}) {
  if (!value) return <p role="status">Reputation temporarily unavailable.</p>
  const { summary, history } = value
  return <section className={styles.box} aria-label="Professional reputation">
    <h3>Professional reputation</h3>
    {summary.average === null ? <p>No verified reviews yet.</p> : <>
      <p className={styles.rating}><strong>{average.format(summary.average)} / 5</strong> · {summary.count} verified {summary.count === 1 ? 'review' : 'reviews'}</p>
      <p>{summary.count < 5 ? 'Limited review history' : 'Established review history'}</p>
      <ul className={styles.distribution}>
        {[5,4,3,2,1].map(value => <li key={value}><span>{value} ★</span>
          <progress aria-label={value + '-star share'} value={summary.percentages[value - 1]} max={100} />
          <span>{summary.distribution[value - 1]}</span></li>)}
      </ul>
      {history && <>
        <h4>Published reviews</h4>
        {!history.rows.length && <p>No review details available.</p>}
        {history.rows.map(review => <article key={review.id} className={styles.review}>
          <strong>{review.authorName} · {review.rating} / 5</strong>
          <small>Verified collaboration · <time dateTime={new Date(review.publishedAt).toISOString()}>{displayDate.format(review.publishedAt)}</time></small>
          <p className={styles.text}>{review.text}</p>{reporting && <ReportButton target={{ kind:'review', review:review.id }} label="Report review" />}
        </article>)}
        <Pages page={history.page} pages={history.pages} change={changePage} />
      </>}
    </>}
  </section>
}

export function ReviewActivity() {
  const context = useContext(ReviewContext)
  const [page, setPage] = useState(1)
  if (!context?.view) return <p role="status">Review information is unavailable.</p>
  const activity = context.view.submitted(page)
  return <section className="panel" aria-label="Review activity">
    <ReputationSection party={context.owner} />
    <section className={styles.box} aria-label="Submitted reviews"><h3>Your submitted reviews</h3>
      {!activity.rows.length && <p>Completed collaborations with verified agreements can be reviewed from Collaborations.</p>}
      {activity.rows.map(row => <article key={row.id} className={styles.review}><strong>{row.target} · {row.rating} / 5</strong>
        <small>{row.publishedAt === null ? 'Pending publication' : 'Published ' + displayDate.format(row.publishedAt)}</small>
        <p className={styles.text}>{row.text}</p>
      </article>)}
      <Pages page={activity.page} pages={activity.pages} change={setPage} />
    </section>
  </section>
}
