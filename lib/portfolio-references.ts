import { dayNumber, isoDay } from './growth/contracts.ts'
import type { Activity } from './content-studio/publisher'
import type { ContentAnalysis } from './content-intelligence/engine'
import { localDay, type Zone } from './content-intelligence/contracts.ts'

export type ContentReference = {
  id: string; ownerId: string; title: string; format: string; source: 'Instagram reference' | 'Creator-provided link' | 'Content Studio demo'
  status: 'published' | 'draft'; publishedOn?: string; url?: string; description?: string
}
export type ManualReference = { id: string; title: string; url: string; description: string; format: string }
export type SafeContent = Pick<ContentReference, 'id' | 'title' | 'format' | 'source' | 'publishedOn' | 'url' | 'description'>
const formats = ['Reel', 'Post', 'Story', 'Carousel', 'Photo', 'Video', 'Content']

export function instagramReference(value: unknown) {
  if (typeof value !== 'string' || value.length > 240) return null
  try {
    const url = new URL(value.trim())
    if (url.protocol !== 'https:' || !['www.instagram.com', 'instagram.com'].includes(url.hostname) ||
        url.username || url.password || url.port || !/^\/(?:p|reel|tv)\/[A-Za-z0-9_-]{3,64}\/?$/.test(url.pathname)) return null
    return 'https://www.instagram.com' + url.pathname.replace(/\/?$/, '/')
  } catch { return null }
}

export function professionalLink(value: unknown) {
  if (typeof value !== 'string' || value.length > 400) return null
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' && url.hostname.includes('.') && !url.username && !url.password ? url.href : null
  } catch { return null }
}

export function manualReferences(value: unknown): ManualReference[] {
  if (!Array.isArray(value)) return []
  const ids = new Set<string>(), urls = new Set<string>()
  return value.slice(0, 40).flatMap(row => {
    const url = instagramReference(row?.url)
    if (!url || typeof row.id !== 'string' || !row.id.startsWith('manual:') || row.id.length > 200 || ids.has(row.id) || urls.has(url) ||
        typeof row.title !== 'string' || !row.title.trim() || row.title.length > 160 || typeof row.description !== 'string' ||
        row.description.length > 650 || !formats.includes(row.format)) return []
    ids.add(row.id)
    urls.add(url)
    return [{ id: row.id, title: row.title.trim(), url, description: row.description.trim(), format: row.format }]
  })
}

export function studioContentReferences(history: readonly Activity[], ownerId: string): ContentReference[] {
  return history.flatMap(item => item.accountId === ownerId && item.status === 'published' && item.publishedAt
    ? [{ id: 'studio:' + item.id, ownerId, title: item.title, format: item.format, status: 'published' as const,
        source: 'Content Studio demo' as const, publishedOn: item.publishedAt.slice(0, 10) }] : [])
}

export function measuredContentReferences(analysis: ContentAnalysis | undefined, ownerId: string, zone: Zone = 'UTC'): ContentReference[] {
  if (!analysis || analysis.account !== ownerId || analysis.provenance !== 'measured') return []
  return analysis.published.flatMap(item => item.published !== null && item.title
    ? [{ id: item.id, ownerId, title: item.title, format: item.format, status: 'published' as const,
        source: 'Instagram reference' as const, publishedOn: isoDay(localDay(item.published, zone)),
        url: instagramReference(item.permalink) ?? undefined }] : [])
}

/** A05. Resolve intentional order, current ownership and publication. Strip every private field. */
export function selectContent(records: readonly ContentReference[], selected: readonly string[], ownerId: string): SafeContent[] {
  const index = new Map<string, ContentReference>()
  const conflicts = new Set<string>()
  for (const row of records) {
    if (row.ownerId !== ownerId || row.status !== 'published') continue
    if (index.has(row.id)) conflicts.add(row.id)
    else index.set(row.id, row)
  }
  const urls = new Set<string>()
  return [...new Set(selected)].flatMap(id => {
    const row = index.get(id)
    if (!row || conflicts.has(id) || typeof row.title !== 'string' || !row.title.trim()) return []
    const url = instagramReference(row.url)
    if ((row.url && !url) || (url && urls.has(url))) return []
    if (url) urls.add(url)
    return [{ id, title: row.title.trim().slice(0, 160), format: row.format, source: row.source,
      ...(Number.isFinite(dayNumber(row.publishedOn)) ? { publishedOn: row.publishedOn } : {}),
      ...(url ? { url } : {}), ...(row.description ? { description: row.description.slice(0, 650) } : {}) }]
  })
}
