'use client'

import { releaseScope, isReleasedWorkspacePage } from '@/lib/release-scope'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { ContentItem } from '@/lib/ccb-data'
import { capabilityIssue, chars, compositionIssue, countHashtags, formats, isFormat, metaPolicy, studioAccounts, textIssue, titleLimit, type Composition, type Format, type Source } from '@/lib/content-studio/contracts'
import { DemoProvider, MemoryMedia } from '@/lib/content-studio/demo'
import { confirmReview, faultMessage, prepareReview, Publisher, type Activity, type Review, type Step } from '@/lib/content-studio/publisher'
import { deleteDraft, forAccount, linkedPerformance, maxRows, saveDraft, type Draft, type StudioState } from '@/lib/content-studio/storage'
import type { ContentAnalysis } from '@/lib/content-intelligence/engine'
import { EmptyState, Footnote, Section } from './insight-kit'
import { MediaPicker, StudioPreview, useStudioMedia } from './studio-media'
import s from './content-studio.module.css'

export const studioPages = ['Content Studio', 'Drafts', 'Published Content'] as const
const navLabels = ['Create', 'Drafts', 'Published content']
const [primary] = studioAccounts
const mediaNotice = 'Your caption can be saved as a draft. Select your media again when you return.'
const memory = new MemoryMedia()
const publisher = releaseScope.instagramPublishing ? new Publisher(new DemoProvider(memory), memory) : null

const progress: Partial<Record<Step, readonly [string, number]>> = {
  uploading: ['Preparing your media…', 1], processing: ['Checking your media…', 2],
  ready: ['Ready to publish…', 3], publishing: ['Confirming the demo publication…', 4],
}

function resultText(record: Activity) {
  if (record.status === 'published') return 'Simulated publication confirmed. Nothing was posted to Instagram.'
  if (record.status === 'cancelled') return 'Publication cancelled. Your files were released from the publishing operation.'
  if (record.status === 'unknown') return 'The outcome is still unconfirmed. Check the result before trying this content again.'
  return record.fault ? faultMessage[record.fault] : 'The publication could not be completed.'
}
const displayDate = (stamp: string) => new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short',
}).format(new Date(stamp))

type Props = {
  page: string
  studio: StudioState
  studioStart: number
  content: readonly ContentItem[]
  onNavigate: (page: string) => void
  onChange: (change: (current: StudioState) => StudioState) => void
  onRecord: (record: Activity) => void
  saveLegacy: (id: string, update: Partial<ContentItem>) => void
  library: (onEdit: (item: ContentItem) => void, exclude: ReadonlySet<string>) => ReactNode
  analytics: Pick<ContentAnalysis, 'account' | 'provenance' | 'cohort'> | null
}

