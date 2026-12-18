'use client'
import {partyFor} from '@/lib/connections/local'

import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, MessageCircle, Send } from 'lucide-react'
import { LocalMessaging, subscribeMessages } from '@/lib/messaging/local'
import { inboxPage, type MessageView, type Summary } from '@/lib/messaging/model'
import { messageParts, messageTextLimit, validText } from '@/lib/messaging/content'
import type { Actor } from '@/lib/connections/model'
import type { PortfolioProjection } from '@/lib/portfolio-projection'
import { ConnectionActions, NetworkContext } from './connections'
import { ConversationReport, ReportButton } from './reporting'
import { ReputationSection } from './reputation'
import { SafePortfolio } from './safe-portfolio'
import styles from './messaging.module.css'

const unavailable = 'This conversation is unavailable.'
const clock = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' })
const calendar = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' })

export function Messaging({ selected, onSelect, portfolio }: {
  selected: string
  onSelect: (id: string) => void
  portfolio: PortfolioProjection | null
}) {
  const network = useContext(NetworkContext)
  if (!network) return <section className="panel" role="status">Messages are unavailable for this account.</section>
  return <Inbox key={JSON.stringify(network.actor)} actor={network.actor} selected={selected}
    onSelect={onSelect} portfolio={portfolio} />
}

function Inbox({ actor, selected, onSelect, portfolio }: {
  actor: Actor
  selected: string
  onSelect: (id: string) => void
  portfolio: PortfolioProjection | null
}) {
  const source = useMemo(() => new LocalMessaging(actor), [actor.user, actor.side, actor.participant])
  const [revision, refresh] = useState(0)
  const [query, setQuery] = useState('')
  const [unreadOnly, filterUnread] = useState(false)
  const [page, setPage] = useState(1)
  const inboxHeading = useRef<HTMLHeadingElement>(null)
  useEffect(() => subscribeMessages(() => refresh(value => value + 1)), [])

  const { rows, summary, error } = useMemo(() => {
    try {
      const rows = source.inbox(portfolio?.name)
      let summary: Summary | undefined
      try { if (selected) summary = source.open(selected, portfolio?.name) }
      catch { /* A direct selection may have become unavailable. */ }
      return { rows, summary, error: false }
    } catch { return { rows: [], summary: undefined, error: true } }
  }, [source, selected, portfolio?.name, revision])
  const result = useMemo(() => inboxPage(rows, query, unreadOnly, page), [rows, query, unreadOnly, page])
  function back() {
    onSelect('')
    requestAnimationFrame(() => inboxHeading.current?.focus())
  }

  return <section className={styles.workspace} aria-label="Private messaging" data-conversation-open={!!selected}>
    <aside className={styles.inbox} aria-label="Inbox">
      <h1 ref={inboxHeading} tabIndex={-1}>Messages</h1>
      <label className={styles.search}>Search by participant<input type="search" value={query} maxLength={120}
        onChange={event => { setQuery(event.target.value); setPage(1) }} /></label>
      <label className={styles.filter}><input type="checkbox" checked={unreadOnly}
        onChange={event => { filterUnread(event.target.checked); setPage(1) }} /> Unread only</label>
      <div className={styles.list}>
        {result.rows.map(row => <button key={row.id} className={styles.row} aria-current={selected === row.id ? 'true' : undefined}
          onClick={() => onSelect(row.id)}>
          <span className={styles.avatar} aria-hidden="true">{row.name.slice(0, 2).toUpperCase()}</span>
          <span className={styles.summary}><strong>{row.name}</strong><span>{row.preview}</span>
            {row.status === 'read-only' && <small>Read-only</small>}</span>
          <span className={styles.indicators}><time dateTime={row.latestAt}>{calendar.format(new Date(row.latestAt))}</time>
            {row.unread > 0 && <span className={styles.unread}>{row.unread}<span className="sr-only"> unread</span></span>}</span>
        </button>)}
        {!result.rows.length && <p role="status">{error ? 'Inbox unavailable.' : query || unreadOnly ? 'No conversations match.' : 'No conversations yet. Open an accepted connection to start a message.'}</p>}
      </div>
      {result.pages > 1 && <nav aria-label="Inbox pages" className={styles.pages}>
        <button className="small-button" disabled={result.page === 1} onClick={() => setPage(result.page - 1)}>Previous</button>
        <span>{result.page} / {result.pages}</span>
        <button className="small-button" disabled={result.page === result.pages} onClick={() => setPage(result.page + 1)}>Next</button>
      </nav>}
    </aside>
    {summary ? <Thread key={summary.id} source={source} summary={summary} viewerSide={actor.side} revision={revision} onBack={back}
      portfolio={actor.side === 'brand' && summary.target === 'creator-owner' ? portfolio : null} />
      : <div className={styles.empty}>
        {selected && <button className="small-button" onClick={back}><ArrowLeft size={14} /> Inbox</button>}
        <MessageCircle aria-hidden="true" size={28} />
        <p role="status">{selected ? unavailable : 'Choose a conversation to see your messages.'}</p>
      </div>}
  </section>
}

