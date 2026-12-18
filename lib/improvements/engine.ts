import { dayNumber, retention } from '../growth/contracts.ts'
import { eventTime } from '../market-finder/evidence.ts'
import { adjustedShortfall, adjacent, priority, progress, robustSummary, severityOf, shortfall, trend } from './math.ts'
import { families, finite, policy, policyVersion, sourceFamily, stable, validOwner, validText, workflowSources,
  type DiagnosticInput, type Family, type Grade, type Observation, type Reference, type SeriesDefinition, type Window } from './contracts.ts'

export const findingId = (input: DiagnosticInput, d: SeriesDefinition) =>
  JSON.stringify([policyVersion, input.identity.ownerId, input.identity.accountId, d.family, d.metric.id, d.cohort, d.scope])
const windowId = (w: Window) => w.start + '/' + w.end
const width = (w: Window) => dayNumber(w.end) - dayNumber(w.start)
const validWindow = (w: Window, asOf: number) => dayNumber(w?.start) >= asOf - retention && dayNumber(w?.end) <= asOf && width(w) > 0
const clip = (value: number) => Math.max(0, Math.min(1, value))
type Bucket = { window: Window; units: Map<string, Observation>; conflicts: Set<string> }
type Period = { window: Window; value: number | null; n: number; coverage: number; description: ReturnType<typeof robustSummary> }
type Group = { id: string; definition: SeriesDefinition; periods: Map<string, Bucket>; signature: string; incompatible: boolean }

function supports(input: DiagnosticInput, row: Observation) {
  const d = row?.definition
  if (!d || !Object.hasOwn(sourceFamily, d.source) || !sourceFamily[d.source].includes(d.family) || !validText(row.unitId) ||
    !validText(d.cohort) || !validText(d.scope) || !validText(d.label) || !validText(d.metric?.id) || !validText(d.metric.label) ||
    !['%', 'count', 'days', 'minutes'].includes(d.metric.unit) || !['higher', 'lower'].includes(d.metric.direction) ||
    !finite(d.metric.practical) || d.metric.practical < 0 || !finite(d.metric.absoluteScale) || d.metric.absoluteScale <= 0 ||
    !Object.hasOwn(policy.support, d.unitOfAnalysis) || !['scalar', 'median'].includes(d.aggregation) ||
    !['applicable', 'inapplicable'].includes(d.persistence) || !['creator', 'shared', 'investigate'].includes(d.action)) return false
  const expected = input.identity.mode === 'example' ? ['controlled-example'] : [workflowSources.has(d.source) ? 'workflow' : 'measured']
  return row.ownerId === input.identity.ownerId && row.accountId === input.identity.accountId && expected.includes(row.provenance) &&
    (input.connected || workflowSources.has(d.source))
}

export function resolveObservations(input: DiagnosticInput) {
  const groups = new Map<string, Group>()
  const exclusions: Record<string, number> = {}
  const exclude = (reason: string) => { exclusions[reason] = (exclusions[reason] ?? 0) + 1 }
  const now = eventTime(input.now), asOf = dayNumber(input.asOf)
  if (!validOwner(input) || !Number.isFinite(now) || !Number.isFinite(asOf) || asOf > Math.floor((now + 19800000) / 86400000) ||
      !Array.isArray(input.observations) || input.observations.length > policy.limits.observations)
    return { groups, exclusions, allowed: false }
  for (const row of input.observations) {
    if (!supports(input, row)) { exclude('invalid-source'); continue }
    if (!validWindow(row.window, asOf)) { exclude('missing-incompatible-or-expired-window'); continue }
    const at = eventTime(row.observedAt)
    const observedDay = dayNumber(row.observedAt?.slice(0, 10))
    if (!(at <= now && observedDay >= dayNumber(row.window.end) - 1 && observedDay >= asOf - retention)) {
      exclude('invalid-observation-time')
      continue
    }
    const sample = row.sample
    if (sample && (!Number.isSafeInteger(sample.known) || !Number.isSafeInteger(sample.applicable) ||
        sample.known < 0 || sample.applicable < 1 || sample.known > sample.applicable)) { exclude('invalid-denominator'); continue }
    const d = row.definition
    if (row.value !== null && (!finite(row.value) || d.family !== 'growth' && row.value < 0)) { exclude('invalid-value'); continue }
    const key = findingId(input, d)
    const groupKey = JSON.stringify([key, d.source])
    const signature = JSON.stringify([d.unitOfAnalysis, d.metric.unit, d.metric.direction, d.metric.practical, d.metric.absoluteScale,
      d.aggregation, d.persistence, d.action, d.target ?? null, d.experiment ?? null])
    const group = groups.get(groupKey) ?? { id: key, definition: d, periods: new Map(), signature, incompatible: false }
    if (group.signature !== signature) group.incompatible = true
    const periodKey = windowId(row.window)
    const bucket: Bucket = group.periods.get(periodKey) ?? { window: row.window, units: new Map(), conflicts: new Set() }
    const prior = bucket.units.get(row.unitId)
    if (prior) {
      if (prior.value !== row.value || prior.eligible !== row.eligible ||
        prior.sample?.known !== sample?.known || prior.sample?.applicable !== sample?.applicable) bucket.conflicts.add(row.unitId)
      else exclude('duplicate-unit')
    } else bucket.units.set(row.unitId, row)
    group.periods.set(periodKey, bucket)
    groups.set(groupKey, group)
  }
  return { groups, exclusions, allowed: true }
}

