import { assess } from '../brand-matching/scoring.ts'
import type { Rule } from '../brand-matching/brief'
import type { Candidate } from '../brand-matching/features'

/** One evaluation for one brief, one policy version and the current authorized context. */
export function compareCurrentBrief(selected: readonly string[], prepared: ReadonlyMap<string,Candidate>, cohort: readonly number[], brief: readonly Rule[], day: string) {
  const candidates = selected.flatMap(id=>{const row=prepared.get(id); return row ? [row] : []})
  return new Map(assess(candidates,brief,cohort,day).map(match=>[match.id,match]))
}