function Thread({ source, summary, viewerSide, revision, onBack, portfolio }: {
  source: LocalMessaging
  summary: Summary
  viewerSide: Actor['side']
  revision: number
  onBack: () => void
  portfolio: PortfolioProjection | null
}) {
  const [page, setPage] = useState<{ messages: MessageView[]; before?: number }>()
  const [historyError, setHistoryError] = useState('')
  const [profileOpen, showProfile] = useState(false)
  const history = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const scroll = useRef<{ height: number; top: number } | 'end' | null>('end')
  const reading = useRef(0)
  const latest = page?.messages.at(-1)?.sequence
  const readLatest = () => {
    const box = history.current
    if (latest && latest > reading.current && summary.unread && box && document.visibilityState === 'visible' &&
        box.scrollHeight - box.scrollTop - box.clientHeight < 48) {
      reading.current = latest
      void source.markRead(summary.id, latest).catch(() => { if (reading.current === latest) reading.current = 0 })
    }
  }

  useEffect(() => { heading.current?.focus() }, [])
  useEffect(() => {
    try {
      const recent = source.history(summary.id)
      const box = history.current
      const follow = !box || box.scrollHeight - box.scrollTop - box.clientHeight < 72
      if (follow && scroll.current === null) scroll.current = 'end'
      setPage(current => {
        if (!current?.messages.length || !recent.messages.length) return recent
        const firstRecent = recent.messages[0].sequence
        if (firstRecent > current.messages.at(-1)!.sequence + 1) return recent
        const older = current.messages.filter(message => message.sequence < firstRecent)
        return { messages: [...older, ...recent.messages], before: older.length ? current.before : recent.before }
      })
      setHistoryError('')
    } catch {
      setPage(undefined)
      setHistoryError(unavailable)
    }
  }, [source, summary.id, revision])
  useLayoutEffect(() => {
    const box = history.current
    if (!box || !page || !scroll.current) return
    box.scrollTop = scroll.current === 'end' ? box.scrollHeight : scroll.current.top + box.scrollHeight - scroll.current.height
    scroll.current = null
  }, [page])

  useEffect(() => {
    if (!latest || !summary.unread) return
    readLatest()
    document.addEventListener('visibilitychange', readLatest)
    return () => document.removeEventListener('visibilitychange', readLatest)
  }, [source, summary.id, latest, summary.unread])

  function earlier() {
    if (!page?.before || !history.current) return
    try {
      const older = source.history(summary.id, page.before)
      scroll.current = { height: history.current.scrollHeight, top: history.current.scrollTop }
      setPage({ messages: [...older.messages, ...page.messages], before: older.before })
      setHistoryError('')
    } catch { setHistoryError('Earlier messages are unavailable.') }
  }

  return <article className={styles.thread} aria-label="Conversation">
    <header className={styles.header}>
      <button className="small-button" onClick={onBack}><ArrowLeft size={14} /> Inbox</button>
      <div><h2 ref={heading} tabIndex={-1}>{summary.name}</h2><span>{summary.status === 'active' ? 'Connected' : 'Read-only conversation'}</span></div>
      <button className="small-button" aria-expanded={profileOpen} onClick={() => showProfile(value => !value)}>Profile</button>
    </header>
    {profileOpen && <section className={styles.profile} aria-label="Participant profile">
      {portfolio ? <SafePortfolio value={portfolio} /> : <h3>{summary.name}</h3>}
      <ReputationSection party={{ ...partyFor(summary.target) }} />
      <ConnectionActions id={summary.target} hideMessaging />
      <ConversationReport conversation={summary.id} />
    </section>}
    <div ref={history} onScroll={readLatest} className={styles.history} tabIndex={0} aria-label="Message history">
      {page?.before && <button className="small-button" onClick={earlier}>Load earlier messages</button>}
      {historyError && <p role="status">{historyError}</p>}
      {!page && !historyError && <p role="status">Loading history…</p>}
      {page?.messages.length === 0 && <p>Start the conversation with a message.</p>}
      {page?.messages.map((message, index) => {
        const date = calendar.format(new Date(message.createdAt))
        const prior = page.messages[index - 1]
        return <div key={message.id} data-sequence={message.sequence}>
          {(!prior || calendar.format(new Date(prior.createdAt)) !== date) && <p className={styles.date}>{date}</p>}
          <div className={styles.bubble} data-own={message.own}>
            <span className="sr-only">{message.own ? 'Sent' : 'Received'}</span>
            <p>{messageParts(message.text).map((part, partIndex) => part.href
              ? <a key={partIndex} href={part.href} target="_blank" rel="noopener noreferrer">{part.text}</a>
              : part.text)}</p>
            <time dateTime={message.createdAt}>{clock.format(new Date(message.createdAt))}</time>
            {!message.own && <ReportButton target={{ kind:'message', conversation:summary.id, message:message.id }} label="Report message" />}
          </div>
        </div>
      })}
    </div>
    <Composer source={source} summary={summary} beforeSend={() => { scroll.current = 'end' }} />
  </article>
}

