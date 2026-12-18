import { dimensionLabels, dimensions, qualityConfig, type Dimension, type Indicator, type IndicatorState } from './contracts.ts'
import type { DayEvaluation } from './growth.ts'
import { fmt, signed } from './indicator.ts'
export type OverallState = 'insufficient' | 'no-unusual' | 'investigate'
export const overallLabels: Record<OverallState, string> = {
  insufficient: 'Insufficient evidence to assess',
  'no-unusual': 'Available observations show no unusual patterns under the evaluated rules',
  investigate: 'Some observed patterns deserve investigation',
}
const assessed: IndicatorState[] = ['available', 'no-unusual', 'investigate']
/** State of a family: its most informative member (investigate > no-unusual > available > the rest). */
function familyState(members: readonly Indicator[]): IndicatorState {
  const order: IndicatorState[] = ['investigate', 'no-unusual', 'available', 'incompatible', 'invalid', 'insufficient', 'unavailable']
  return order.find(s => members.some(m => m.state === s)) ?? 'unavailable'
}
export interface Finding {
  id: string
  family: string
  dimension: Dimension
  kind: 'investigate' | 'context' | 'limitation'
  title: string
  evidence: { label: string; value: string }[]
  period: string
  baseline: string | null
  coverage: string
  interpretation: string
  alternatives: string[]
  investigation: string
  limitations: string[]
  provenance: string
}
/**
 * Evidence synthesis without a weighted score. Correlated indicators are grouped into families and counted once. The overall
 * state depends only on screening checks: descriptive context alone never yields a reassuring result.
 */
