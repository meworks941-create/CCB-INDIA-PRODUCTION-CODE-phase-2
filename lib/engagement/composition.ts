import { components, type Component, type MetricValue, type State } from './contracts.ts'
import { total } from './statistics.ts'
export type ComponentStatus = 'available' | 'unsupported' | 'not collected' | 'withheld'
export type CompositionBasis = 'provider total' | 'derived total' | 'classified subtotal'
export interface Composition {
  state: State
  basis: CompositionBasis | null
  /** Denominator of every share. A classified subtotal is never labeled the full interaction count. */
  base: number | null
  rows: number
  rowsUsed: number
  items: { component: Component; value: number | null; share: number | null; status: ComponentStatus; rows: number }[]
  /** Provider total minus classified components, when both are valid for the same rows. */
  remainder: { value: number; kind: 'unclassified' | 'discrepancy' } | null
  reason: string | null
}
export interface CompositionRow { total: MetricValue; comps: Record<Component, MetricValue> }
const status = (v: MetricValue): ComponentStatus => typeof v === 'number' ? 'available' : v === 'unsupported' ? 'unsupported' : v === 'withheld' ? 'withheld' : 'not collected'
const closed = (r: CompositionRow) => components.every(c => typeof r.comps[c] === 'number' || r.comps[c] === 'unsupported')
/**
 * Interaction composition. Preference order:
 * 1. provider total for rows where every supported component is also observed;
 * 2. a derived total, only when components are documented as complete and mutually exclusive;
 * 3. otherwise a classified subtotal of whatever components were observed.
 * Counts are never redistributed to force a match.
 */
export function composition(rows: readonly CompositionRow[], semantics: 'exhaustive' | 'partial'): Composition {
  const empty = (state: State, reason: string): Composition =>
    ({ state, basis: null, base: null, rows: rows.length, rowsUsed: 0, items: components.map(c => ({ component: c, value: null, share: null, status: 'not collected' as const, rows: 0 })), remainder: null, reason })
  if (!rows.length) return empty('not collected', 'no interaction records')
  const withTotal = rows.filter(r => typeof r.total === 'number' && closed(r))
  const closedRows = rows.filter(closed)
  const [basis, used]: [CompositionBasis, readonly CompositionRow[]] = withTotal.length ? ['provider total', withTotal]
    : semantics === 'exhaustive' && closedRows.length ? ['derived total', closedRows]
    : ['classified subtotal', closedRows.length ? closedRows : rows]
  const items = components.map((c): Composition['items'][number] => {
    const values = used.map(r => r.comps[c]).filter((v): v is number => typeof v === 'number')
    const statuses = used.map(r => status(r.comps[c]))
    return { component: c, value: values.length ? total(values) : null, share: null as number | null, rows: values.length,
      status: values.length ? 'available' as const : statuses.find(s => s !== 'not collected') ?? 'not collected' }
  })
  const classified = total(items.map(i => i.value ?? 0))
  const base = basis === 'provider total' ? total(used.map(r => r.total as number)) : classified
  if (!items.some(i => i.value !== null) && basis !== 'provider total') return empty('not collected', 'no interaction components were observed')
  for (const i of items) i.share = base > 0 && i.value !== null ? i.value / base : null
  let remainder: Composition['remainder'] = null
  if (basis === 'provider total' && base !== classified) {
    const value = base - classified
    remainder = { value, kind: semantics === 'partial' && value > 0 ? 'unclassified' : 'discrepancy' }
  }
  return { state: base > 0 ? 'available' : 'insufficient data', basis, base, rows: rows.length, rowsUsed: used.length, items, remainder,
    reason: base > 0 ? basis === 'classified subtotal' ? 'shares of classified interactions only; no compatible total is available' : null : 'no interactions were observed' }
}
