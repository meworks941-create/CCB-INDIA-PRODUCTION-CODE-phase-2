import type { Metric as ExperimentMetric } from '../content-experiments/contracts.ts'
import type { MediaFormat } from '../content-intelligence/contracts.ts'
export const families = ['content', 'engagement', 'alignment', 'growth', 'publishing', 'strategy', 'collaboration', 'campaign'] as const
export type Family = typeof families[number]
export const familyLabels: Record<Family, string> = {
  content: 'Content performance', engagement: 'Audience engagement', alignment: 'Audience alignment', growth: 'Growth performance',
  publishing: 'Publishing consistency', strategy: 'Content strategy', collaboration: 'Collaboration performance', campaign: 'Campaign performance',
}
export type Source = 'C01' | 'C02' | 'C03' | 'C04' | 'C05' | 'C07' | 'C08' | 'C11' | 'C13' | 'C15' | 'C17'
export type Window = { start: string; end: string }
export type Identity = { ownerId: string; accountId: string; mode: 'account' | 'example' }
export type Direction = 'higher' | 'lower' | 'range'
export type Reference = { direction: 'higher' | 'lower'; value: number } | { direction: 'range'; lower: number; upper: number }
export type Metric = {
  id: string
  label: string
  unit: '%' | 'count' | 'days' | 'minutes'
  direction: 'higher' | 'lower'
  practical: number
  absoluteScale: number
}
export type Intervention = { metric: ExperimentMetric; age: 24 | 168;
  scope: 'organic' | 'organic-and-paid'; candidate: string; control: string } &
  ({ dimension: 'category' } | { dimension: 'format'; candidateFormat: MediaFormat; controlFormat: MediaFormat })
export type SeriesDefinition = {
  family: Family; source: Source; metric: Metric; cohort: string; label: string; scope: string;
  unitOfAnalysis: 'post' | 'period' | 'audience' | 'commitment' | 'deliverable' | 'obligation'
  aggregation: 'median' | 'scalar'
  persistence: 'applicable' | 'inapplicable'
  target?: { kind: 'creator-target' | 'agreed-kpi' | 'reference'; reference: Reference }
  action: 'creator' | 'shared' | 'investigate'
  experiment?: Intervention
}
export type Observation = {
  ownerId: string; accountId: string; provenance: 'measured' | 'workflow' | 'controlled-example'
  definition: SeriesDefinition; unitId: string; window: Window; observedAt: string;
  value: number | null; eligible: boolean; sample?: { known: number; applicable: number }
}
export type DiagnosticInput = {
  identity: Identity; actorId: string; role: 'creator' | 'brand'; connected: boolean; asOf: string; now: string;
  observations: readonly Observation[];
}
export type Grade = 'Supported finding' | 'Limited evidence' | 'Exploratory investigation' | 'Insufficient evidence' | 'No detected shortfall'
export const policyVersion = 1
export const policy = {
  regularization: 5, coverage: .60, severityScale: .40, limits: { observations: 18000, series: 160, findings: 5 },
  support: { post: 5, period: 4, audience: 1, commitment: 3, deliverable: 3, obligation: 3 },
} as const
export const sourceFamily: Record<Source, readonly Family[]> = {
  C01: ['growth'], C02: ['alignment'], C03: ['engagement'], C04: ['content', 'engagement', 'strategy'],
  C05: ['publishing'], C07: ['growth'], C08: ['publishing'], C11: ['publishing'],
  C13: ['collaboration'], C15: ['campaign'], C17: ['alignment'],
}
export const workflowSources = new Set<Source>(['C08', 'C11', 'C13', 'C15'])
export const validText = (x: unknown, limit = 180): x is string => typeof x === 'string' && !!x.trim() && x.length <= limit && !/[\p{Cc}\p{Cf}]/u.test(x)
export const validOwner = ({ identity, actorId, role }: Pick<DiagnosticInput, 'identity' | 'actorId' | 'role'>) =>
  role === 'creator' && validText(identity?.ownerId) && validText(identity.accountId) && identity.ownerId === actorId &&
  ['account', 'example'].includes(identity.mode)
export const stable = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0
export const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0)
export const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