function Composer({ source, summary, beforeSend }: { source: LocalMessaging; summary: Summary; beforeSend: () => void }) {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const sendingRef = useRef(false)
  const retry = useRef<{ text: string; operation: string } | null>(null)
  const active = summary.status === 'active'
  async function send(event: FormEvent) {
    event.preventDefault()
    if (!active || !validText(text) || sendingRef.current) return
    const command = retry.current?.text === text ? retry.current : { text, operation: crypto.randomUUID() }
    retry.current = command
    sendingRef.current = true
    setSending(true)
    setError('')
    try {
      beforeSend()
      await source.send(summary.id, { ...command, connectionRevision: summary.connectionRevision })
      retry.current = null
      setText(current => current === command.text ? '' : current)
    } catch {
      setError('Message could not be saved. You can retry while messaging is available.')
    } finally {
      setSending(false)
      sendingRef.current = false
    }
  }
  return <form onSubmit={send} className={styles.composer} aria-label="Message composer">
    {!active && <p role="status">New messages are unavailable. Your previous messages are read-only.</p>}
    <label htmlFor="e03-message">Message</label>
    <textarea id="e03-message" value={text} disabled={!active} rows={2} aria-describedby="e03-compose-hint"
      onChange={event => { setText(event.target.value); setError('') }}
      onKeyDown={event => {
        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && !window.matchMedia('(pointer: coarse)').matches) {
          event.preventDefault()
          event.currentTarget.form?.requestSubmit()
        }
      }} />
    <div className={styles.sendRow}>
      <p id="e03-compose-hint">{text.length > messageTextLimit ? 'Use 4,000 characters or fewer.' : <span className={styles.keyboard}>Enter to send · Shift+Enter for a new line</span>}</p>
      <button className="small-button primary" disabled={!active || sending || !validText(text)} type="submit">
        <Send size={15} aria-hidden="true" /> {sending ? 'Saving…' : error ? 'Retry' : 'Send'}
      </button>
    </div>
    {error && <p role="alert">{error}</p>}
  </form>
}
