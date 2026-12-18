import { compositionIssue, idPattern, metaPolicy, remainingQuota, type Account, type Composition, type Media, type Quota, type Source } from './contracts.ts'

export type Step = 'draft' | 'validated' | 'confirmation' | 'uploading' | 'processing' | 'ready' | 'publishing' | 'published' | 'failed' | 'cancelled' | 'expired' | 'unknown'
const transitions: Readonly<Record<Step, readonly Step[]>> = {
  draft: ['validated'], validated: ['confirmation'], confirmation: ['uploading', 'cancelled'],
  uploading: ['processing', 'failed', 'cancelled', 'expired'],
  processing: ['ready', 'failed', 'cancelled', 'expired'], ready: ['publishing', 'failed', 'cancelled', 'expired'],
  publishing: ['published', 'unknown', 'failed', 'expired'],
  published: [], failed: [], cancelled: [], expired: [], unknown: ['published', 'failed', 'expired'],
}
export function transition(from: Step, to: Step) {
  if (!transitions[from].includes(to)) throw new Error('Invalid publishing transition.')
  return to
}

export type Review = Readonly<{ id: string; account: Account; source: Source; composition: Composition; step: 'confirmation' }>
type Confirmed = Readonly<{ review: Review; confirmed: true }>
const validatedReviews = new WeakSet<Review>()
const confirmations = new WeakSet<Confirmed>()
const confirmedReviews = new WeakSet<Review>()

export function prepareReview(id: string, account: Account, source: Source, composition: Composition): Review {
  if (!idPattern.test(id) || !idPattern.test(account.id) || !idPattern.test(source.id)) throw new Error('Publishing identity is unavailable.')
  const issue = compositionIssue(account, composition)
  if (issue) throw new Error(issue)
  transition(transition('draft', 'validated'), 'confirmation')
  const review: Review = Object.freeze({
    id, account: Object.freeze({ ...account, types: Object.freeze([...account.types]) }), source: Object.freeze({ ...source }),
    composition: Object.freeze({ ...composition, media: Object.freeze(composition.media.map(media => Object.freeze({ ...media }))),
      cover: composition.cover ? Object.freeze({ ...composition.cover }) : undefined }),
    step: 'confirmation',
  })
  validatedReviews.add(review)
  return review
}

export function confirmReview(review: Review, accountId: string, operationId: string): Confirmed {
  if (!validatedReviews.has(review) || confirmedReviews.has(review) || review.account.id !== accountId || review.id !== operationId) throw new Error('Review this publication again before confirming.')
  confirmedReviews.add(review)
  const confirmed: Confirmed = Object.freeze({ confirmed: true, review })
  confirmations.add(confirmed)
  return confirmed
}

export type FaultCode = 'network' | 'throttled' | 'denied' | 'invalid' | 'unsupported' | 'quota' | 'processing' | 'rejected' | 'expired'
export class ProviderFault extends Error {
  readonly code: FaultCode
  readonly retryAfterMs?: number
  readonly definitive: boolean
  constructor(code: FaultCode, retryAfterMs?: number, definitive = false) {
    super(code)
    this.code = code
    this.retryAfterMs = retryAfterMs
    this.definitive = definitive
  }
}
export const faultMessage: Record<FaultCode, string> = {
  network: 'A temporary connection problem interrupted this attempt.',
  throttled: 'Publishing is temporarily limited. Wait before trying again.',
  denied: 'Publishing permission is unavailable. Check the account connection.',
  invalid: 'The selected media could not be accepted. Check the file and try again.',
  unsupported: 'This content type or media format is unavailable for the account.',
  quota: 'This account has used its publishing allowance. Try again when the limit resets.',
  processing: 'The media did not finish processing in time.',
  rejected: 'The media could not be processed. Check the file before starting a new review.',
  expired: 'The media expired before publication. Start a new review to try again.',
}

type Mode = 'demo' | 'live'
export type Context<OperationMode extends Mode = 'demo'> = Readonly<{ accountId: string; operationId: string; mode: OperationMode }>
export type Lease = Readonly<{ id: string; expiresAt: number }>
export type CleanupReason = 'published' | 'failed' | 'cancelled' | 'expired' | 'unknown'
export interface TemporaryMedia<OperationMode extends Mode = 'demo'> {
  stage(context: Context<OperationMode>, media: Media, file: Blob, signal: AbortSignal): Promise<Lease>
  release(context: Context<OperationMode>, leases: readonly Lease[], reason: CleanupReason): Promise<void>
  sweep(now: number): Promise<number>
}
type MediaPayload = Readonly<{ media: Media; asset: Lease; transport: 'hosted' | 'resumable' }>
export type ContainerInput =
  | Readonly<{ type: 'CAROUSEL'; children: readonly string[]; caption: string }>
  | (MediaPayload & Readonly<{ type: 'IMAGE' | 'VIDEO' | 'REELS' | 'STORIES'; child: boolean; caption?: string; cover?: Lease; shareToFeed?: boolean }>)
