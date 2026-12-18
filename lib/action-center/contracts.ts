export const actionSources = ['C08', 'C09', 'C11', 'C12', 'C13', 'C14', 'C15'] as const
export type ActionSource = typeof actionSources[number]
export type Actionability = 'creator-action' | 'blocked' | 'awaiting' | 'informational'
export type ActionCategory = 'requires-action' | 'upcoming' | 'overdue' | 'blocked' | 'awaiting' | 'informational' | 'resolved'
export type ActionDestination = 'Growth & experiments' | 'Content Studio' | 'Content Calendar' | 'My Applications' | 'Brand Opportunities' | 'Collaborations' | 'My Portfolio' | 'Reports'

export type ActionCandidate = {
  ownerId: string
  source: ActionSource
  entityType: string
  entityId: string
  kind: string
  /** A new occurrence key is required when the same kind of action can recur. */
  occurrenceId?: string
  title: string
  description: string
  actionability: Actionability
  deadline?: string
  timezone?: string
  sourcePriority?: number
  critical?: boolean
  destination: ActionDestination
  sourceRevision?: string
}

export type ActionRecord = ActionCandidate & {
  id: string
  createdAt: string
  updatedAt: string
  readAt: string | null
  snoozedUntil: string | null
  dismissedAt: string | null
  resolvedAt: string | null
  lastReminderKey: string | null
}

export type ActionState = {
  version: 1
  ownerId: string
  revision: number
  actions: ActionRecord[]
  resolved: ActionRecord[]
}

export type ExclusionCode = 'owner-mismatch' | 'invalid-source' | 'invalid-destination' | 'invalid-identity' | 'invalid-content' | 'invalid-deadline' | 'duplicate'
export type ExtractionResult = { candidates: ActionCandidate[]; exclusions: Partial<Record<ExclusionCode, number>> }

export type ActionPreferences = {
  version: 1
  ownerId: string
  enabledSources: ActionSource[]
  enabledCategories: Exclude<ActionGroup, 'resolved' | 'informational'>[]
  informationalUpdates: boolean
  deadlineReminders: boolean
  reminderLeadHours: 12 | 24 | 48 | 72
  updatedAt: string
}

export type ActionGroup = 'requires-attention' | 'upcoming' | 'awaiting-response' | 'informational' | 'resolved'
export type PrioritizedAction = { action: ActionRecord; group: ActionGroup; urgencyLabel: string; remainingMs: number | null; visible: boolean; notificationEligible: boolean; reminderActive: boolean; reminderDue: boolean }
export type ActionSummaryCounts = { actionable: number; unread: number; awaiting: number }

export const supportedDestinations: Readonly<Record<ActionSource, readonly ActionDestination[]>> = {
  C08: ['Growth & experiments'], C09: ['Growth & experiments'], C11: ['Content Studio', 'Content Calendar'],
  C12: ['My Applications', 'Brand Opportunities'], C13: ['Collaborations'], C14: ['My Portfolio'], C15: ['Reports'],
}
