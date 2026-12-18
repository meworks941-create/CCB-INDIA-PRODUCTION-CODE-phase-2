import { robust, concentration, aggregateRates } from '../engagement/statistics.ts'
import { hhi, inverseHhi } from '../audience/statistics.ts'
import { senSlope } from '../growth/statistics.ts'
import { dayNumber, retention } from '../growth/contracts.ts'
import { distribution } from '../creator-comparison/measurements.ts'

export const evaluationPolicy = 'B05/1'
export const minimumCreators = 10
const count = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0

/** Identical copies collapse. A conflicting version of the same unit removes that unit. */
export function uniqueUnits<T>(rows: readonly T[], key: (row:T)=>string, fingerprint:(row:T)=>string) {
  const byId = new Map<string,T>()
  const conflicts = new Set<string>()
  for (const row of rows) {
    const id = key(row)
    if (!id || conflicts.has(id)) continue
    const previous = byId.get(id)
    if (previous === undefined) byId.set(id,row)
    else if (fingerprint(previous) !== fingerprint(row)) { conflicts.add(id); byId.delete(id) }
  }
  return [...byId.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([,row])=>row)
}

export function performance(values: readonly number[], additive: boolean) {
  if (values.length < 3 || !values.every(count)) return null
  const stats = robust(values)
  const median = stats.median!, mad = stats.mad!
  const scores = values.length >= 5 && mad > 0 ? values.map(x=>0.67448975*(x-median)/mad) : null
  return { ...stats, relativeMad:median>0 ? mad/median : null,
    relativeIqr:median>0 && values.length>=4 ? stats.iqr!/median : null,
    iqr:values.length>=4 ? stats.iqr : null, q1:values.length>=4 ? stats.q1 : null, q3:values.length>=4 ? stats.q3 : null,
    unusual:scores?.filter(x=>Math.abs(x)>3.5).length ?? null,
    contribution:additive ? concentration(values) : null }
}

export type Pair = { id:string; definition:'interactions/reach'|'interactions/views'|'interactions/followers'; numerator:number|null; denominator:number|null }
export function engagement(pairs:readonly Pair[], definition:Pair['definition']) {
  const units = uniqueUnits(pairs.filter(p=>p.definition===definition),p=>p.id,p=>JSON.stringify([p.numerator,p.denominator]))
  return aggregateRates(units.flatMap(p=>count(p.numerator)&&count(p.denominator)&&p.denominator>0
    ? [{numerator:p.numerator,denominator:p.denominator}] : []))
}

export type Snapshot = { date:string; followers:number }
export function followerHistory(rows:readonly Snapshot[], asOf:string) {
  const today = dayNumber(asOf)
  const dated = uniqueUnits(rows.filter(p=>{
    const age = today-dayNumber(p.date)
    return age>=0 && age<=retention && count(p.followers)
  }),p=>p.date,p=>String(p.followers))
  if (dated.length<2) return null
  const points = dated.map(p=>({day:dayNumber(p.date),followers:p.followers}))
  const first=points[0], last=points[points.length-1], change=last.followers-first.followers
  return { n:points.length, start:dated[0].date, end:dated[dated.length-1].date, change,
    relative:first.followers>0 ? change/first.followers : null, perDay:change/(last.day-first.day), slope:senSlope(points) }
}

export function audiencePartition(segments:readonly {label:string;share:number}[], complete:boolean) {
  const result = distribution(segments,complete)
  if (!result) return null
  const shares = [...result.shares.values()]
  return { segments:[...result.shares].map(([key,share])=>({label:result.labels.get(key)!,share})).sort((a,b)=>b.share-a.share||a.label.localeCompare(b.label)),
    unreported:result.unreported, complete, dominant:complete ? Math.max(...shares) : null,
    concentration:complete ? hhi(shares) : null, effective:complete ? inverseHhi(shares) : null }
}

export function wilson(success:number,n:number) {
  if (!count(success)||!count(n)||n===0||success>n) return null
  const z=1.959963984540054, p=success/n, d=1+z*z/n
  const center=(p+z*z/(2*n))/d, half=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d
  return [Math.max(0,center-half),Math.min(1,center+half)] as const
}