export function synthesize(indicators: readonly Indicator[], days: readonly DayEvaluation[]) {
  const families = new Map<string, Indicator[]>()
  for (const i of indicators) families.set(i.family, [...families.get(i.family) ?? [], i])
  const summaries = dimensions.map(d => {
    // A family containing screening checks is summarized by its checks, so descriptive context cannot stand in for a check.
    const fams = [...families].filter(([, m]) => m[0].dimension === d).map(([family, m]) => { const checks = m.filter(i => i.kind === 'check')
      return { family, state: familyState(checks.length ? checks : m), members: m } })
    return { dimension: d, label: dimensionLabels[d], families: fams.length, indicators: fams.reduce((s, f) => s + f.members.length, 0),
      available: fams.filter(f => assessed.includes(f.state)).length, unavailable: fams.filter(f => !assessed.includes(f.state)).length,
      investigate: fams.filter(f => f.state === 'investigate').length,
      // Families whose screening checks were actually evaluated; descriptive or coverage availability is not screening.
      screened: fams.filter(f => f.state === 'no-unusual' || f.state === 'investigate').length, notable: fams.filter(f => f.members.some(m => m.notable)).length,
      limitations: [...new Set(fams.filter(f => !assessed.includes(f.state)).map(f => f.members[0].interpretation))].slice(0, 3),
      actions: [...new Set(fams.filter(f => f.state === 'investigate').map(f => f.members.find(m => m.state === 'investigate')!.action))] }
  })
  const checks = [...families].filter(([, m]) => m.some(i => i.kind === 'check')).map(([family, m]) => ({ family, state: familyState(m.filter(i => i.kind === 'check')) }))
  const evaluated = checks.filter(c => c.state === 'no-unusual' || c.state === 'investigate')
  // A reassuring state needs the core follower-series screening; minor consistency checks alone cannot provide it.
  const core = indicators.find(i => i.id === 'growth-screening'), coreEvaluated = !!core && (core.state === 'no-unusual' || core.state === 'investigate')
  const overall: OverallState = evaluated.some(c => c.state === 'investigate') ? 'investigate' : coreEvaluated ? 'no-unusual' : 'insufficient'
  const scope = indicators.filter(i => i.kind === 'check' && (i.state === 'no-unusual' || i.state === 'investigate')).map(i => i.metric + ' (' + i.window + ')')
  const notEvaluated = indicators.filter(i => i.kind === 'check' && !(i.state === 'no-unusual' || i.state === 'investigate')).map(i => i.metric)
  return { overall, overallLabel: overallLabels[overall], scope: [...new Set(scope)], notEvaluated: [...new Set(notEvaluated)], summaries, families: [...families.keys()].sort(), findings: findings(indicators, days) }
}
function findings(indicators: readonly Indicator[], days: readonly DayEvaluation[]): Finding[] {
  const out: (Finding & { priority: number })[] = []
  const by = (id: string) => indicators.find(i => i.id === id)
  const cov = (i: Indicator) => (i.sampleCount ?? 0) + ' observations' + (i.coverage !== null ? ' · ' + fmt(100 * i.coverage, 0) + '% coverage' : '')
  const from = (i: Indicator, kind: Finding['kind'], title: string, priority: number, extra: Partial<Finding> = {}) =>
    out.push({ id: 'finding-' + i.id, family: i.family, dimension: i.dimension, kind, title, evidence: i.evidence, period: i.window, baseline: i.baseline, coverage: cov(i), interpretation: i.interpretation,
      alternatives: i.alternatives, investigation: i.action, limitations: i.limitations, provenance: i.provenance, priority, ...extra })
  const screen = by('growth-screening'), persist = by('growth-persistence')
  if (screen?.state === 'investigate') {
    const flagged = days.filter(d => d.flagged), withContext = flagged.filter(d => d.context.posts.some(p => (p.percentile ?? 0) >= qualityConfig.highPerformingPercentile) || d.context.events.length || d.context.posts.some(p => p.paid))
    const repeated = persist?.state === 'investigate'
    const ctx = flagged.map(d => d.date + ': ' + signed(d.change) + (d.context.follows !== null ? ' (follows ' + d.context.follows + ', unfollows ' + d.context.unfollows + ')' : '') +
      (d.context.posts.length ? '; posts ' + d.context.posts.map(p => (p.title ?? p.id) + (p.percentile !== null ? ' at the ' + fmt(p.percentile, 0) + 'th view percentile' : '') + (p.paid ? ', includes paid distribution' : '')).join(', ') : '; no posts recorded') +
      (d.context.events.length ? '; creator context: ' + d.context.events.map(e => e.kind + (e.note ? ' (' + e.note + ')' : '')).join(', ') : '')).slice(0, 4)
    from(screen, 'investigate', repeated ? 'Follower changes were outside your recent range on several days' : 'Recent follower growth differs from your historical baseline', 10, {
      family: 'follower-series', evidence: [...screen.evidence, ...(persist ? persist.evidence.slice(0, 2) : [])],
      interpretation: screen.interpretation + (withContext.length ? ' ' + withContext.length + ' of ' + flagged.length + ' flagged days have recorded content, paid or creator context.' : ' No content, paid or creator context was recorded for these days.') + ' ' + ctx.join(' · '),
      limitations: [...screen.limitations, 'Events occurring together do not show that one caused the other.', 'A creator explanation is context, not independent verification.'] })
  }
  const flow = by('follower-flow')
  if (flow?.state === 'investigate') from(flow, 'investigate', 'The follower balance does not fully reconcile with the available flow records', 20)
  const subset = by('engaged-subset')
  if (subset?.state === 'investigate') from(subset, 'investigate', 'Two engagement metrics disagree with their definitions', 25)
  const comp = indicators.filter(i => i.id.startsWith('composition-') && i.notable)
    .sort((a, b) => Number(b.id.includes('followers-reached')) - Number(a.id.includes('followers-reached')) || (b.values.totalVariation ?? 0) - (a.values.totalVariation ?? 0) || (a.id < b.id ? -1 : 1))[0]
  if (comp) from(comp, 'context', comp.id.includes('followers-reached') ? 'Your reached audience composition differs from your follower audience' : 'Two audience populations differ in composition', 30)
  const conc = by('engagement-top-share')
  if (conc?.notable) from(conc, 'context', 'Engagement is concentrated in a few posts', 35, { evidence: [...conc.evidence.slice(0, 2), ...(by('engagement-hhi')?.evidence ?? [])] })
  const stab = indicators.filter(i => i.id.startsWith('stability-') && i.notable).sort((a, b) => (b.values.totalVariation ?? 0) - (a.values.totalVariation ?? 0) || (a.id < b.id ? -1 : 1))[0]
  if (stab) from(stab, 'context', 'Audience composition changed between comparable reporting periods', 40)
  const excluded = by('data-validation')
  if (excluded?.state === 'invalid') from(excluded, 'limitation', 'Some records were excluded because they did not belong together', 42)
  if (screen && (screen.state === 'insufficient' || screen.state === 'unavailable' || screen.state === 'incompatible' || screen.state === 'invalid'))
    from(screen, 'limitation', 'Available observations are insufficient to evaluate recent growth patterns', 45)
  return out.sort((a, b) => a.priority - b.priority || (a.id < b.id ? -1 : 1)).slice(0, qualityConfig.maxFindings).map(({ priority: _p, ...f }) => f)
}
