import { idPattern, isFormat, studioAccounts, textIssue, type Format, type Source } from './contracts.ts'
import type { ContentAnalysis } from '../content-intelligence/engine.ts'
import { faultMessage, type Activity, type FaultCode, type RecordStatus } from './publisher.ts'

export type Draft = Readonly<{
  id: string; accountId: string; status: 'draft'; format: Format; title: string; caption: string
  shareToFeed: boolean; createdAt: string; updatedAt: string
}>
export type StudioState = Readonly<{ drafts: readonly Draft[]; history: readonly Activity[] }>
export const emptyStudio: StudioState = { drafts: [], history: [] }
export const maxRows = 100
const statuses: readonly RecordStatus[] = ['published', 'failed', 'cancelled', 'expired', 'unknown']
const object = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
const isId = (value: unknown): value is string => typeof value === 'string' && idPattern.test(value)
const isAccount = (value: unknown): value is string => studioAccounts.some(account => value === account.id)
const time = (value: unknown) => typeof value === 'string' && value.length <= 30 && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null

function identity(row: Record<string, unknown> | null) {
  if (!row || !isId(row.id) || !isAccount(row.accountId) || !isFormat(row.format) ||
      typeof row.title !== 'string' || typeof row.caption !== 'string' || textIssue(row.title, row.caption, row.format)) return null
  const { id, accountId, format, title, caption } = row
  const updatedAt = time(row.updatedAt)
  return updatedAt ? { id, accountId, format, title, caption, updatedAt } : null
}

function draft(value: unknown): Draft | null {
  const row = object(value)
  const fields = identity(row)
  if (!row || !fields || row.status !== 'draft' || typeof row.shareToFeed !== 'boolean' || (fields.format !== 'Reel' && row.shareToFeed)) return null
  const createdAt = time(row.createdAt)
  return createdAt && createdAt <= fields.updatedAt ? { ...fields, createdAt, shareToFeed: row.shareToFeed, status: 'draft' } : null
}

function activity(value: unknown): Activity | null {
  const row = object(value)
  const fields = identity(row)
  const source = object(row?.source)
  const status = statuses.find(status => status === row?.status)
  if (!row || !fields || !status || row.mode !== 'demo' || !source || !isId(source.id) || (source.legacy && fields.accountId !== studioAccounts[0].id)) return null
  const key: Source = { id: source.id, ...(source.legacy === true ? { legacy: true } : {}) }
  const publishedAt = status === 'published' ? time(row.publishedAt) : null
  return {
    ...fields, mode: 'demo', source: key, status,
    ...(publishedAt ? { publishedAt } : {}),
    ...(status === 'published' && isId(row.mediaId) && row.mediaId === 'demo-media-' + fields.id ? { mediaId: row.mediaId } : {}),
    ...(status === 'unknown' && isId(row.container) && row.container.startsWith('demo-container-' + fields.id + '-') ? { container: row.container } : {}),
    ...((status === 'failed' || status === 'expired') && typeof row.fault === 'string' && Object.hasOwn(faultMessage, row.fault)
      ? { fault: row.fault as FaultCode } : {}),
  }
}

function readRows<T extends { id: string; accountId: string }>(value: unknown, read: (row: unknown) => T | null): T[] {
  if (!Array.isArray(value)) return []
  const ids = new Set<string>()
  const rows: T[] = []
  for (const raw of value.slice(0, maxRows * studioAccounts.length * 2)) {
    const row = read(raw)
    if (!row || ids.has(row.accountId + '|' + row.id)) continue
    ids.add(row.accountId + '|' + row.id)
    rows.push(row)
  }
  return rows
}

export function readStudio(value: unknown): StudioState {
  const row = object(value)
  return { drafts: readRows(row?.drafts, draft), history: readRows(row?.history, activity) }
}

function insert<T extends { id: string; accountId: string }>(rows: readonly T[], row: T, protect: (row: T) => boolean = () => false) {
  const other = rows.filter(existing => existing.accountId !== row.accountId)
  const same = [row, ...rows.filter(existing => existing.accountId === row.accountId && existing.id !== row.id)]
  const reserved = same.filter(protect).length
  let available = Math.max(0, maxRows - reserved)
  return [...same.filter(entry => protect(entry) || available-- > 0), ...other]
}

export function saveDraft(state: StudioState, candidate: Draft): StudioState {
  const record = draft(candidate)
  return record ? { ...state, drafts: insert(state.drafts, record) } : state
}
export function deleteDraft(state: StudioState, accountId: string, id: string): StudioState {
  return { ...state, drafts: state.drafts.filter(row => row.accountId !== accountId || row.id !== id) }
}
export function saveActivity(state: StudioState, value: Activity): StudioState {
  const record = activity(value)
  if (!record) return state
  const existing = state.history.find(row => row.accountId === record.accountId && row.id === record.id)
  if (existing && existing.status !== 'unknown') return state
  const next = record.status === 'published' && !record.source.legacy ? deleteDraft(state, record.accountId, record.source.id) : state
  return { ...next, history: insert(state.history, record, row => row.status === 'unknown') }
}

export function forAccount(state: StudioState, accountId: string): StudioState {
  return { drafts: state.drafts.filter(row => row.accountId === accountId), history: state.history.filter(row => row.accountId === accountId) }
}

// Link only to already-retained, same-account C04 data with compatible provenance and exact media identity.
export function linkedPerformance(record: Activity, analytics: Pick<ContentAnalysis, 'account' | 'provenance' | 'cohort'> | null) {
  if (record.status !== 'published' || !record.mediaId || analytics?.account !== record.accountId || analytics.provenance !== 'simulated') return null
  return analytics.cohort.find(item => item.id === record.mediaId && item.observed) ?? null
}
