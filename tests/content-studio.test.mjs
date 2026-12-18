import assert from 'node:assert/strict'
import test from 'node:test'
import { capabilityIssue, compositionIssue, countHashtags, mediaIssue, moveItem, remainingQuota, studioAccounts, textIssue } from '../lib/content-studio/contracts.ts'
import { DemoProvider, MemoryMedia } from '../lib/content-studio/demo.ts'
import { inspectFile, PreviewPool, videoTracks } from '../lib/content-studio/media.ts'
import { confirmReview, prepareReview, ProviderFault, Publisher, retryDelay, transition } from '../lib/content-studio/publisher.ts'
import { deleteDraft, emptyStudio, forAccount, linkedPerformance, readStudio, saveActivity, saveDraft } from '../lib/content-studio/storage.ts'

const [creator, business] = studioAccounts
const now = Date.parse('2026-12-07T08:00:00Z')
const stamp = new Date(now).toISOString()
const signal = () => new AbortController().signal
const photo = { id: 'photo', kind: 'image', mime: 'image/jpeg', bytes: 3, width: 1080, height: 1080 }
const video = { id: 'video', kind: 'video', mime: 'video/mp4', bytes: 3, width: 720, height: 1280, duration: 30, container: 'mp4', codec: 'avc1', audio: 'mp4a' }
const source = { id: 'draft-1' }
const composition = { title: 'Try one habit', caption: 'Start here. #पैसे #budget', format: 'Photo', shareToFeed: false, media: [photo] }
const blobs = new Map([photo, video].map(item => [item.id, new Blob(['abc'], { type: item.mime })]))
const draft = { ...source, accountId: creator.id, status: 'draft', title: composition.title, caption: composition.caption, format: 'Photo', shareToFeed: false, createdAt: stamp, updatedAt: stamp }

test('publishing capability respects permission, professional account, and Story-only business eligibility', () => {
  assert.match(capabilityIssue(null, 'Photo'), /Select/)
  assert.match(capabilityIssue({ ...creator, permission: false }, 'Photo'), /permission/)
  assert.match(capabilityIssue({ ...creator, kind: 'personal' }, 'Photo'), /professional/)
  assert.match(capabilityIssue({ ...business, kind: 'creator' }, 'Story'), /does not support/)
  assert.equal(compositionIssue(business, { ...composition, format: 'Story', caption: '' }), null)
  assert.match(compositionIssue(creator, { ...composition, format: 'Story' }), /does not support/)
  assert.match(compositionIssue(business, { ...composition, format: 'Story' }), /caption/)
})

test('caption validation preserves Unicode and applies character, hashtag and mention limits', () => {
  assert.equal(countHashtags(composition.caption), 2)
  assert.equal(countHashtags('word#no #yes #yes'), 2)
  assert.equal(textIssue('Draft', '😀'.repeat(2200), 'Reel'), null)
  assert.match(textIssue('Draft', '😀'.repeat(2201), 'Reel'), /2,200/)
  assert.match(textIssue('Draft', '#hi '.repeat(31), 'Photo'), /30 hashtags/)
  assert.match(textIssue('Draft', '@hi '.repeat(21), 'Photo'), /20 account mentions/)
  assert.match(textIssue(' ', '', 'Photo'), /draft name/)
})

