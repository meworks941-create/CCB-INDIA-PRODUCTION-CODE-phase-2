import { analyzeContent, prepareContent, type ContentAnalysis } from '../content-intelligence/engine.ts'
import { successPatterns } from '../content-intelligence/patterns.ts'
import { makeContentScenario, contentDemoAsOf } from '../content-intelligence/scenarios.ts'
import { analyzeEngagement, type EngagementAnalysis } from '../engagement/engine.ts'
import { makeEngagementScenario, engagementDemoAsOf } from '../engagement/scenarios.ts'
import { analyzePublishing, preparePublishing, type PublishingAnalysis } from '../publishing-intelligence/engine.ts'
import { makePublishingScenario, publishingDemoAsOf } from '../publishing-intelligence/scenarios.ts'
import { slotLabel } from '../publishing-intelligence/insights.ts'
import { initialContent, verifiedContentPerformance, verifiedCreatorProfile, verifiedInteractions, verifiedMetrics } from '../ccb-data.ts'
import { legacyContentProfile } from '../content-intelligence/adapters.ts'
import { legacyEngagementProfile } from '../engagement/adapters.ts'
import { legacyPublishingProfile } from '../publishing-intelligence/adapters.ts'
import type { AccountMetric } from '../engagement/contracts.ts'

export interface EvidenceAction {
  id: 'content-format' | 'engagement-strength' | 'profile-review' | 'posting-window' | 'publishing-consistency'
  title: string
  description: string
  minutes: number
  opportunity: number
  evidence: number
  group: string
}
const ratio = (a: number, b: number) => b > 0 ? Math.min(1, Math.max(0, (a - b) / b)) : null

export function contentActions(a: ContentAnalysis | null, account: string): EvidenceAction[] {
  if (!a || a.account !== account || a.status !== 'available' || !a.ages.compatible || a.options.basis === 'lifetime') return []
  const pattern = successPatterns(a.cohort, 'views').patterns.find(p => p.key.startsWith('format=') && !p.key.includes(' & ') &&
    p.actionable && p.median !== null && p.restMedian !== null && p.restMedian > 0 &&
    (p.improvement ?? 0) > Math.max(p.mad ?? 0, 0) && (p.relative ?? 0) >= 20)
  if (!pattern) return []
  const opportunity = ratio(pattern.median!, pattern.restMedian!)
  if (opportunity === null) return []
  const format = pattern.attributes[0]
  return [{ id: 'content-format', title: 'Try another post using ' + format.toLowerCase(),
    description: 'This format had stronger typical views than your other comparable posts. Test it with a relevant idea.',
    minutes: 45, opportunity, evidence: .7, group: 'content' }]
}

export function engagementActions(a: EngagementAnalysis | null, account: string): EvidenceAction[] {
  if (!a || a.account !== account || a.status !== 'available' || a.options.definition !== 'reach' || a.current?.state !== 'available' ||
      !a.current.ages.compatible || a.options.basis === 'lifetime' || a.cohortComparison?.state !== 'available') return []
  const change = [a.cohortComparison.saves, a.cohortComparison.shares].find(c =>
    c && c.previous > 0 && c.absolute > 0 && c.relative !== null && c.relative >= 20)
  if (!change) return []
  const opportunity = ratio(change.current, change.previous)
  if (opportunity === null) return []
  return [{ id: 'engagement-strength', title: 'Review posts people saved or shared',
    description: 'Comparable recent posts earned more saves or shares per account reached. Review what readers found useful and test another idea.',
    minutes: 20, opportunity, evidence: .7, group: 'engagement' }]
}

export function profileActions(a: EngagementAnalysis | null, account: string): EvidenceAction[] {
  if (!a || a.account !== account || a.status !== 'available' || a.periodComparison.state !== 'available') return []
  const { current, previous } = a.periodComparison
  if (!current || !previous || current.paidScope !== previous.paidScope) return []
  const cr = current.values.reach, pr = previous.values.reach
  const cv = current.values.profileVisits, pv = previous.values.profileVisits
  if (!cr || !pr || !cv || !pv || cr.availability !== 'available' || pr.availability !== 'available' ||
      cv.availability !== 'available' || pv.availability !== 'available' ||
      cr.metricId !== pr.metricId || cv.metricId !== pv.metricId ||
      cr.value === null || pr.value === null || cv.value === null || pv.value === null ||
      cr.value <= 0 || pr.value <= 0 || pv.value <= 0) return []
  const currentRate = cv.value / cr.value, previousRate = pv.value / pr.value
  if (!(currentRate < previousRate)) return []
  return [{ id: 'profile-review', title: 'Review your profile introduction',
    description: 'Profile visits per reached account decreased compared with the previous period. Review whether your introduction clearly explains your work.',
    minutes: 15, opportunity: Math.min(1, (previousRate - currentRate) / previousRate), evidence: .7, group: 'profile' }]
}

