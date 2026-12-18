export const formats = ['Photo', 'Reel', 'Carousel', 'Story'] as const
export type Format = typeof formats[number]
export type Account = Readonly<{ id: string; handle: string; kind: 'creator' | 'business' | 'personal'; permission: boolean; mode: 'demo'; types: readonly Format[] }>
import { verifiedCreatorProfile } from '../ccb-data.ts'

export const studioAccounts: readonly Account[] = [
  { id: verifiedCreatorProfile.id, handle: verifiedCreatorProfile.handle, kind: 'creator', permission: true, mode: 'demo', types: ['Photo', 'Reel', 'Carousel'] },
  { id: 'demo:business', handle: 'Example business account', kind: 'business', permission: true, mode: 'demo', types: formats },
]

export const metaPolicy = {
  caption: 2200, hashtags: 30, mentions: 20, carousel: { min: 2, max: 20 },
  jpeg: { bytes: 8_000_000, feedRatio: [0.8, 1.91], scaledWidth: [320, 1440] },
  video: {
    reel: { bytes: 300_000_000, seconds: [3, 900], ratio: [0.01, 10] },
    story: { bytes: 100_000_000, seconds: [3, 60], ratio: [0.1, 10] },
    // Use the documented video criteria as the demo envelope for carousel children.
    carousel: { bytes: 300_000_000, seconds: [3, 900], ratio: [0.01, 10] },
    width: 1920, codec: ['avc1', 'avc3', 'hvc1', 'hev1'], audio: ['mp4a'],
  },
  containerLifetimeMs: 24 * 60 * 60 * 1000,
} as const

