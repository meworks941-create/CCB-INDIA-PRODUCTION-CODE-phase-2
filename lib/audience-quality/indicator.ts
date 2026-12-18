import { definitionVersion, type Indicator } from './contracts.ts'
type Required = Pick<Indicator, 'id' | 'dimension' | 'family' | 'kind' | 'metric' | 'definition' | 'algorithm' | 'window' | 'state' | 'interpretation' | 'action'>
/** Fills common indicator fields so every result carries the full evidence contract. */
export function indicator(base: { account: string; provenance: string }, i: Required & Partial<Indicator>): Indicator {
  return { version: definitionVersion, account: base.account, provenance: base.provenance, baseline: null, evidence: [], values: {}, sampleCount: null, coverage: null,
    collectedAt: null, notable: false, alternatives: [], limitations: [], ...i }
}
export const fmt = (v: number | null | undefined, d = 2) => v === null || v === undefined || !Number.isFinite(v) ? 'Unavailable' : v.toLocaleString('en-IN', { maximumFractionDigits: d })
export const pct = (v: number | null | undefined, d = 1) => v === null || v === undefined ? 'Unavailable' : fmt(100 * v, d) + '%'
export const signed = (v: number, d = 0) => (v > 0 ? '+' : v < 0 ? '\u2212' : '') + fmt(Math.abs(v), d)
