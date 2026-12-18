import { isDateOnly, validTimezone, updateAvailabilitySettings } from '../collaborations/scheduling.ts'
import type { AvailabilitySettings } from '../professional-data.ts'
import type { ActionGroup, ActionPreferences, ActionSource } from './contracts.ts'
import { actionSources } from './contracts.ts'

export const reminderLeadOptions = [12, 24, 48, 72] as const
export const supportedAccountTimezones = ['Asia/Kolkata', 'UTC', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'America/New_York'] as const
export const notificationCategories = ['requires-attention', 'upcoming', 'awaiting-response'] as const satisfies readonly Exclude<ActionGroup, 'resolved' | 'informational'>[]

export function defaultActionPreferences(ownerId: string, now = '2026-01-01T00:00:00.000Z'): ActionPreferences {
  return { version: 1, ownerId, enabledSources: [...actionSources], enabledCategories: [...notificationCategories], informationalUpdates: false, deadlineReminders: false, reminderLeadHours: 24, updatedAt: now }
}

export function restoreActionPreferences(raw: unknown, ownerId: string): ActionPreferences {
  const fallback = defaultActionPreferences(ownerId)
  if (!raw || typeof raw !== 'object') return fallback
  const value = raw as Partial<ActionPreferences>
  if (value.version !== 1 || value.ownerId !== ownerId || !Array.isArray(value.enabledSources) ||
      typeof value.informationalUpdates !== 'boolean' || typeof value.deadlineReminders !== 'boolean' ||
      !reminderLeadOptions.includes(value.reminderLeadHours as typeof reminderLeadOptions[number]) ||
      typeof value.updatedAt !== 'string' || !Number.isFinite(Date.parse(value.updatedAt))) return fallback
  const sources = [...new Set(value.enabledSources.filter((item): item is ActionSource => actionSources.includes(item as ActionSource)))]
  const restoredCategories = value.enabledCategories ?? [...notificationCategories]
  if (!Array.isArray(restoredCategories)) return fallback
  const categories = [...new Set(restoredCategories.filter((item): item is Exclude<ActionGroup, 'resolved' | 'informational'> => notificationCategories.includes(item as Exclude<ActionGroup, 'resolved' | 'informational'>)))]
  if (sources.length !== value.enabledSources.length || categories.length !== restoredCategories.length) return fallback
  return { version: 1, ownerId, enabledSources: sources, informationalUpdates: value.informationalUpdates,
    enabledCategories: categories,
    deadlineReminders: value.deadlineReminders, reminderLeadHours: value.reminderLeadHours as ActionPreferences['reminderLeadHours'],
    updatedAt: new Date(value.updatedAt).toISOString() }
}

export type PreferencePatch = Partial<Pick<ActionPreferences, 'enabledSources' | 'enabledCategories' | 'informationalUpdates' | 'deadlineReminders' | 'reminderLeadHours'>>
export type SettingsUpdateResult = { ok: true; value: ActionPreferences; changedFields: string[] } | { ok: false; reason: 'owner-mismatch' | 'unsupported-setting' | 'invalid-preference' }

/** A05. Mutations are allowlisted, owner-bound, validated, and preserve every unrelated field. */
export function updateActionPreferences(input: { ownerId: string; actorId: string; current: ActionPreferences; patch: Record<string, unknown>; now: string }): SettingsUpdateResult {
  if (input.actorId !== input.ownerId || input.current.ownerId !== input.ownerId) return { ok: false, reason: 'owner-mismatch' }
  if (!input.now || !Number.isFinite(Date.parse(input.now))) return { ok: false, reason: 'invalid-preference' }
  const allowed = new Set(['enabledSources', 'enabledCategories', 'informationalUpdates', 'deadlineReminders', 'reminderLeadHours'])
  if (Object.keys(input.patch).some(key => !allowed.has(key))) return { ok: false, reason: 'unsupported-setting' }
  const next = { ...input.current }
  const changed: string[] = []
  if (Object.hasOwn(input.patch, 'enabledSources')) {
    const value = input.patch.enabledSources
    if (!Array.isArray(value) || value.some(source => !actionSources.includes(source as ActionSource)) || new Set(value).size !== value.length) return { ok: false, reason: 'invalid-preference' }
    const normalized = [...value] as ActionSource[]
    if (JSON.stringify(normalized) !== JSON.stringify(input.current.enabledSources)) { next.enabledSources = normalized; changed.push('enabledSources') }
  }
  if (Object.hasOwn(input.patch, 'enabledCategories')) {
    const value = input.patch.enabledCategories
    if (!Array.isArray(value) || value.some(category => !notificationCategories.includes(category as Exclude<ActionGroup, 'resolved' | 'informational'>)) || new Set(value).size !== value.length) return { ok: false, reason: 'invalid-preference' }
    const normalized = [...value] as Exclude<ActionGroup, 'resolved' | 'informational'>[]
    if (JSON.stringify(normalized) !== JSON.stringify(input.current.enabledCategories)) { next.enabledCategories = normalized; changed.push('enabledCategories') }
  }
  for (const key of ['informationalUpdates', 'deadlineReminders'] as const) if (Object.hasOwn(input.patch, key)) {
    const value = input.patch[key]
    if (typeof value !== 'boolean') return { ok: false, reason: 'invalid-preference' }
    if (value !== input.current[key]) { next[key] = value; changed.push(key) }
  }
  if (Object.hasOwn(input.patch, 'reminderLeadHours')) {
    const value = input.patch.reminderLeadHours
    if (!reminderLeadOptions.includes(value as typeof reminderLeadOptions[number])) return { ok: false, reason: 'invalid-preference' }
    if (value !== input.current.reminderLeadHours) { next.reminderLeadHours = value as ActionPreferences['reminderLeadHours']; changed.push('reminderLeadHours') }
  }
  return { ok: true, changedFields: changed, value: changed.length ? { ...next, updatedAt: new Date(input.now).toISOString() } : input.current }
}

/** Creator timezone is C13-owned. This adapter uses its validated mutation boundary instead of copying timezone state. */
export function updateCreatorTimezone(input: { ownerId: string; actorId: string; current: AvailabilitySettings; timezone: string }):
  { ok: true; value: AvailabilitySettings; changed: boolean } | { ok: false; reason: string } {
  if (!supportedAccountTimezones.includes(input.timezone as typeof supportedAccountTimezones[number]) || !validTimezone(input.timezone)) return { ok: false, reason: 'invalid-timezone' }
  const result = updateAvailabilitySettings({ current: input.current, next: { ...input.current, timezone: input.timezone },
    actor: { role: 'creator', id: input.actorId }, ownerCreatorId: input.ownerId })
  if (!result.ok) return { ok: false, reason: result.reason }
  return { ok: true, value: result.value, changed: input.current.timezone !== result.value.timezone }
}

export function validSettingsTimestamp(value: unknown): value is string { return typeof value === 'string' && Number.isFinite(Date.parse(value)) }
export function validSettingsDate(value: unknown): value is string { return typeof value === 'string' && isDateOnly(value) }