test('media policy validates sizes, dimensions, durations, codecs and cover/publishing options', () => {
  assert.equal(mediaIssue({ ...photo, width: 160, height: 200, bytes: 8_000_000 }, 'Photo'), null)
  assert.match(mediaIssue({ ...photo, bytes: 8_000_001 }, 'Photo'), /8 MB/)
  assert.match(mediaIssue({ ...photo, width: 799, height: 1000 }, 'Photo'), /4:5/)
  assert.match(mediaIssue({ ...photo, width: 0 }, 'Photo'), /dimensions/)
  assert.match(mediaIssue({ ...photo, mime: 'image/png' }, 'Photo'), /JPEG/)
  assert.match(mediaIssue({ ...video, duration: NaN }, 'Story'), /could not be checked/)
  assert.match(mediaIssue({ ...video, duration: 61 }, 'Story'), /3 and 60/)
  assert.equal(mediaIssue({ ...video, duration: 900 }, 'Reel'), null)
  assert.match(mediaIssue({ ...video, width: 1921 }, 'Reel'), /dimensions/)
  assert.match(mediaIssue({ ...video, codec: undefined }, 'Reel'), /codec could not be checked/)
  assert.match(mediaIssue({ ...video, codec: 'vp09' }, 'Reel'), /H.264 or HEVC/)
  assert.match(mediaIssue({ ...video, audio: 'Opus' }, 'Reel'), /AAC/)
  assert.match(compositionIssue(creator, { ...composition, cover: photo, media: [{ ...photo, id: 'other' }] }), /incompatible/)
  assert.equal(compositionIssue(creator, { ...composition, format: 'Reel', shareToFeed: true, media: [video], cover: photo }), null)
  assert.match(compositionIssue(creator, { ...composition, shareToFeed: true }), /Reel feed/)
  assert.match(compositionIssue(creator, { ...composition, media: [] }), /one media/)
})

function box(name, ...parts) {
  const payload = Buffer.concat(parts)
  const header = Buffer.alloc(8)
  header.writeUInt32BE(payload.length + 8)
  header.write(name, 4)
  return Buffer.concat([header, payload])
}
const prefix = Buffer.alloc(8)
prefix.writeUInt32BE(1, 4)
const track = (kind, codec) => box('trak', box('mdia', box('hdlr', Buffer.alloc(8), Buffer.from(kind)),
  box('minf', box('stbl', box('stsd', prefix, box(codec))))))
const header = box('ftyp', Buffer.from('isom0000mp42'))
const movie = box('moov', track('vide', 'avc1'), track('soun', 'mp4a'))
const data = box('mdat', Buffer.alloc(1_000_000))

test('container probe checks signatures and codec metadata without reading image/video payloads into JS', async () => {
  const file = new Blob([header, movie, data])
  let bytes = 0
  const readable = { size: file.size, slice(a, b) { bytes += b - a; return file.slice(a, b) } }
  assert.deepEqual(await videoTracks(readable), { container: 'mp4', codec: 'avc1', audio: 'mp4a' })
  assert.ok(bytes < 1024)
  await assert.rejects(videoTracks(new Blob([header, data, movie])), /streaming/)
  await assert.rejects(videoTracks(new Blob([Buffer.from('not a video')])))
  const invalid = new File(['text'], 'fake.jpg', { type: 'image/jpeg' })
  const extended = new File([new Uint8Array([255, 216, 255, 226, 0, 6, 77, 80, 70, 0])], 'extended.jpg', { type: 'image/jpeg' })
  const mismatched = new File([header, movie, data], 'wrong.mov', { type: 'video/quicktime' })
  await assert.rejects(inspectFile(invalid, 'Photo', false, new PreviewPool(), signal()), /does not contain a JPEG/)
  await assert.rejects(inspectFile(extended, 'Photo', false, new PreviewPool(), signal()), /Multi-picture/)
  await assert.rejects(inspectFile(mismatched, 'Reel', false, new PreviewPool(), signal()), /does not match/)
})

test('carousel count, uniqueness and reordering are determined by the composer', () => {
  const album = { ...composition, format: 'Carousel', media: [photo, video] }
  assert.deepEqual(moveItem(album.media, 1, 0).map(item => item.id), ['video', 'photo'])
  assert.deepEqual(album.media.map(item => item.id), ['photo', 'video'])
  assert.equal(compositionIssue(creator, album), null)
  assert.match(compositionIssue(creator, { ...album, media: [photo] }), /2–20/)
  assert.match(compositionIssue(creator, { ...album, media: [photo, photo] }), /duplicate/)
  assert.equal(compositionIssue(creator, { ...album, media: Array.from({ length: 20 }, (_, i) => ({ ...photo, id: 'item-' + i })) }), null)
  assert.match(compositionIssue(creator, { ...album, media: new Array(21).fill(photo) }), /2–20/)
})

