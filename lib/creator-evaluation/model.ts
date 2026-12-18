import type { ComparisonProfile } from '../creator-comparison/model'
import { metricRegistry } from '../portfolio-disclosure.ts'
import { qualifyReleased, signatureKey, type Reading } from '../creator-comparison/measurements.ts'
import { dayNumber, isoDay, retention } from '../growth/contracts.ts'
import { midrankPercentile } from '../engagement/statistics.ts'
import { audiencePartition, minimumCreators, uniqueUnits, evaluationPolicy } from './statistics.ts'
import { contentFeatures, type SelectedPost } from './content.ts'
import { deliveryRates, type Outcomes } from './delivery.ts'

export function qualifyProfile(profile:ComparisonProfile, day:string) {
  const portfolio=profile.row.source==='published' ? profile.portfolio : null
  const references=new Map(portfolio?.content?.filter(p=>p.source==='Instagram reference').map(p=>[p.id,p]) ?? [])
  const posts:SelectedPost[]=[]
  const readings:Reading[]=[]
  for (const m of portfolio?.metrics ?? []) {
    const w=m.window
    if (m.id==='completedCollaborations') {
      const age=dayNumber(day)-dayNumber(m.observedOn)
      if (age>=0 && age<=retention && m.unit==='collaborations' && Number.isSafeInteger(m.value) && m.value>=0)
        readings.push({key:m.id,label:m.label,group:'Analytics',value:m.value,signature:{metric:m.id,unit:m.unit,definition:'Selected completed collaborations',population:'selected work',period:m.observedOn,version:'C13/1'},
          context:'Shared portfolio history',direction:'neither',scale:'ratio'})
      continue
    }
    if (m.id==='contentViews') {
      const ref=m.referenceId && references.get(m.referenceId)
      if (ref && ref.publishedOn && m.unit==='views' && w?.days===7 && w.zone && w.endExclusive===m.observedOn) {
        posts.push({id:ref.id,creator:profile.row.id,account:profile.row.id,format:ref.format,zone:w.zone,scope:w.scope,
          ageHours:168,metric:'views',value:m.value,observed:m.observedOn,published:ref.publishedOn})
      }
      continue
    }
    const result=qualifyReleased(m,day)
    if (result.status==='qualified') readings.push(result.reading)
    else if (['likes','saves','shares','comments'].includes(m.id)) {
      // Reuse the C03 nonnegative count/window gate for the already released components.
      const component=qualifyReleased({...m,id:'interactions',unit:'interactions'},day)
      if (m.unit===m.id && component.status==='qualified') readings.push({...component.reading,key:m.id,label:m.label,
        signature:{...component.reading.signature,metric:m.id,unit:m.unit,definition:metricRegistry[m.id].definition}})
    }
  }
  const detail=portfolio?.evaluationDetail
  const current=detail?.owner===profile.row.id && detail.day===day ? detail : null
  if (current) posts.push(...current.posts)
  return {growth:current?.growth ?? null,readings:uniqueUnits(readings,r=>r.key,r=>JSON.stringify([r.signature,r.value,r.count,r.distribution && [...r.distribution.shares]])),posts}
}

export function prepareEvaluation(brand:string,directory:ReadonlyMap<string,ComparisonProfile>,day:string) {
  const people=new Map<string,ReturnType<typeof qualifyProfile>>()
  if (brand.trim() && Number.isFinite(dayNumber(day))) for (const [id,p] of directory) {
    if (id!==p.row.id || !id.trim() || (p.row.source==='published' && !p.portfolio)) continue
    people.set(id,qualifyProfile(p,day))
  }
  const cohorts=prepareCohorts(people.values())
  return {brand,day,people,cohorts,policy:evaluationPolicy,contentCache:new Map<string,ReturnType<typeof contentFeatures>>()}
}
export function prepareCohorts(profiles:Iterable<ReturnType<typeof qualifyProfile>>) {
  const cohorts=new Map<string,number[]>()
  for (const features of profiles) {
    for (const reading of features.readings) {
      if (reading.distribution) continue
      const key=signatureKey(reading.signature)
      const values=cohorts.get(key) ?? []
      values.push(reading.value)
      cohorts.set(key,values)
    }
  }
  for (const values of cohorts.values()) values.sort((a,b)=>a-b)
  return cohorts
}
export type EvaluationIndex = ReturnType<typeof prepareEvaluation>
export function benchmark(sorted:readonly number[],value:number,minimum=minimumCreators) {
  if (sorted.length<Math.max(2,minimum)) return null
  return {n:sorted.length,percentile:midrankPercentile(sorted,value)!}
}

