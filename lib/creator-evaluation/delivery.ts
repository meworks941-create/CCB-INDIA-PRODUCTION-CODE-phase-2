import type { CollaborationRecord } from '../professional-data'
import { isDeliverableComplete } from '../collaborations/workflow.ts'
import { isDateOnly, localDateAt } from '../collaborations/scheduling.ts'
import { wilson } from './statistics.ts'

export type Outcomes = { due:number; completed:number; onTime:number; timed:number; reviewed:number; revised:number; submittedOnTime?:number; submissionsTimed?:number }
export function deliveryRates(counts:Outcomes, independentBinaryTrials=false) {
  return { ...counts, completion:counts.due ? counts.completed/counts.due : null,
    punctuality:counts.timed ? counts.onTime/counts.timed : null,
    revision:counts.reviewed ? counts.revised/counts.reviewed : null,
    interval:independentBinaryTrials ? wilson(counts.onTime,counts.timed) : null }
}

/** Input comes from B01's verified tenant/campaign/application/creator join. Keep only aggregate counts. */
export function indexDeliveries(records:readonly CollaborationRecord[], brand:string, today:string) {
  const index=new Map<string,Outcomes>()
  if (!brand.trim() || !isDateOnly(today)) return index
  const dates=new Map<string,string|null>()
  const reportingDay=(at:string, zone: string)=>{
    const key = zone + '\u0000' + at
    if (!dates.has(key)) dates.set(key,localDateAt(at,zone))
    return dates.get(key) ?? null
  }
  for (const record of records) {
    const flow=record.workflow
    if (!flow?.scopeConfirmed || record.brand!==brand || flow.brandId!==brand || flow.sourceKind!=='internal'
      || flow.provenance!=='accepted-application' || !['in-progress','confirmed','completed'].includes(flow.lifecycle)) continue
    const zone = flow.negotiation?.agreement?.terms.timezone ?? 'Asia/Kolkata'
    if (flow.negotiation?.agreement && flow.executionVersion !== 1) continue
    const counts=index.get(flow.ownerCreatorId) ?? {due:0,completed:0,onTime:0,timed:0,reviewed:0,revised:0}
    for (const d of flow.deliverables) {
      if (!d.mandatory || d.collaborationId!==record.id || !d.dueDate || !isDateOnly(d.dueDate) || d.dueDate>=today) continue
      const done=isDeliverableComplete(d,flow)
      if (d.state==='cancelled' && done) continue
      counts.due++
      if (d.state==='cancelled') continue
      const reviews=d.submissionHistory.filter(s=>s?.source==='brand-review' && ['approved','changes-requested'].includes(s.state)
        && (reportingDay(s.submittedAt, zone) ?? 'invalid')<=today)
      if (reviews.length) counts.reviewed++
      if (reviews.some(s=>s.state==='changes-requested')) counts.revised++
      const firstSubmission = flow.executionVersion === 1 ? d.submissionHistory.find(s => s.source === 'creator-submission')?.submittedAt : undefined
      const firstDay = firstSubmission ? reportingDay(firstSubmission, zone) : null
      if (firstDay && firstDay <= today) {
        counts.submissionsTimed = (counts.submissionsTimed ?? 0) + 1
        counts.submittedOnTime = (counts.submittedOnTime ?? 0) + Number(firstDay <= d.dueDate)
      }
      if (!done) continue
      const at=d.completedAt ?? (d.requiresApproval && !d.requiresPublication && d.state==='approved'
        ? reviews.findLast(s=>s.state==='approved')?.submittedAt : undefined)
      const day=at ? reportingDay(at, zone) : null
      if (at && (!day || day>today)) continue
      counts.completed++
      if (day) {
        counts.timed++
        if (day<=d.dueDate) counts.onTime++
      }
    }
    index.set(flow.ownerCreatorId,counts)
  }
  return index
}