function periodOf(bucket: Bucket, d: SeriesDefinition): Period {
  let known = 0, applicable = 0
  const values: number[] = []
  for (const row of bucket.units.values()) {
    applicable += row.sample?.applicable ?? 1
    if (bucket.conflicts.has(row.unitId) || !row.eligible || row.value === null || row.sample?.known === 0) continue
    known += row.sample?.known ?? 1
    values.push(row.value)
  }
  const description = robustSummary(values)
  const value = d.aggregation === 'scalar' ? values.length === 1 ? values[0] : null : description.median
  return { window: bucket.window, value, n: value === null ? 0 : known, coverage: applicable ? known / applicable : 0, description }
}

function analyzeGroup(group: Group) {
  const d = group.definition
  const periods = [...group.periods.values()].map(bucket => periodOf(bucket, d)).sort((a, b) => stable(a.window.end, b.window.end) || stable(a.window.start, b.window.start))
  const current = periods.at(-1)!
  const earlier = periods.slice(0, -1).filter(p => p.value !== null && p.window.end <= current.window.start && width(p.window) === width(current.window))
  const previous = earlier.at(-1) ?? null
  let baseline: Reference | null = d.target?.reference ?? (previous?.value != null ? { direction: d.metric.direction, value: previous.value } : null)
  if (baseline && !shortfall(0, baseline)) baseline = null
  const measurement = current.value !== null && baseline ? shortfall(current.value, baseline) : null
  const meaningful = !!measurement && measurement.positive > 0 && measurement.positive >= d.metric.practical
  const comparable = periods.filter(p => p.value !== null && width(p.window) === width(current.window))
    .map(p => ({ ...p, value: p.value! }))
  const trendValue = d.persistence === 'applicable' && current.value !== null ? trend(comparable, d.metric) : null
  const thresholds = policy.support[d.unitOfAnalysis]
  const baselineN = d.target ? null : previous?.n ?? 0
  const content = d.unitOfAnalysis === 'post'
  const adjusted = content ? adjustedShortfall(current.n, measurement?.relative ?? null, policy.regularization) : null
  const measurementCoverage = d.target ? current.coverage : Math.min(current.coverage, previous?.coverage ?? 0)
  const independentSupport = d.unitOfAnalysis === 'period'
    ? d.persistence === 'applicable' ? (trendValue?.transitions ?? 0) + Number(current.value !== null) : comparable.length
    : current.n
  const reliability = !baseline || current.value === null ? null : measurementCoverage * (content
    ? Math.min(adjusted?.factor ?? 0, d.target ? 1 : clip((baselineN ?? 0) / thresholds))
    : clip(independentSupport / thresholds))
  const score = priority(measurement ? severityOf(measurement, d.metric) : null, reliability,
    trendValue?.consistency ?? null, d.action === 'creator' ? 1 : d.action === 'shared' ? .5 : 0, d.persistence === 'applicable')
  let grade: Grade = 'Insufficient evidence'
  if (measurement && measurementCoverage >= policy.coverage && !group.incompatible) {
    if (!meaningful) grade = 'No detected shortfall'
    else if (content && current.n < 3) grade = 'Exploratory investigation'
    else if (independentSupport >= thresholds && (baselineN === null || !content || baselineN >= thresholds) &&
      (score.coverage ?? 0) >= policy.coverage &&
      (d.persistence !== 'applicable' || trendValue?.persistent) && d.action !== 'investigate') grade = 'Supported finding'
    else grade = 'Limited evidence'
  }
  return { id: group.id, definition: d, current, previous, periods, baseline, measurement, measurementCoverage, adjusted,
    trend: trendValue, score, grade, meaningful, supportingSources: [d.source] }
}

const order: readonly Grade[] = ['Supported finding', 'Limited evidence', 'Exploratory investigation', 'Insufficient evidence', 'No detected shortfall']
const compareFindings = (a: Finding, b: Finding) => order.indexOf(a.grade) - order.indexOf(b.grade) ||
  (b.score.priority ?? -1) - (a.score.priority ?? -1) || stable(a.id, b.id) || stable(a.definition.source, b.definition.source)
