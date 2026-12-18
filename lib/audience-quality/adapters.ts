import type { AudienceProfile } from '../audience/contracts.ts'
import type { EngagementProfile } from '../engagement/contracts.ts'
import type { ContentProfile } from '../content-intelligence/contracts.ts'
import type { QualityProfile } from './contracts.ts'
/**
 * Wraps the existing measured Wealthcrafter adapters (C02 audience, C03 engagement, C04 content). There is no dated follower
 * history, so growth is null; nothing is fabricated and no authenticity figure is produced.
 */
export function legacyQualityProfile(input: { account: string; label: string; audience: AudienceProfile; engagement: EngagementProfile; content: ContentProfile; notes: readonly string[] }): QualityProfile {
  return { account: input.account, provenance: 'measured', label: input.label, growth: null, audience: input.audience, engagement: input.engagement, content: input.content, events: [], notes: input.notes }
}
