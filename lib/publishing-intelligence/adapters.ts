import type { ContentProfile, PublishingProfile } from './contracts.ts'
/**
 * Wraps the local Wealthcrafter sample without inventing records. The workspace holds no hourly online-followers records and no
 * timestamped publication history, so activity is empty, publishing coverage is unknown, and only explanatory notes are carried.
 */
export function legacyPublishingProfile(input: { account: string; label: string; content: ContentProfile; notes: readonly string[] }): PublishingProfile {
  return { account: input.account, provenance: 'measured', label: input.label, activity: [], content: input.content, publishingCoverage: null, preferences: null, notes: input.notes }
}