export type Finding = ReturnType<typeof analyzeGroup>
export function evaluateImprovements(input: DiagnosticInput) {
  const resolved = resolveObservations(input)
  const sorted = [...resolved.groups.values()].filter(g => !g.incompatible).sort((a, b) => stable(a.id, b.id) || stable(a.definition.source, b.definition.source))
  const bounded = families.flatMap(family => sorted.filter(g => g.definition.family === family).slice(0, Math.floor(policy.limits.series / families.length)))
  const indexed = new Map<string, Finding>()
  for (const candidate of bounded) {
    const next = analyzeGroup(candidate)
    const prior = indexed.get(next.id)
    if (!prior) indexed.set(next.id, next)
    else {
      const chosen = compareFindings(prior, next) <= 0 ? prior : next
      indexed.set(next.id, { ...chosen, supportingSources: [...new Set([...prior.supportingSources, ...next.supportingSources])].sort(stable) })
    }
  }
  const all = [...indexed.values()].sort(compareFindings)
  const groups = families.map(family => ({ family, findings: all.filter(x => x.definition.family === family &&
    x.grade !== 'Insufficient evidence' && x.grade !== 'No detected shortfall').slice(0, policy.limits.findings) })).filter(g => g.findings.length)
  const unavailable: Family[] = families.filter(f => !all.some(row => row.definition.family === f && row.grade !== 'Insufficient evidence'))
  return { groups, all, unavailable, exclusions: resolved.exclusions, allowed: resolved.allowed }
}

const guidance: Record<Family, string> = {
  content: 'Compare a revised content variation with your usual approach. Keep the format and measurement window consistent.',
  engagement: 'Review the posts in the comparison and test one change that fits the measured interaction objective.',
  alignment: 'Review the explicit audience preference and try a small adjustment to the corresponding content allocation.',
  growth: 'Review the earlier comparable periods and test one change you can repeat.',
  publishing: 'Review upcoming publishing commitments against the time you have available.',
  strategy: 'Try a small alternate topic or format only if it fits your diversification objective.',
  collaboration: 'Review dependencies, revision requirements and capacity with the relevant collaborator.',
  campaign: 'Review agreed KPI definitions and delivery constraints before planning the next campaign.',
}
export function explainFinding(finding: Finding) {
  const { definition: d, current, baseline, measurement } = finding
  const show = (x: number | null) => x === null ? 'Unavailable' : x.toLocaleString('en-IN', { maximumFractionDigits: 2 }) +
    (d.metric.unit === '%' ? '%' : d.metric.unit === 'count' ? '' : ' ' + d.metric.unit)
  const reference = baseline ? baseline.direction === 'range' ? show(baseline.lower) + ' to ' + show(baseline.upper) : show(baseline.value) : 'Unavailable'
  const absolute = measurement ? d.metric.unit === '%' ? measurement.absolute.toLocaleString('en-IN', { maximumFractionDigits: 2 }) + ' percentage points' : show(measurement.absolute) : null
  const relative = measurement?.relative == null ? null : (100 * measurement.relative).toLocaleString('en-IN', { maximumFractionDigits: 1 }) + '%'
  const comparisonNote = d.target?.kind === 'creator-target' ? 'Your configured target' : d.target?.kind === 'agreed-kpi' ? 'Agreed KPI reference'
    : d.target ? 'Applicable workflow reference' : 'Earlier comparable observation'
  return { title: d.label, current: show(current.value), reference, absolute, relative, comparisonNote,
    next: guidance[d.family], metric: d.metric.label,
    limitation: finding.grade === 'No detected shortfall' ? 'The current comparison shows no material shortfall. It does not establish the cause of the change.'
      : finding.grade === 'Supported finding'
      ? 'The comparison describes observed results. It does not establish the cause.'
      : 'Available evidence supports a closer look. It is too limited for a strong conclusion.',
  }
}
export function progressFor(finding: Finding | undefined, anchor: Window) {
  if (!finding || finding.current.value === null) return { state: 'No longer supported', measurement: null }
  const original = finding.periods.find(p => p.window.start === anchor.start && p.window.end === anchor.end && p.value !== null)
  if (!original || original.coverage < policy.coverage) return { state: 'No longer supported', measurement: null }
  if (finding.current.window.start < original.window.end || width(finding.current.window) !== width(original.window) ||
    finding.current.coverage < policy.coverage || finding.current.n < policy.support[finding.definition.unitOfAnalysis] && finding.definition.unitOfAnalysis === 'post')
    return { state: 'Awaiting comparable evidence', measurement: null }
  const measurement = progress(original.value!, finding.current.value, finding.definition.metric)
  return { state: measurement?.state ?? 'Awaiting comparable evidence', measurement }
}