function harness(fixture) {
  const temp = new MemoryMedia(() => now)
  const service = new DemoProvider(temp, fixture, () => now)
  const calls = []
  const provider = {
    mode: 'demo',
    quota: service.quota.bind(service),
    async create(ctx, input, abort) { const id = await service.create(ctx, input, abort); calls.push(['create', id, input]); return id },
    async uploadVideo(ctx, id, asset, abort) { calls.push(['upload', id]); return service.uploadVideo(ctx, id, asset, abort) },
    async status(ctx, id, abort) { const status = await service.status(ctx, id, abort); calls.push(['status', id, status.code]); return status },
    async publish(ctx, id) { calls.push(['publish', id]); return service.publish(ctx, id) },
  }
  const delays = []
  const operation = new Publisher(provider, temp, { now: () => now, random: () => 0, wait: async (delay, abort) => { abort.throwIfAborted(); delays.push(delay) } })
  const steps = []
  const journal = []
  const start = (request = composition, account = creator, abort = signal()) => {
    const review = prepareReview('op-1', account, source, request)
    return operation.start(confirmReview(review, account.id, review.id), blobs, abort, step => steps.push(step), row => journal.push(row))
  }
  return { operation, service, temp, calls, steps, delays, journal, start }
}

test('review binds immutable inputs and requires explicit, single-use confirmation for the same account and operation', async () => {
  const original = { ...composition, media: [{ ...photo }] }
  const review = prepareReview('op-1', creator, source, original)
  original.caption = 'changed'
  original.media[0].width = 10
  assert.equal(review.composition.caption, composition.caption)
  assert.equal(review.composition.media[0].width, 1080)
  assert.throws(() => confirmReview({ ...review }, creator.id, review.id))
  assert.throws(() => confirmReview(review, business.id, review.id))
  assert.throws(() => confirmReview(review, creator.id, 'some-other-id'))
  const { operation, start } = harness('success')
  await assert.rejects(operation.start({ review, confirmed: true }, blobs, signal(), () => {}, () => {}), /confirm/)
  const first = start()
  await assert.rejects(start(), /already been started/)
  assert.equal((await first).status, 'published')
  await assert.rejects(start(), /already been started/)
  assert.throws(() => confirmReview(review, creator.id, 'fake'))
  confirmReview(review, creator.id, review.id)
  assert.throws(() => confirmReview(review, creator.id, review.id))
})

test('state machine rejects shortcuts and journals only an ambiguous locator before final confirmation', async () => {
  assert.throws(() => transition('processing', 'published'))
  assert.throws(() => transition('published', 'uploading'))
  assert.throws(() => transition('unknown', 'publishing'))
  assert.equal(transition('confirmation', 'cancelled'), 'cancelled')
  const h = harness('slow')
  const row = await h.start()
  assert.deepEqual(h.steps, ['uploading', 'processing', 'ready', 'publishing', 'published'])
  assert.deepEqual(h.delays, [350, 350])
  assert.deepEqual(h.journal.map(row => row.status), ['unknown', 'published'])
  assert.ok(h.journal[0].container)
  assert.equal(row.container, undefined)
  assert.equal(row.publishedAt, stamp)
  assert.equal(row.mediaId, 'demo-media-op-1')
  assert.equal(row.mode, 'demo')
  assert.equal(h.temp.count, 0)
})

