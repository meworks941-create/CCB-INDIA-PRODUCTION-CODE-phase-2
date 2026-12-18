import { dayNumber, isoDay, metricKey, normalize, periods, type Context, type Metric, type Period, type State } from './contracts.ts'
import { distribution, senSlope } from './statistics.ts'

export function analyzeGrowth(input: unknown, context: Context, cutoff: string, period: Period, span = 7) {
  const end = dayNumber(cutoff)
  const normalized = normalize(input, context, end)
  const invalidOptions = !periods.includes(period) || !Number.isInteger(span) || span < 1 || span > 60
  if (invalidOptions || normalized.state !== 'available') return {
    status: invalidOptions ? 'invalid input' as const : normalized.state, issues: normalized.issues, data: null,
  }
  const get = (m: Metric, a: number, b = a) => normalized.records.get(metricKey(m,a,b)) ?? null
  function summarize(stop: number) {
    const start = stop-period
    const points: {day: number; followers: number}[] = []
    const series: {date: string; followers: number | null; change: number | null; momentum: number | null}[] = []
    const changes: number[] = []
    let smooth: number | null = null, streak = 0
    let acquired = 0, lost = 0, followDays = 0, lossDays = 0, discrepancyDays = 0
    for (let day = start; day <= stop; day++) {
      const followers = get('followers', day)
      if (followers !== null) points.push({day,followers})
      const before = day > start ? get('followers', day-1) : null
      const change = followers !== null && before !== null ? followers-before : null
      if (day > start) {
        const follows = get('follows',day-1,day), unfollows = get('unfollows',day-1,day)
        if (follows !== null) { acquired += follows; followDays++ }
        if (unfollows !== null) { lost += unfollows; lossDays++ }
        if (change !== null && follows !== null && unfollows !== null && change !== follows-unfollows) discrepancyDays++
      }
      if (change === null) { smooth = null; streak = 0 }
      else {
        changes.push(change)
        streak++
        smooth = smooth === null ? change : smooth + 2/(span+1)*(change-smooth)
      }
      series.push({date: isoDay(day), followers, change, momentum: streak >= span ? smooth : null})
    }
    const first = points[0], last = points.at(-1)
    const opening = get('followers', start), closing = get('followers', stop)
    const net = opening !== null && closing !== null ? closing-opening : null
    const gross = followDays === period ? acquired : null, losses = lossDays === period ? lost : null
    const flowNet = gross !== null && losses !== null ? gross-losses : null
    const divide = (v: number | null, d: number | null, scale: number) => v !== null && d !== null && d > 0 ? scale*v/d : null
    const reach = get('periodReach',start,stop)
    return {
      start: isoDay(start), end: isoDay(stop), period, series, opening, closing, net,
      percent: divide(net,opening,100), velocity: net === null ? null : net/period,
      observedInterval: first && last ? {from: isoDay(first.day), to: isoDay(last.day), elapsed: last.day-first.day,
        perDay: divide(last.followers-first.followers,last.day-first.day,1)} : null,
      daily: distribution(changes), slope: senSlope(points), momentum: series.at(-1)!.momentum,
      quality: {snapshots: points.length, expected: period+1, missing: period+1-points.length, dailyCoverage: changes.length/period,
        daysSinceLastSnapshot: last ? stop-last.day : null, followDays, lossDays, provenance: context.provenance},
      gross, losses, flowNet, lossRatio: divide(losses,gross,1), discrepancyDays,
      reconciliation: net !== null && flowNet !== null ? flowNet-net : null,
      netPerThousandReached: divide(net,reach,1000), followsPerThousandReached: divide(gross,reach,1000),
      followsPerThousandVisits: divide(gross,get('visits',start,stop),1000),
    }
  }
  const current = summarize(end), previous = period <= 30 ? summarize(end-period) : null
  const recent = current.velocity, prior = previous?.velocity ?? null
  const delta = recent !== null && prior !== null ? recent-prior : null
  // Descriptive resolution band: one follower per window or one typical daily deviation.
  const tolerance = Math.max(1/period, current.daily.mad ?? 0, previous?.daily.mad ?? 0)
  const comparable = delta !== null && current.daily.n === period && previous?.daily.n === period
  let direction = 'Insufficient evidence'
  if (comparable && recent !== null && prior !== null) {
    if (Math.abs(delta) <= tolerance) direction = 'Approximately stable growth'
    else if (prior < 0 && recent > 0) direction = 'Recovery from decline to growth'
    else if (prior > 0 && recent < 0) direction = 'Transition from growth to decline'
    else if (recent < 0 || prior < 0 && recent === 0) direction = delta > 0 ? 'Improving decline' : 'Worsening decline'
    else direction = delta > 0 ? 'Improving growth' : 'Slowing growth'
  }
  const difference = (a: number | null,b: number | null | undefined) => a !== null && b != null ? a-b : null
  const comparison = { direction, previous, delta: comparable ? delta : null, tolerance,
    relative: comparable && recent !== null && prior !== null && recent*prior >= 0 && Math.abs(prior)>tolerance ? 100*delta/Math.abs(prior) : null,
    followsChange: difference(current.gross,previous?.gross), lossChange: difference(current.losses,previous?.losses) }
  const status: State = !normalized.records.size ? 'unavailable' : current.net === null ? 'insufficient data' : 'available'
  return {status, issues: normalized.issues, data: {current, comparison, zone: context.zone}}
}
export type GrowthResult = ReturnType<typeof analyzeGrowth>