export function publishingActions(a: PublishingAnalysis | null, account: string, hasDeclaredTarget = false): EvidenceAction[] {
  if (!a || a.account !== account || a.status !== 'available') return []
  const result: EvidenceAction[] = []
  const slot = a.recommendation.primary
  if (a.activity.frame?.kind === 'local' && slot && slot.evidence === 'supported-both' && !slot.conflict) {
    result.push({ id: 'posting-window', title: 'Try a supported posting window',
      description: 'Your audience activity and comparable post results both support ' + slotLabel(slot.startMinutes) + ' in ' + a.zone + '.',
      minutes: 20, opportunity: .5, evidence: 1, group: 'timing' })
  }
  const f = a.frequency
  if (hasDeclaredTarget && f.state === 'available' && f.perWeek !== null && f.target !== null && f.target > 0 && f.perWeek < f.target - .5) {
    result.push({ id: 'publishing-consistency', title: 'Plan around your publishing goal',
      description: 'Your recorded posting pace was below your own weekly goal. Choose a manageable plan or adjust your goal.',
      minutes: 20, opportunity: Math.min(1, (f.target - f.perWeek) / f.target), evidence: .7, group: 'routine' })
  }
  return result
}

export type EvidenceExample = 'content-example' | 'engagement-example' | 'posting-example'
/** The same undated local source used by the Creator analytics views. */
export function measuredEvidence(asOf: string) {
  const account = verifiedCreatorProfile.id
  const legacy = verifiedContentPerformance.map(post => {
    const content = initialContent.find(item => item.id === post.id)
    return { id: post.id, title: post.title, format: post.format, date: content?.date ?? null,
      caption: content?.caption ?? null, views: post.views, reach: post.reach, suppliedRate: post.interactionRate }
  })
  const content = legacyContentProfile({ account, label: 'Your account', legacy, reported: [] })
  const get = (label: string) => {
    const metric = verifiedMetrics.find(item => item.label === label)
    return metric ? Number(metric.value.replace(/,/g, '')) : undefined
  }
  const interactionTypes = Object.fromEntries(verifiedInteractions.map(item => [item.label.toLowerCase(), item.value])) as Partial<Record<AccountMetric, number>>
  const engagement = legacyEngagementProfile({ account, label: 'Your account',
    snapshot: { reach: get('Reach'), views: get('Views'), totalInteractions: get('Interactions'),
      profileVisits: get('Profile visits'), followers: verifiedCreatorProfile.followers },
    interactionTypes, content: legacy })
  const contentAnalysis = analyzeContent(prepareContent(content, asOf), { period: 30, basis: 168, scope: 'organic' })
  const engagementAnalysis = analyzeEngagement(engagement, { asOf, period: 30, basis: 168, definition: 'reach', scope: 'organic' })
  const publishing = legacyPublishingProfile({ account, label: 'Your account', content, notes: [] })
  const preparedPublishing = preparePublishing(publishing, asOf)
  const publishingAnalysis = preparedPublishing && analyzePublishing(preparedPublishing, { period: 30, basis: 168, objective: 'views' })
  return [...contentActions(contentAnalysis, account), ...engagementActions(engagementAnalysis, account), ...profileActions(engagementAnalysis, account), ...publishingActions(publishingAnalysis, account)]
}

export function exampleEvidence(source: EvidenceExample) {
  if (source === 'content-example') {
    const profile = makeContentScenario('Balanced content performance')
    const analysis = analyzeContent(prepareContent(profile, contentDemoAsOf), { period: 30, basis: 168, scope: 'organic' })
    return { account: profile.account, asOf: contentDemoAsOf, actions: contentActions(analysis, profile.account) }
  }
  if (source === 'engagement-example') {
    const profile = makeEngagementScenario('Strong save and share intensity')
    const analysis = analyzeEngagement(profile, { asOf: engagementDemoAsOf, period: 30, basis: 168, definition: 'reach', scope: 'organic' })
    return { account: profile.account, asOf: engagementDemoAsOf, actions: [...engagementActions(analysis, profile.account), ...profileActions(analysis, profile.account)] }
  }
  const profile = makePublishingScenario('Strong historical performance slot')
  const prep = preparePublishing(profile, publishingDemoAsOf)
  const analysis = prep && analyzePublishing(prep, { period: 30, basis: 168, objective: 'views' })
  return { account: profile.account, asOf: publishingDemoAsOf, actions: publishingActions(analysis, profile.account, profile.preferences?.postsPerWeek !== undefined) }
}