test('carousel stages mixed media and creates its parent after the children are ready, in creator order', async () => {
  const h = harness('success')
  const result = await h.start({ ...composition, format: 'Carousel', media: moveItem([photo, video], 1, 0) })
  assert.equal(result.status, 'published')
  const [first, upload, second] = h.calls
  assert.equal(first[2].type, 'VIDEO')
  assert.equal(first[2].transport, 'resumable')
  assert.equal(first[2].caption, undefined)
  assert.deepEqual(upload, ['upload', first[1]])
  assert.equal(second[2].type, 'IMAGE')
  assert.equal(second[2].transport, 'hosted')
  const parentIndex = h.calls.findIndex(call => call[0] === 'create' && call[2].type === 'CAROUSEL')
  assert.equal(h.calls.slice(0, parentIndex).filter(call => call[2] === 'FINISHED').length, 2)
  const parent = h.calls[parentIndex]
  assert.deepEqual(parent[2].children, [first[1], second[1]])
  assert.equal(parent[2].caption, composition.caption)
  assert.deepEqual(h.calls.filter(call => call[0] === 'publish'), [['publish', parent[1]]])
})

test('definitive failures, quota exhaustion, pre-publication expiry and cancellation release staged media', async () => {
  for (const [fixture, status, fault] of [['rejected', 'failed', 'rejected'], ['expired', 'expired', 'expired'], ['quota', 'failed', 'quota']]) {
    const h = harness(fixture)
    const row = await h.start()
    assert.deepEqual([row.status, row.fault, row.mediaId, h.temp.count], [status, fault, undefined, 0])
    assert.equal(h.calls.filter(call => call[0] === 'publish').length, 0)
  }
  const h = harness('success')
  const controller = new AbortController()
  const review = prepareReview('cancel', creator, source, composition)
  const promise = h.operation.start(confirmReview(review, creator.id, review.id), blobs, controller.signal, step => {
    if (step === 'processing') {
      assert.equal(h.temp.count, 1)
      controller.abort()
    }
  }, () => {})
  assert.equal((await promise).status, 'cancelled')
  assert.equal(h.temp.count, 0)
  assert.equal(remainingQuota({ mode: 'demo', allowed: 15, used: 22, windowSeconds: 3600 }), 0)
  assert.equal(remainingQuota({ mode: 'demo', allowed: 15, used: 4, windowSeconds: 3600 }), 11)
  assert.equal(remainingQuota(null), null)
})

test('Reels send their chosen cover and feed setting, while Stories use eligible accounts and omit captions', async () => {
  const reel = harness('success')
  const story = harness('success')
  assert.equal((await reel.start({ ...composition, format: 'Reel', media: [video], cover: photo, shareToFeed: true })).status, 'published')
  const reelInput = reel.calls[0][2]
  assert.deepEqual([reelInput.type, reelInput.caption, reelInput.shareToFeed, Boolean(reelInput.cover)], ['REELS', composition.caption, true, true])
  assert.equal((await story.start({ ...composition, format: 'Story', media: [video], caption: '' }, business)).status, 'published')
  const storyInput = story.calls[0][2]
  assert.deepEqual([storyInput.type, storyInput.transport, storyInput.caption, storyInput.cover, storyInput.shareToFeed], ['STORIES', 'resumable', undefined, undefined, undefined])
})

test('processing times out before publication after the fixed polling budget', async () => {
  const h = harness('stuck')
  const row = await h.start()
  assert.deepEqual([row.status, row.fault, h.temp.count], ['failed', 'processing', 0])
  assert.deepEqual(h.calls.map(call => call[0]), ['create', ...new Array(6).fill('status')])
  assert.deepEqual(h.delays, new Array(5).fill(350))
})

test('retry is bounded, honors Retry-After, and excludes permanent failures', async () => {
  assert.equal(retryDelay(new ProviderFault('network'), 1, () => 0.2), 400)
  assert.equal(retryDelay(new ProviderFault('network'), 2), null)
  assert.equal(retryDelay(new ProviderFault('throttled', 100_000), 0), null)
  assert.equal(retryDelay(new ProviderFault('denied'), 0), null)
  const h = harness('throttled')
  assert.equal((await h.start()).status, 'published')
  assert.deepEqual(h.delays, [500, 350])
})

