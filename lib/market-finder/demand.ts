import { evaluateOpportunity, isOpportunityOpenForApplications, isValidDateOnly } from '../opportunity-intelligence.ts'
import { dayNumber } from '../growth/contracts.ts'
import { bound, clean, isOwner, limits, normalized, stable, type Inputs, type Selector, type Window } from './contracts.ts'
import { days, selector } from './evidence.ts'

export function commercialDemand(input: Inputs) {
  const output = new Map<string, { candidate: Selector; campaigns: number; total: number; share: number; countChange: number | null;
    previousCount: number | null; window: Window; previousWindow: Window | null;
    compatibility: 'compatible' | 'unconfirmed' | 'incompatible'; compatibilitySignal: number | null }>()
  const source = bound(input.demand, input.identity)
  const asOf = dayNumber(input.asOf)
  if (!isOwner(input.identity, input.actorId, input.role) || !source || source.creator?.id !== input.identity.ownerId || !clean(source.scope) ||
      !Array.isArray(source.records) || source.records.length > limits.demand) return output
  const current = days(source.current, asOf)
  if (!current || current[1] !== asOf) return output
  const previous = source.prior ? days(source.prior, asOf) : null
  const comparable = previous && previous[1] <= current[0] && previous[1] - previous[0] === current[1] - current[0]
  const periodKey = (p: { start: string; end: string }) => p.start + '/' + p.end
  const currentKey = periodKey(source.current)
  const priorKey = comparable && source.prior ? periodKey(source.prior) : null
  const accepted = new Map<string, typeof source.records[number]>()
  const conflicts = new Set<string>()
  for (const row of source.records) {
    if (!row?.period || row.access !== 'creator-visible' || row.scope !== source.scope ||
        row.provenance !== (input.identity.mode === 'example' ? 'controlled-example' : 'verified-platform') ||
        !row.campaign || !clean(row.campaign.id) || !selector('commercial', row.campaign.category)) continue
    const period = periodKey(row.period)
    if (period !== currentKey && period !== priorKey) continue
    const measure = period === currentKey ? input.asOf : row.period.end
    const observed = dayNumber(row.observedOn)
    if (!(observed >= dayNumber(row.period.start) && observed <= dayNumber(row.period.end)) ||
        !isOpportunityOpenForApplications(row.campaign, measure)) continue
    if ((row.campaign.endDate && (!isValidDateOnly(row.campaign.endDate) || row.campaign.endDate < measure)) ||
        (row.campaign.startDate && !isValidDateOnly(row.campaign.startDate))) continue
    const key = JSON.stringify([period, row.campaign.id])
    const before = accepted.get(key)
    if (before && JSON.stringify(before.campaign) !== JSON.stringify(row.campaign)) conflicts.add(key)
    else accepted.set(key, row)
  }
  const records = [...accepted].filter(([key]) => !conflicts.has(key)).map(([, value]) => value)
  const old = new Map<string, number>()
  let previousTotal = 0, total = 0
  const groups = new Map<string, { candidate: Selector; campaigns: number; confirmed: number; incompatible: number; score: number }>()
  for (const row of records) {
    const category = normalized(row.campaign.category)
    if (periodKey(row.period) !== currentKey) {
      if (priorKey) { previousTotal++; old.set(category, (old.get(category) ?? 0) + 1) }
      continue
    }
    total++
    const entry = groups.get(category) ?? { candidate: selector('commercial', row.campaign.category)!, campaigns: 0, confirmed: 0, incompatible: 0, score: 0 }
    const choice = selector('commercial', row.campaign.category)!
    if (stable(choice.label, entry.candidate.label) < 0) entry.candidate = choice
    const match = evaluateOpportunity(row.campaign, source.creator, {
      ...source.matching, allowSimulatedEvidence: input.identity.mode === 'example', today: input.asOf,
    })
    entry.campaigns++
    if (match.eligibility === 'ineligible') entry.incompatible++
    if (match.eligibility === 'eligible' && match.score !== null && (match.evidenceCoverage ?? 0) >= 60 &&
        match.knownFactors >= 2) { entry.confirmed++; entry.score += match.score / 100 }
    groups.set(category, entry)
  }
  for (const [category, entry] of groups) {
    const { candidate, campaigns, confirmed, incompatible, score } = entry
    const previousCount = priorKey && source.priorComplete ? old.get(category) ?? 0 : previousTotal && old.has(category) ? old.get(category)! : null
    output.set(category, { candidate, campaigns, total, share: campaigns / total, previousCount,
      window: source.current, previousWindow: previousCount !== null ? source.prior ?? null : null,
      countChange: previousCount === null ? null : campaigns - previousCount,
      compatibility: confirmed ? 'compatible' : incompatible === campaigns ? 'incompatible' : 'unconfirmed',
      compatibilitySignal: confirmed ? score / confirmed : null })
  }
  return output
}