export function ContentStudio({ page, studio, studioStart, content, onNavigate, onChange, onRecord, saveLegacy, library, analytics }: Props) {
  const [accountId, setAccountId] = useState(primary.id)
  const [source, setSource] = useState<Source>(() => ({ id: crypto.randomUUID() }))
  const [format, setFormat] = useState<Format>('Photo')
  const [title, setTitle] = useState('')
  const [caption, setCaption] = useState('')
  const [shareToFeed, setShareToFeed] = useState(true)
  const [review, setReview] = useState<Review | null>(null)
  const [step, setStep] = useState<Step>('draft')
  const [message, setMessage] = useState('')
  const [issue, setIssue] = useState('')
  const [result, setResult] = useState<Activity | null>(null)
  const [checkingResult, setCheckingResult] = useState(false)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const active = useRef<AbortController>(null)
  const focusReview = useRef<HTMLDivElement>(null)
  const createIntent = useRef(studioStart)
  const files = useStudioMedia()

  const account = studioAccounts.find(item => item.id === accountId) ?? null
  const scoped = forAccount(studio, accountId)
  const draft = scoped.drafts.find(row => row.id === source.id)
  const legacy = source.legacy && accountId === primary.id ? content.find(item => item.id === source.id) : undefined
  const pending = releaseScope.instagramPublishing ? scoped.history.find(row => row.source.id === source.id && row.status === 'unknown') : undefined
  const sent = releaseScope.instagramPublishing && scoped.history.some(row => row.source.id === source.id && row.status === 'published')
  const progressState = progress[step]
  const isBusy = Boolean(progressState)
  const compose = page === 'Content Studio'
  const approvalIssue = releaseScope.instagramPublishing && legacy?.applicationId && legacy.approvalStatus !== 'Approved' ? 'This campaign deliverable needs brand approval before it can be published.' : null
  const accountIssue = releaseScope.instagramPublishing ? capabilityIssue(account, format) : null
  const current: Composition = {
    title: title.trim(), caption: format === 'Story' ? '' : caption.trim(), format, shareToFeed: format === 'Reel' && shareToFeed,
    media: files.media.map(item => item.media), cover: files.cover?.media,
  }

  function clearFeedback() {
    setIssue('')
    setMessage('')
    setResult(null)
  }
  function reset(item?: Draft | ContentItem) {
    files.clear()
    clearFeedback()
    setReview(null)
    setStep('draft')
    setDeleteId(null)
    setSource(item ? { id: item.id, ...(!('accountId' in item) ? { legacy: true as const } : {}) } : { id: crypto.randomUUID() })
    setTitle(item?.title ?? '')
    setCaption(item?.caption ?? '')
    setFormat(isFormat(item?.format) ? item.format : item?.format === 'Video' ? 'Reel' : 'Photo')
    setShareToFeed((item && ('accountId' in item ? item.shareToFeed : item.studioShareToFeed)) ?? true)
  }

  useEffect(() => () => active.current?.abort(), [])
  useEffect(() => {
    if (studioStart !== createIntent.current && !active.current) {
      reset()
      createIntent.current = studioStart
    }
  })
  useEffect(() => {
    if (review) focusReview.current?.focus()
  }, [review])
  useEffect(() => {
    if (!compose && !isBusy && !active.current) {
      files.clear()
      setReview(null)
      setIssue('')
    }
  }, [compose, isBusy])

  function save() {
    if (!account || active.current || sent || pending) return
    const error = textIssue(current.title, current.caption, format)
    if (error) { setIssue(error); return }
    if (legacy) saveLegacy(legacy.id, { title: current.title, caption: current.caption, format, studioShareToFeed: current.shareToFeed })
    else {
      const updatedAt = new Date().toISOString()
      onChange(state => saveDraft(state, { id: source.id, accountId, format, title: current.title, caption: current.caption, shareToFeed: current.shareToFeed,
        status: 'draft', createdAt: draft?.createdAt ?? updatedAt, updatedAt }))
    }
    setIssue('')
    setMessage('Draft saved in this browser.')
  }

  function beginReview() {
    if (!publisher || active.current || files.checking || pending || sent) return
    const error = approvalIssue ?? compositionIssue(account, current)
    if (error || !account) { setIssue(error ?? 'Select an Instagram account.'); return }
    if (scoped.history.filter(row => row.status === 'unknown').length >= maxRows) {
      setIssue('Check pending publication results before starting another publication.')
      return
    }
    clearFeedback()
    setReview(prepareReview(crypto.randomUUID(), account, source, current))
    setStep('confirmation')
  }

  async function publish() {
    if (!publisher || !review || !account || active.current || pending || sent ||
        review.account.id !== account.id || approvalIssue || files.fileIssue || files.checking) return

    const controller = new AbortController()
    active.current = controller
    const data = new Map([...files.media, ...(files.cover ? [files.cover] : [])].map(item => [item.media.id, item.file]))
    try {
      const confirmed = confirmReview(review, account.id, review.id)
      const record = await publisher.start(confirmed, data, controller.signal, setStep, onRecord)
      setReview(null)
      setResult(record)
      if (record.status === 'published' || record.status === 'cancelled' || record.status === 'unknown') files.clear()
    } catch {
      setReview(null)
      setStep('draft')
      setIssue('This publication could not start. Review your content and try again.')
    } finally {
      if (active.current === controller) active.current = null
    }
  }

  async function checkResult(record: Activity) {
    if (!publisher || active.current || record.accountId !== accountId) return
    const controller = new AbortController()
    active.current = controller
    setCheckingResult(true)
    setMessage('')
    try {
      const checked = await publisher.reconcile(record, controller.signal)
      if (!controller.signal.aborted) {
        if (checked.status !== 'unknown') onRecord(checked)
        setResult(checked)
        setMessage(checked.status === 'unknown' ? 'This browser still cannot verify that result. No new publication was attempted.' : resultText(checked))
      }
    } finally {
      active.current = null
      setCheckingResult(false)
    }
  }

  const open = (item: Draft | ContentItem) => {
    if (active.current) return
    reset(item)
    setMessage(releaseScope.instagramPublishing ? 'Draft opened. Select your media again to publish.' : 'Draft opened.')
    onNavigate('Content Studio')
  }
  const reviewed = review?.composition
  const checking = files.checking || checkingResult
  const excluded = new Set((releaseScope.instagramPublishing ? scoped.history : []).filter(record => record.source.legacy && record.status === 'published').map(record => record.source.id))
  return <div className={s.studio}>
    <header className="page-title-row"><div>
      <div className="breadcrumb">Creator workspace / Content</div>
      <h1 className="page-title">Content Studio</h1>
      <p className="page-subtitle">{releaseScope.instagramPublishing ? 'Create, preview and publish your content.' : 'Plan content, preview media and save drafts.'}</p>
    </div>{releaseScope.instagramPublishing && <span className={s.demo}><ShieldCheck size={15} /> Demo publishing</span>}</header>
    <div className={'segmented ' + s.tabs} role="group" aria-label="Content Studio sections">
      {studioPages.map((section, index) => isReleasedWorkspacePage(section) && <button key={section} type="button" className={section === page ? 'selected' : ''} aria-pressed={section === page}
        disabled={isBusy || checkingResult} onClick={() => onNavigate(section)}>{navLabels[index]}</button>)}
    </div>
    <Section id="studio-account" title="Target account" subtitle={releaseScope.instagramPublishing ? 'This studio simulates publishing. Nothing is sent to Instagram.' : 'Choose an account for this draft.'}>
      <label className={'form-field ' + s.account}><span className="sr-only">Target Instagram account</span>
        <select className="form-control" value={accountId} disabled={isBusy || checkingResult || Boolean(review)} onChange={event => { reset(); setAccountId(event.target.value) }}>
          <option value="">Select an account</option>
          {studioAccounts.map(item => <option key={item.id} value={item.id}>{item.handle}</option>)}
        </select>
      </label>
      {releaseScope.instagramPublishing && account?.kind === 'creator' && <p className={s.note}>Story preview and publishing are available on the example business account.</p>}
    </Section>
    {message && <p role="status" className={s.note}>{message}</p>}
    {compose && <>
      <div className={s.grid}>
        {!reviewed ? <Section id="studio-compose" title={draft || legacy ? 'Edit draft' : 'Create content'}
          subtitle={mediaNotice}
          actions={(source.legacy || draft || sent || pending) && <Button type="button" size="sm" variant="outline" disabled={isBusy} onClick={() => reset()}>New draft</Button>}>
          <div className={s.fields}>
            <fieldset disabled={!account || sent || Boolean(pending)}>
              <label className="form-field"><span>Draft name</span><input className="form-control" value={title} maxLength={titleLimit * 2} onChange={event => setTitle(event.target.value)} /></label>
              <label className="form-field"><span>Content type</span><select className="form-control" value={format} onChange={event => {
                if (!isFormat(event.target.value)) return
                setFormat(event.target.value); files.clear(); clearFeedback()
              }}>
                {formats.map(type => <option key={type} disabled={Boolean(releaseScope.instagramPublishing && account && capabilityIssue(account, type))}>{type}</option>)}
              </select></label>
              <MediaPicker format={format} control={files} disabled={Boolean(accountIssue)} />
              {format !== 'Story' && <label className="form-field"><span>Caption</span>
                <textarea className="form-control" value={caption} maxLength={metaPolicy.caption * 2} onChange={event => setCaption(event.target.value)} placeholder="Write a caption and add hashtags." />
                <small className="field-hint">{chars(caption).toLocaleString('en-IN')} / 2,200 characters · {countHashtags(caption)} / 30 hashtags</small>
              </label>}
              {releaseScope.instagramPublishing && format === 'Reel' && <label className={s.toggle}><input type="checkbox" checked={shareToFeed} onChange={event => setShareToFeed(event.target.checked)} /> Share Reel to feed</label>}
            </fieldset>
            {(issue || accountIssue || approvalIssue) && <p className={s.issue} role="alert">{issue || accountIssue || approvalIssue}</p>}
            <div className={s.actions}>
              <Button type="button" variant="outline" disabled={!account || sent || Boolean(pending)} onClick={save}>Save draft</Button>
              {releaseScope.instagramPublishing && <Button type="button" className={s.primary} disabled={!account || sent || Boolean(pending) || checking || Boolean(files.fileIssue) || Boolean(accountIssue) || Boolean(approvalIssue)} onClick={beginReview}>{result?.status === 'failed' || result?.status === 'expired' ? 'Review again' : 'Review and publish'}</Button>}
            </div>
          </div>
        </Section> : <Section id="studio-review" title="Review publication" subtitle="Confirm where this demo publication will appear.">
          <div ref={focusReview} tabIndex={-1} className={s.fields}>
            <div><strong>{review.account.handle}</strong><p className={s.reviewMeta}>{reviewed.format} · {reviewed.title} · {reviewed.media.length} {reviewed.media.length === 1 ? 'file' : 'files'}</p></div>
            <div><strong>Caption</strong><p className={s.caption}>{reviewed.caption || 'No caption'}</p></div>
            {reviewed.format === 'Reel' && <p className={s.reviewMeta}>{reviewed.shareToFeed ? 'Share to feed' : 'Reels tab only'} · {reviewed.cover ? 'Custom cover selected' : 'Default cover'}</p>}
            <span className={s.demo}><Check size={14} /> Files and settings checked for the demo</span>
            {progressState && <div className={s.progress} role="status"><p>{progressState[0]}</p><progress className={s.progressBar} value={progressState[1]} max={4} aria-label="Demo publishing progress" /></div>}
            <div className={s.actions}>
              {isBusy ? <Button type="button" variant="outline" disabled={step === 'publishing' || active.current?.signal.aborted} onClick={() => active.current?.abort()}>Cancel publication</Button> : <>
                <Button type="button" variant="outline" onClick={() => { setReview(null); setStep('draft') }}>Back to editing</Button>
                <Button type="button" className={s.primary} aria-label={'Confirm simulated publication for ' + review.account.handle} onClick={publish}>Confirm demo publication</Button>
              </>}
            </div>
          </div>
        </Section>}
        <StudioPreview format={format} control={files} locked={Boolean(review || pending || sent || !account)} reviewing={Boolean(review)} />
      </div>
      {result && <Section id="studio-result" title={result.status === 'published' ? 'Published in the demo' : 'Publication update'}>
        <p role="status" className={s.note}>{resultText(result)}</p>
        <div className={s.actions}>
          {result.status === 'published' && <Button type="button" variant="outline" size="sm" onClick={() => onNavigate('Published Content')}>View published content</Button>}
          {result.status === 'unknown' && <Button type="button" variant="outline" size="sm" disabled={checkingResult} onClick={() => void checkResult(result)}>Check publication result</Button>}
        </div>
      </Section>}
      {!result && pending && <Section id="studio-pending" title="Publication confirmation pending"><p className={s.note}>{resultText(pending)}</p>
        <Button type="button" variant="outline" size="sm" disabled={checkingResult} onClick={() => void checkResult(pending)}>Check publication result</Button></Section>}
    </>}
    {page === 'Drafts' && <Section id="studio-drafts" title="Saved drafts" subtitle={mediaNotice}>
      {!scoped.drafts.length
        ? <EmptyState title="No saved studio drafts" body="Open Create to start a draft." compact />
        : <div className={s.records}>{scoped.drafts.map(item => {
          const awaitingResult = releaseScope.instagramPublishing && scoped.history.some(record => record.source.id === item.id && record.status === 'unknown')
          return <article className={s.record} key={item.id}><div><h3>{item.title}</h3><p>{item.format} · Updated {displayDate(item.updatedAt)}</p>
            {awaitingResult && <p>Publication confirmation pending</p>}
          </div><div className={s.actions}>
            {deleteId === item.id ? <>
              <Button size="sm" variant="outline" onClick={() => setDeleteId(null)}>Keep draft</Button>
              <Button size="sm" className={s.primary} onClick={() => { onChange(state => deleteDraft(state, accountId, item.id)); setDeleteId(null) }}>Confirm delete</Button>
            </> : <>
              <Button size="sm" variant="outline" onClick={() => open(item)}>Open draft</Button>
              <Button size="sm" variant="ghost" onClick={() => setDeleteId(item.id)}>Delete draft</Button>
            </>}
          </div></article>
        })}</div>}
    </Section>}
    {releaseScope.instagramPublishing && page === 'Published Content' && <Section id="studio-history" title="Publishing history" subtitle="Demo publications and recent attempts for this account.">
      {!scoped.history.length ? <EmptyState title="No publishing history" body="Confirmed demo publications will appear here." compact />
        : <div className={s.records}>{scoped.history.map(record => {
          const matched = linkedPerformance(record, analytics)
          return <article className={s.record} key={record.id}><div><h3>{record.title}</h3>
            <p>{record.format} · {record.publishedAt ? 'Published in demo ' + displayDate(record.publishedAt) : displayDate(record.updatedAt)}</p>
            <p>{resultText(record)}</p>{record.caption && <div className={s.caption}>{record.caption}</div>}
            {record.status === 'published' && (matched
              ? <Button size="sm" variant="outline" onClick={() => onNavigate('Content Analytics')}>Open content analytics</Button>
              : <p className={s.note}>Performance information is not available for this publication.</p>)}
          </div>{record.status === 'unknown' && !isBusy && <Button size="sm" variant="outline" disabled={checkingResult} onClick={() => void checkResult(record)}>Check publication result</Button>}</article>
        })}</div>}
    </Section>}
    {accountId === primary.id && library(open, excluded)}
    <Footnote>Selected media stays in this browser session and is cleared when you leave. {releaseScope.instagramPublishing ? 'Drafts and publication history store text and status details only.' : 'Drafts store text and status details only.'}</Footnote>
  </div>
}