export type Receipt = Readonly<{ confirmed: true; at?: string; mediaId?: string; permalink?: string }>
export type ContainerStatus = { code: 'IN_PROGRESS' | 'FINISHED' | 'PUBLISHED' | 'ERROR' | 'EXPIRED' | 'UNRECOGNIZED'; receipt?: Receipt }
export interface PublishingProvider<OperationMode extends Mode = 'demo'> {
  readonly mode: OperationMode
  quota(context: Context<OperationMode>, signal: AbortSignal): Promise<Quota | null>
  create(context: Context<OperationMode>, input: ContainerInput, signal: AbortSignal): Promise<string>
  uploadVideo(context: Context<OperationMode>, container: string, asset: Lease, signal: AbortSignal): Promise<void>
  status(context: Context<OperationMode>, container: string, signal: AbortSignal): Promise<ContainerStatus>
  publish(context: Context<OperationMode>, container: string): Promise<Receipt>
}

export type RecordStatus = 'published' | 'failed' | 'cancelled' | 'expired' | 'unknown'
export type Activity = Readonly<{
  id: string; accountId: string; source: Source; mode: 'demo'; format: Composition['format']; title: string; caption: string
  status: RecordStatus; updatedAt: string; publishedAt?: string; mediaId?: string; container?: string; fault?: FaultCode
}>
const terminalStatus = { EXPIRED: 'expired', ERROR: 'rejected' } as const
const transient = (fault: ProviderFault) => fault.code === 'network' || fault.code === 'throttled'
export function retryDelay(fault: ProviderFault, attempt: number, random = Math.random, base = 250, max = 2400) {
  if (!transient(fault) || attempt >= 2) return null
  const retryAfter = fault.retryAfterMs ?? 0
  if (!Number.isFinite(retryAfter) || retryAfter > max) return null
  const backoff = Math.min(max, base * 2 ** attempt)
  return Math.max(retryAfter, Math.round(backoff * (0.75 + 0.25 * random())))
}

const defaultWait = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
  const stop = () => {
    clearTimeout(timer)
    reject(signal.reason)
  }
  const timer = setTimeout(() => { signal.removeEventListener('abort', stop); resolve() }, ms)
  signal.addEventListener('abort', stop, { once: true })
  if (signal.aborted) { signal.removeEventListener('abort', stop); stop() }
})

type Runtime = { now: () => number; wait: (ms: number, signal: AbortSignal) => Promise<void>; random: () => number }
const defaultRuntime: Runtime = { now: Date.now, wait: defaultWait, random: Math.random }
const makeContext = (accountId: string, operationId: string): Context => ({ accountId, operationId, mode: 'demo' })

export class Publisher {
  private readonly started = new Map<string, number>()
  private readonly provider: PublishingProvider
  private readonly temporary: TemporaryMedia
  private readonly runtime: Runtime

  constructor(provider: PublishingProvider, temporary: TemporaryMedia, runtime = defaultRuntime) {
    this.provider = provider
    this.temporary = temporary
    this.runtime = runtime
  }