test('ambiguous responses reconcile without replaying the final publish or accessing a different account', async () => {
  const recovered = harness('lost-response')
  assert.equal((await recovered.start()).status, 'published')
  assert.equal(recovered.calls.filter(call => call[0] === 'publish').length, 1)
  const h = harness('unknown')
  const row = await h.start()
  assert.equal(row.status, 'unknown')
  assert.equal(row.publishedAt, undefined)
  assert.equal(await h.operation.reconcile(row, signal()), row)
  const foreign = await h.service.status({ accountId: business.id, operationId: row.id, mode: 'demo' }, row.container, signal())
  assert.equal(foreign.code, 'UNRECOGNIZED')
  assert.equal(h.calls.filter(call => call[0] === 'publish').length, 1)
  assert.equal(h.temp.count, 0)
})

test('text persistence ignores malformed and unscoped records and never carries media, credentials or invented metric fields', async () => {
  const h = harness('success')
  const row = await h.start()
  const addExtras = { media: [new File(['test'], 'sample.jpg')], url: 'blob:unused', base64: 'unused', accessToken: 'unused', reach: 900, permalink: 'https://instagram.com/fake/' }
  const state = readStudio({ drafts: [null, { ...draft, status: 'Published' }, { ...draft, caption: '#a '.repeat(31) }, { ...draft, ...addExtras },
    { ...draft, accountId: business.id }, { ...draft, accountId: 'unrecognized' }], history: [{ ...row, ...addExtras }, { ...row, mode: 'live' }] })
  assert.deepEqual(forAccount(state, creator.id), { drafts: [draft], history: [row] })
  assert.equal(forAccount(state, business.id).drafts.length, 1)
  assert.equal(forAccount(state, business.id).history.length, 0)
  assert.equal(deleteDraft(state, creator.id, draft.id).drafts[0].accountId, business.id)
  assert.equal(saveDraft(emptyStudio, { ...draft, ...addExtras }).drafts[0].media, undefined)
  const saved = saveActivity(emptyStudio, row)
  assert.equal(saveActivity(saved, h.journal[0]), saved)
  const publishedDraft = saveActivity({ ...state, history: [h.journal[0]] }, row)
  assert.equal(forAccount(publishedDraft, creator.id).drafts.length, 0)
  assert.equal(forAccount(publishedDraft, business.id).drafts.length, 1)
  assert.equal(linkedPerformance(row, null), null)
  const item = { id: row.mediaId, observed: true }
  assert.equal(linkedPerformance(row, { account: business.id, provenance: 'simulated', cohort: [item] }), null)
  assert.equal(linkedPerformance(row, { account: creator.id, provenance: 'measured', cohort: [item] }), null)
  assert.equal(linkedPerformance(row, { account: creator.id, provenance: 'simulated', cohort: [{ ...item, id: 'other' }] }), null)
  assert.equal(linkedPerformance(row, { account: creator.id, provenance: 'simulated', cohort: [item] }), item)
})

test('object URLs are revoked once and expired simulated leases are swept within operation scope', async () => {
  const released = []
  let next = 0
  const previews = new PreviewPool({ createObjectURL: () => 'blob:' + ++next, revokeObjectURL: url => released.push(url) })
  const file = blobs.get(photo.id)
  const first = previews.open(file)
  const second = previews.open(file)
  previews.release(first)
  previews.release(first)
  previews.clear()
  assert.deepEqual(released, [first, second])
  const mem = new MemoryMedia(() => now)
  const ctx = { accountId: creator.id, operationId: 'op', mode: 'demo' }
  const held = await mem.stage(ctx, photo, file, signal())
  await mem.release({ ...ctx, accountId: business.id }, [held], 'cancelled')
  assert.equal(mem.count, 1)
  assert.equal(await mem.sweep(held.expiresAt - 1), 0)
  assert.equal(await mem.sweep(held.expiresAt), 1)
  assert.equal(mem.count, 0)
})

test('demonstration provider has no live network writes', async context => {
  const request = context.mock.method(globalThis, 'fetch', () => { throw new Error('outbound request') })
  assert.equal((await harness('success').start()).status, 'published')
  assert.equal(request.mock.callCount(), 0)
})
