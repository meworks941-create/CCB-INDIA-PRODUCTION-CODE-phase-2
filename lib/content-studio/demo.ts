import { metaPolicy, type Media, type Quota } from './contracts.ts'
import { ProviderFault, type CleanupReason, type ContainerInput, type ContainerStatus, type Context, type Lease, type PublishingProvider, type Receipt, type TemporaryMedia } from './publisher.ts'

const same = (left: Context, right: Context) => left.accountId === right.accountId && left.operationId === right.operationId && left.mode === right.mode
type Held = { context: Context; lease: Lease }

export class MemoryMedia implements TemporaryMedia {
  private readonly held = new Map<string, Held>()
  private readonly now: () => number
  private next = 0
  constructor(now = Date.now) { this.now = now }
  get count() { return this.held.size }

  async stage(context: Context, media: Media, file: Blob, signal: AbortSignal) {
    signal.throwIfAborted()
    if (file.size !== media.bytes || file.type !== media.mime) throw new ProviderFault('invalid')
    const lease = { id: 'asset-' + ++this.next, expiresAt: this.now() + metaPolicy.containerLifetimeMs }
    this.held.set(lease.id, { context, lease })
    return lease
  }

  owns(context: Context, lease: Lease) {
    const held = this.held.get(lease.id)
    return Boolean(held && same(held.context, context) && held.lease.expiresAt > this.now())
  }

  async release(context: Context, leases: readonly Lease[], _reason: CleanupReason) {
    for (const { id } of leases) {
      const held = this.held.get(id)
      if (held && same(held.context, context)) this.held.delete(id)
    }
  }

  async sweep(now: number) {
    let removed = 0
    for (const [id, { lease }] of this.held) if (lease.expiresAt <= now) { this.held.delete(id); removed++ }
    return removed
  }
}

export type Fixture = 'success' | 'slow' | 'stuck' | 'rejected' | 'expired' | 'lost-response' | 'unknown' | 'throttled' | 'quota'
type Container = { context: Context; input: ContainerInput; expiresAt: number; reads: number; uploaded: boolean; finished: boolean; attempted: boolean; receipt?: Receipt }

export class DemoProvider implements PublishingProvider {
  readonly mode = 'demo' as const
  private readonly containers = new Map<string, Container>()
  private readonly media: MemoryMedia
  private readonly fixture: Fixture
  private readonly now: () => number
  private serial = 0
  private quotaRead = 0

  constructor(media: MemoryMedia, fixture: Fixture = 'success', now = Date.now) {
    this.media = media
    this.fixture = fixture
    this.now = now
  }

  async quota(_context: Context, signal: AbortSignal): Promise<Quota | null> {
    signal.throwIfAborted()
    for (const [id, container] of this.containers) if (container.expiresAt <= this.now()) this.containers.delete(id)
    if (this.fixture === 'throttled' && ++this.quotaRead === 1) throw new ProviderFault('throttled', 500)
    return this.fixture === 'quota' ? { mode: 'demo', allowed: 1, used: 1, windowSeconds: 86400 } : null
  }

  async create(context: Context, input: ContainerInput, signal: AbortSignal) {
    signal.throwIfAborted()
    if (input.type === 'CAROUSEL') {
      if (input.children.length < metaPolicy.carousel.min || input.children.length > metaPolicy.carousel.max ||
          new Set(input.children).size !== input.children.length) throw new ProviderFault('invalid')
      for (const id of input.children) {
        const child = this.get(context, id)
        if (child.input.type === 'CAROUSEL' || !child.input.child || !child.finished) throw new ProviderFault('invalid')
      }
    } else if (!this.media.owns(context, input.asset) || (input.cover && !this.media.owns(context, input.cover))) {
      throw new ProviderFault('invalid')
    }
    const id = 'demo-container-' + context.operationId + '-' + ++this.serial
    this.containers.set(id, { context, input, expiresAt: this.now() + metaPolicy.containerLifetimeMs, reads: 0,
      uploaded: input.type === 'CAROUSEL' || input.transport === 'hosted', finished: false, attempted: false })
    return id
  }

  async uploadVideo(context: Context, container: string, asset: Lease, signal: AbortSignal) {
    signal.throwIfAborted()
    const target = this.get(context, container)
    if (target.input.type === 'CAROUSEL' || target.input.transport !== 'resumable' ||
        target.input.asset.id !== asset.id || !this.media.owns(context, asset)) throw new ProviderFault('invalid')
    target.uploaded = true
  }

  async status(context: Context, container: string, signal: AbortSignal): Promise<ContainerStatus> {
    signal.throwIfAborted()
    const item = this.containers.get(container)
    if (!item || !same(context, item.context)) return { code: 'UNRECOGNIZED' }
    if (item.receipt) return { code: 'PUBLISHED', receipt: item.receipt }
    if (item.expiresAt <= this.now() || this.fixture === 'expired') return { code: 'EXPIRED' }
    if (this.fixture === 'rejected') return { code: 'ERROR' }
    if (this.fixture === 'stuck') return { code: 'IN_PROGRESS' }
    if (this.fixture === 'unknown' && item.attempted) return { code: 'UNRECOGNIZED' }
    if (!item.uploaded || !item.finished && ++item.reads <= (this.fixture === 'slow' ? 2 : 1)) return { code: 'IN_PROGRESS' }
    item.finished = true
    return { code: 'FINISHED' }
  }

  async publish(context: Context, container: string): Promise<Receipt> {
    const item = this.get(context, container)
    if (item.attempted || !item.finished || (item.input.type !== 'CAROUSEL' && item.input.child)) throw new ProviderFault('invalid', undefined, true)
    item.attempted = true
    if (this.fixture === 'unknown') throw new ProviderFault('network')
    item.receipt = { confirmed: true, mediaId: 'demo-media-' + context.operationId, at: new Date(this.now()).toISOString() }
    if (this.fixture === 'lost-response') throw new ProviderFault('network')
    return item.receipt
  }

  private get(context: Context, id: string) {
    const item = this.containers.get(id)
    if (!item || !same(context, item.context)) throw new ProviderFault('invalid', undefined, true)
    if (item.expiresAt <= this.now()) throw new ProviderFault('expired', undefined, true)
    return item
  }
}
