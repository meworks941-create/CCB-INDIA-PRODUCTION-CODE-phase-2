import type { GrowthResult } from './engine.ts'
const number = (n: number) => n.toLocaleString('en-IN',{maximumFractionDigits: 1})
export function growthInsights(result: GrowthResult) {
  if (!result.data) return []
  const {current: w, comparison} = result.data
  const insights: {id: string; type: string; title: string; evidence: string; action: string; limitation: string; period: string; quality: string; priority: number}[] = []
  function add(id: string,title: string,evidence: string,action: string,limitation: string) {
    insights.push({id, type: id, title, evidence, action, limitation, period: w.start+' to '+w.end,
      quality: w.daily.n+' of '+w.period+' daily changes · '+w.quality.provenance, priority: insights.length+1})
  }
  if (w.daily.n < w.period) add('coverage','Daily history is incomplete',w.quality.snapshots+' of '+w.quality.expected+' boundary counts are available.',
    'Check the missing dates before comparing growth rates.','A gap can cover several days of activity.')
  if (w.discrepancyDays) add('reconciliation','The two follower series differ',w.discrepancyDays+' daily balances differ from follows minus unfollows.',
    'Review the collection cutoffs and metric definitions.','Separate reporting sources can be revised at different times.')
  if (comparison.delta !== null) add('velocity',comparison.direction,'Average daily change moved from '+number(comparison.previous!.velocity!)+' to '+number(w.velocity!)+'.',
    'Compare activity in the two completed periods before changing your publishing plan.','The comparison describes the account and cannot assign credit to a post.')
  const prior = comparison.previous
  if (prior && w.quality.lossDays === w.period && prior.quality.lossDays === prior.period &&
      w.losses !== null && prior.losses !== null && w.losses/w.period > prior.losses/prior.period) {
    const currentRate = w.losses/w.period, previousRate = prior.losses/prior.period
    const relative = previousRate > 0 ? ' ('+number(100*(currentRate-previousRate)/previousRate)+'% relative increase)' : ' (relative change unavailable because the previous rate was zero)'
    add('follower-losses','Gross follower losses increased',
      'Complete daily unfollow records show previous '+prior.losses+' losses ('+number(previousRate)+'/day) and current '+w.losses+' ('+number(currentRate)+'/day); increase '+number(currentRate-previousRate)+'/day'+relative+'.',
      'Review the timing of the change alongside account activity and content, then investigate possible explanations.',
      'This descriptive comparison does not establish cause, cohort churn, or statistical significance.')
  }
  if (w.daily.positive >= 3 && (w.daily.concentration ?? 0) >= 50) add('concentration','One day accounts for most positive growth',
    number(w.daily.concentration!)+'% of positive daily net change occurred on one day.','Compare that day with ordinary days before setting a growth goal.','Net change combines gains and losses.')
  if (w.daily.median !== null && w.daily.n >= 4 && Math.abs(w.daily.meanMedianGap!) > (w.daily.mad ?? 0)) add('typical','Average and typical days differ',
    'Median '+number(w.daily.median)+' versus mean '+number(w.daily.mean!)+' followers per day.','Use the median alongside the total when reviewing a typical day.','Extreme observations remain in both summaries.')
  if (prior && w.daily.n === w.period && prior.daily.n === prior.period) {
    const beforeMad = prior.daily.mad, nowMad = w.daily.mad
    const beforeIqr = prior.daily.iqr, nowIqr = w.daily.iqr
    if (beforeMad !== null && nowMad !== null)
      add('consistency',beforeMad === nowMad && beforeIqr === nowIqr ? 'Daily growth variability remained similar' : 'Daily growth variability changed',
        'Across complete consecutive periods, MAD changed from '+number(beforeMad)+' to '+number(nowMad)+' followers/day and IQR from '+number(beforeIqr ?? 0)+' to '+number(nowIqr ?? 0)+'. Positive/negative/unchanged days: '+w.daily.positive+'/'+w.daily.negative+'/'+w.daily.flat+' currently versus '+prior.daily.positive+'/'+prior.daily.negative+'/'+prior.daily.flat+' previously.',
        'Review the days that differ most and compare them with your activity records.',
        'These descriptive measures do not establish unusual behavior or explain its cause.')
  } else if (w.daily.n >= 3) {
    add('consistency','Observed daily growth pattern',
      'Median change '+number(w.daily.median!)+' followers/day; MAD '+number(w.daily.mad ?? 0)+'; IQR '+number(w.daily.iqr ?? 0)+'. Positive/negative/unchanged days: '+w.daily.positive+'/'+w.daily.negative+'/'+w.daily.flat+' across '+w.daily.n+' observed changes.',
      'Use this as a description of the available period and review individual dates for context.',
      'There is not enough compatible complete history for a before-and-after consistency comparison; no high or low classification is made.')
  }
  if (!insights.length && w.daily.n) add('baseline','A baseline for the next review','Median daily change was '+number(w.daily.median!)+' across '+w.daily.n+' days.',
    'Compare this baseline with a subsequent completed period.','Future growth can differ from the observed trend.')
  return insights.slice(0,3)
}