export function evaluateCreator(index:EvaluationIndex,id:string,brand:string,asOf:string,outcomes?:Outcomes) {
  const features=index.people.get(id)
  if (!features || index.brand!==brand || index.day!==asOf || index.policy!==evaluationPolicy) return null
  const measurements=features.readings.filter(r=>!r.distribution).map(reading=>{
    const values=index.cohorts.get(signatureKey(reading.signature)) ?? []
    return { ...reading,benchmark:benchmark(values,reading.value) }
  })
  const audience=features.readings.flatMap(r=>{
    if (!r.distribution) return []
    const partition=audiencePartition([...r.distribution.shares].map(([key,share])=>({label:r.distribution!.labels.get(key)!,share})),r.distribution.complete)
    return partition ? [{key:r.key,label:r.label,context:r.context,population:r.signature.population,partition}] : []
  })
  const components=new Map<string,typeof measurements>()
  for (const r of measurements) if (['likes','comments','shares','saves'].includes(r.key)) {
    const group=components.get(r.signature.period) ?? []
    group.push(r)
    components.set(r.signature.period,group)
  }
  const composition=[...components].flatMap(([period,group])=>{
    const total=group.reduce((sum,r)=>sum+r.value,0)
    return group.length>1 && Number.isSafeInteger(total) && total>0 ? [{period,context:group[0].context,
      parts:group.map(r=>({label:r.label,share:r.value/total}))}] : []
  })
  let content=index.contentCache.get(id)
  if (!content) { content=contentFeatures(features.posts,id,id,asOf); index.contentCache.set(id,content) }
  return { id,policy:index.policy,asOf,measurements,audience,composition,...content,
    delivery:outcomes ? deliveryRates(outcomes) : null, growth:features.growth }
}
export type Evaluation = NonNullable<ReturnType<typeof evaluateCreator>>

/** Extra series are isolated fictional, fully disclosed observations. Normal Brand entries accept C14 releases only. */
export function evaluateExample(index:EvaluationIndex,id:string,outcomes:Outcomes) {
  if (index.brand!=='B05 fictional example' || !id.startsWith('b05-example-')) return null
  const model=evaluateCreator(index,id,index.brand,index.day)
  if (!model) return null
  return {...model,delivery:deliveryRates(outcomes,true)}
}
export const formatNumber = (value:number) => formatter.format(value)
const formatter=new Intl.NumberFormat('en-IN',{maximumFractionDigits:2})
export function explainEvaluation(m:Evaluation) {
  const notes:string[]=[]
  for (const c of m.content.filter(c=>c.metric==='views')) notes.push('Median views reached '+formatNumber(c.stats.median!)+' across '+c.stats.n+' selected '+c.format+' posts at seven days.')
  for (const r of m.measurements) {
    if (r.key==='engagementPerReach') notes.push(formatNumber(r.value)+' interactions per 100 accounts reached.')
    if (r.count) notes.push(r.label+' was '+formatNumber(r.value)+' across '+r.count+' posts.')
    if (r.key==='netGrowth' && r.signature.period) {
      const [start,end]=r.signature.period.split('|')
      const elapsed=dayNumber(end)-dayNumber(start)
      if (elapsed>0) notes.push('Net follower change averaged '+formatNumber(r.value/elapsed)+' per day from '+start+' through '+isoDay(dayNumber(end)-1)+'.')
    }
  }
  if (m.delivery?.timed) notes.push(m.delivery.onTime+' of '+m.delivery.timed+' dated completions met their agreed deadline.')
  if (m.delivery?.submissionsTimed) notes.push(m.delivery.submittedOnTime+' of '+m.delivery.submissionsTimed+' dated first submissions were on time. Brand review time is separate.')
  if (!notes.length) notes.push(m.measurements.length || m.audience.length ? 'The available measurements are shown below.' : 'Dated performance evidence is unavailable for this profile.')
  return notes
}