export const titleLimit = 120
export const idPattern = /^[\w:-]{1,120}$/
export const isFormat = (value: unknown): value is Format => formats.some(type => type === value)
export const chars = (text: string) => Array.from(text).length
export const countHashtags = (text: string) => (text.match(/(?<![\p{L}\p{N}_])#[\p{L}\p{M}\p{N}_]+/gu) ?? []).length
const countMentions = (text: string) => (text.match(/(?<![\p{L}\p{N}_])@[a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)*/gu) ?? []).length

export function capabilityIssue(account: Account | null, format: Format) {
  if (!account) return 'Select an Instagram account.'
  if (account.kind === 'personal') return 'Publishing requires a professional Instagram account.'
  if (!account.permission) return 'Publishing permission is unavailable for this account.'
  if (!account.types.includes(format) || (format === 'Story' && account.kind !== 'business')) return 'This account does not support this content type.'
  return null
}

export function textIssue(title: string, caption: string, format: Format) {
  if (!title.trim() || chars(title) > titleLimit || title.length > titleLimit * 2) return 'Enter a draft name of up to 120 characters.'
  if (format === 'Story' && caption) return 'Stories do not accept a caption in this studio.'
  if (chars(caption) > metaPolicy.caption || caption.length > metaPolicy.caption * 2) return 'Shorten the caption to 2,200 characters or fewer.'
  if (countHashtags(caption) > metaPolicy.hashtags) return 'Use up to 30 hashtags in the caption.'
  if (countMentions(caption) > metaPolicy.mentions) return 'Use up to 20 account mentions in the caption.'
  return null
}

export type Media = Readonly<{
  id: string; kind: 'image' | 'video'; mime: string; bytes: number; width: number; height: number
  duration?: number; codec?: string; audio?: string; container?: 'mp4' | 'mov'; videoDetails?: 'unavailable'
}>
export type Composition = Readonly<{ title: string; caption: string; format: Format; shareToFeed: boolean; media: readonly Media[]; cover?: Media }>
export type Source = Readonly<{ id: string; legacy?: true }>

export function accepts(format: Format, kind: Media['kind'], cover = false) {
  if (cover) return format === 'Reel' && kind === 'image'
  return format === 'Reel' ? kind === 'video' : format === 'Photo' ? kind === 'image' : true
}

export function mediaIssue(media: Media, format: Format, cover = false) {
  if (!accepts(format, media.kind, cover)) return 'This file is incompatible with the selected content type.'
  if (!idPattern.test(media.id) || !Number.isSafeInteger(media.bytes) || media.bytes <= 0) return 'The file is empty or its size is unavailable.'
  if (!Number.isSafeInteger(media.width) || !Number.isSafeInteger(media.height) || media.width <= 0 || media.height <= 0) return 'Media dimensions could not be checked.'
  const ratio = media.width / media.height
  if (media.kind === 'image') {
    if (media.mime !== 'image/jpeg') return 'Choose a JPEG image.'
    if (media.bytes > metaPolicy.jpeg.bytes) return 'Choose a JPEG up to 8 MB.'
    if (!cover && format !== 'Story' && (ratio < metaPolicy.jpeg.feedRatio[0] || ratio > metaPolicy.jpeg.feedRatio[1])) return 'Use an image between 4:5 and 1.91:1.'
    return null
  }
  const limits = videoLimits(format)
  if ((media.container !== 'mp4' && media.container !== 'mov') ||
      (media.mime !== 'video/mp4' && media.mime !== 'video/quicktime')) return 'Choose an MP4 or MOV video.'
  if (media.bytes > limits.bytes) return `Choose a video up to ${limits.bytes / 1_000_000} MB.`
  if (!Number.isFinite(media.duration)) return 'The video duration could not be checked.'
  if (media.duration! < limits.seconds[0] || media.duration! > limits.seconds[1]) return `Choose a video between ${limits.seconds[0]} and ${limits.seconds[1]} seconds.`
  if (media.width > metaPolicy.video.width || ratio < limits.ratio[0] || ratio > limits.ratio[1]) return 'The video dimensions or aspect ratio are outside the supported range.'
  if (!media.codec) return 'The video codec could not be checked.'
  if (!metaPolicy.video.codec.some(codec => codec === media.codec)) return 'Choose a video encoded with H.264 or HEVC.'
  if (media.audio && !metaPolicy.video.audio.some(codec => codec === media.audio)) return 'Choose a video with AAC audio or no audio track.'
  return null
}

export function videoLimits(format: Format) {
  return metaPolicy.video[format === 'Story' ? 'story' : format === 'Carousel' ? 'carousel' : 'reel']
}

export function compositionIssue(account: Account | null, composition: Composition) {
  const { title, caption, format, shareToFeed, media, cover } = composition
  if (!isFormat(format)) return 'Choose a supported content type.'
  const issue = capabilityIssue(account, format) ?? textIssue(title, caption, format)
  if (issue) return issue
  if (typeof shareToFeed !== 'boolean' || (format !== 'Reel' && shareToFeed)) return 'This content type cannot use Reel feed settings.'
  if (format === 'Carousel' && (media.length < metaPolicy.carousel.min || media.length > metaPolicy.carousel.max)) return 'Choose 2–20 carousel items.'
  if (format !== 'Carousel' && media.length !== 1) return 'Choose one media file.'
  const items = cover ? [...media, cover] : media
  if (new Set(items.map(item => item.id)).size !== items.length) return 'Remove the duplicate attachment.'
  for (const item of items) {
    const issue = mediaIssue(item, format, item === cover)
    if (issue) return issue
  }
  return null
}

export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const ordered = [...items]
  if (from >= 0 && to >= 0 && from < items.length && to < items.length) ordered.splice(to, 0, ...ordered.splice(from, 1))
  return ordered
}

export type Quota = Readonly<{ mode: 'demo' | 'live'; allowed: number; used: number; windowSeconds: number }>
export function remainingQuota(quota: Quota | null) {
  return quota && [quota.allowed, quota.used, quota.windowSeconds].every(n => Number.isSafeInteger(n) && n >= 0) && quota.windowSeconds > 0
    ? Math.max(0, quota.allowed - quota.used) : null
}
