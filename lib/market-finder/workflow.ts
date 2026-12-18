import { readExperiments, validateExperiment, type Experiment } from '../content-experiments/contracts.ts'
import { dayNumber, isoDay } from '../growth/contracts.ts'
import { isOwner, type Inputs } from './contracts.ts'
import { evaluateMarkets, type Opportunity, type Proposal } from './engine.ts'

export function marketExperimentId(row: Opportunity, accountId: string) {
  // Include exact comparison semantics in the hash. Two repeated approvals of the same comparison share an ID.
  const key = JSON.stringify([accountId, row.id, row.experiment])
  let value = 2166136261
  for (let i = 0; i < key.length; i++) value = Math.imul(value ^ key.charCodeAt(i), 16777619)
  return 'c17-' + (value >>> 0).toString(16)
}

export function confirmMarketExperiment(input: Inputs, id: string, approved: boolean, records: unknown,
  dates: { start: string; end: string; target: number }, reviewed?: Proposal) {
  if (!approved || !isOwner(input.identity, input.actorId, input.role) || !input.connected)
    return { ok: false, reason: 'Review and confirm the current opportunity first.' } as const
  const row = evaluateMarkets(input).groups.flatMap(g => g.opportunities).find(x => x.id === id)
  if (!row?.experiment) return { ok: false, reason: 'Comparable evidence for this proposal is no longer available.' } as const
  const proposal = row.experiment
  if (reviewed && JSON.stringify(reviewed) !== JSON.stringify(proposal))
    return { ok: false, reason: 'This comparison changed. Reopen the review before creating it.' } as const
  if (dayNumber(dates.start) < dayNumber(input.asOf)) return { ok: false, reason: 'Choose a start date from today onward.' } as const
  const idForExperiment = marketExperimentId(row, input.identity.accountId)
  const entry: Experiment = {
    id: idForExperiment, account: input.identity.accountId, name: ('Explore ' + row.choice.label).slice(0, 80),
    hypothesis: 'Compare ' + proposal.variants[1].label + ' with ' + proposal.variants[0].label + '. ' + proposal.constraint,
    dimension: proposal.dimension, metric: proposal.metric, start: dates.start, end: dates.end,
    age: proposal.age, scope: proposal.scope, target: dates.target, variants: proposal.variants,
    assignments: [], status: 'collecting', revision: 1, created: input.now, updated: input.now,
  }
  const error = validateExperiment(entry)
  if (error) return { ok: false, reason: error } as const
  const current = readExperiments(records)
  const existing = current.find(e => e.id === entry.id)
  const state = (list: Experiment[]) => ({ version: 1 as const, records: list })
  if (existing) return existing.account === entry.account
    ? { ok: true, created: false, entry: existing, state: state(current) } as const
    : { ok: false, reason: 'An experiment already uses this reference.' } as const
  if (current.length >= 200) return { ok: false, reason: 'The Experiment Lab list is full.' } as const
  return { ok: true, created: true, entry, state: state([...current, entry]) } as const
}

export const suggestedDates = (today: string) => ({ start: today, end: isoDay(dayNumber(today) + 21), target: 3 })