  private async read<T>(request: () => Promise<T>, signal: AbortSignal): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      signal.throwIfAborted()
      try { return await request() }
      catch (error) {
        const delay = error instanceof ProviderFault ? retryDelay(error, attempt, this.runtime.random) : null
        if (delay === null) throw error
        await this.runtime.wait(delay, signal)
      }
    }
  }

  private async awaitReady(context: Context, container: string, signal: AbortSignal) {
    for (let poll = 0; poll < 6; poll++) {
      const { code } = await this.read(() => this.provider.status(context, container, signal), signal)
      if (code === 'FINISHED') return
      if (code === 'ERROR' || code === 'EXPIRED') throw new ProviderFault(terminalStatus[code])
      if (code !== 'IN_PROGRESS') throw new ProviderFault('rejected')
      if (poll < 5) await this.runtime.wait(350, signal)
    }
    throw new ProviderFault('processing')
  }

  async start(confirmed: Confirmed, files: ReadonlyMap<string, Blob>, signal: AbortSignal,
    onStep: (step: Step) => void, onJournal: (record: Activity) => void): Promise<Activity> {
    if (!confirmations.has(confirmed) || this.provider.mode !== 'demo') throw new Error('Review and confirm the demo publication first.')
    const { review } = confirmed
    const { id, account, composition, source } = review
    const context = makeContext(account.id, id)
    const key = context.accountId + '|' + context.operationId
    for (const [previous, expiry] of this.started) if (expiry <= this.runtime.now()) this.started.delete(previous)
    if (this.started.has(key)) throw new Error('This publication has already been started.')
    this.started.set(key, Infinity)
    confirmations.delete(confirmed)

    const { format, media, cover, title, caption, shareToFeed } = composition
    const attachments = new Map(files)
    const leases: Lease[] = []
    let step: Step = review.step
    const advance = (next: Step) => { step = transition(step, next); onStep(step) }
    const row = (status: RecordStatus, fields: Partial<Activity> = {}): Activity => ({
      id, accountId: account.id, source, format, title, caption, mode: 'demo', status, updatedAt: new Date(this.runtime.now()).toISOString(), ...fields,
    })
    const stage = async (item: Media) => {
      signal.throwIfAborted()
      const bytes = attachments.get(item.id)
      if (!bytes || bytes.size !== item.bytes || bytes.type !== item.mime) throw new ProviderFault('invalid')
      const lease = await this.temporary.stage(context, item, bytes, signal)
      leases.push(lease)
      return lease
    }
    const prepare = async (item: Media, asset: Lease, child: boolean, coverAsset?: Lease) => {
      signal.throwIfAborted()
      const transport = item.kind === 'video' ? 'resumable' : 'hosted'
      const type = child ? (item.kind === 'image' ? 'IMAGE' : 'VIDEO') : format === 'Story' ? 'STORIES' : format === 'Reel' ? 'REELS' : 'IMAGE'
      const container = await this.provider.create(context, { type, child, media: item, asset, transport,
        ...(!child && format !== 'Story' ? { caption } : {}), ...(type === 'REELS' ? { cover: coverAsset, shareToFeed } : {}) }, signal)
      if (transport === 'resumable') await this.provider.uploadVideo(context, container, asset, signal)
      return container
    }

    let result: Activity | undefined
    try {
      advance('uploading')
      await this.temporary.sweep(this.runtime.now())
      const quota = await this.read(() => this.provider.quota(context, signal), signal)
      if (quota?.mode === this.provider.mode && remainingQuota(quota) === 0) throw new ProviderFault('quota')
      const assets = []
      for (const item of media) assets.push(await stage(item))
      const coverAsset = cover ? await stage(cover) : undefined
      const ids = []
      for (const [index, item] of media.entries()) ids.push(await prepare(item, assets[index], format === 'Carousel', coverAsset))
      advance('processing')
      for (const child of ids) await this.awaitReady(context, child, signal)
      const parent = format === 'Carousel' ? await this.provider.create(context, { type: 'CAROUSEL', children: ids, caption }, signal) : ids[0]
      if (format === 'Carousel') await this.awaitReady(context, parent, signal)
      advance('ready')
      signal.throwIfAborted()

      // Record the reconciliation locator before the one final provider request.
      const pending = row('unknown', { container: parent })
      onJournal(pending)
      advance('publishing')
      try {
        const receipt = await this.provider.publish(context, parent)
        if (!receipt?.confirmed) throw new ProviderFault('network')
        result = this.withReceipt(pending, receipt)
      } catch (error) {
        if (error instanceof ProviderFault && error.definitive) {
          result = row(error.code === 'expired' ? 'expired' : 'failed', { fault: error.code })
        } else {
          result = await this.reconcile(pending, signal)
        }
      }
    } catch (error) {
      const fault = error instanceof ProviderFault ? error.code : 'network'
      result = step === ('publishing' as Step)
        ? row('unknown')
        : signal.aborted ? row('cancelled') : row(fault === 'expired' ? 'expired' : 'failed', { fault })
    } finally {
      await this.temporary.release(context, leases, result?.status ?? 'unknown').catch(() => {
        // A failed release remains discoverable by the boundary's expiry sweep.
      })
      this.started.set(key, this.runtime.now() + metaPolicy.containerLifetimeMs)
    }
    advance(result.status)
    onJournal(result)
    return result
  }

  private withReceipt(record: Activity, receipt: Receipt): Activity {
    const { container: _container, fault: _fault, ...metadata } = record
    const updatedAt = new Date(this.runtime.now()).toISOString()
    const at = receipt.at && Number.isFinite(Date.parse(receipt.at)) ? new Date(receipt.at).toISOString() : undefined
    const mediaId = receipt.mediaId && idPattern.test(receipt.mediaId) ? receipt.mediaId : undefined
    return { ...metadata, updatedAt, status: 'published', ...(at ? { publishedAt: at } : {}), ...(mediaId ? { mediaId } : {}) }
  }

  async reconcile(record: Activity, signal: AbortSignal): Promise<Activity> {
    if (record.status !== 'unknown' || !record.container || record.mode !== this.provider.mode) return record
    const { accountId, id, container, ...rest } = record
    try {
      const status = await this.read(() => this.provider.status(makeContext(accountId, id), container, signal), signal)
      if (status.code === 'PUBLISHED') return this.withReceipt(record, status.receipt ?? { confirmed: true })
      if (status.code === 'EXPIRED' || status.code === 'ERROR') return {
        ...rest, accountId, id, status: status.code === 'EXPIRED' ? 'expired' : 'failed',
        updatedAt: new Date(this.runtime.now()).toISOString(), fault: terminalStatus[status.code],
      }
    } catch { /* A failed read supplies no additional evidence about publication. */ }
    return record
  }
}
