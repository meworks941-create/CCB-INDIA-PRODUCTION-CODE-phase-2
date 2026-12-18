import { executionContext, indexExecution } from '../collaborations/execution-view.ts'
import { executionCompletion, executionInstant, resolveExecutionAgreement, resolveExecutionUnits } from '../collaborations/execution.ts'
import { validCampaignOwner, demoBrandId } from '../campaigns/identity.ts'
import {agentOrg} from '../trust-access/fixtures.ts'
import type { Pair } from '../connections/model.ts'

export type Completion = Readonly<Pair & { collaboration: string; evidence: string; completedAt: number }>
export type ExecutionIndex = ReturnType<typeof indexExecution>

export function reviewCompletion(index: ExecutionIndex, id: string): Completion | null {
  try {
    const record = index.records.get(id)
    const workflow = record?.workflow
    if (!record || workflow?.lifecycle !== 'completed' || workflow.executionVersion !== 1) return null
    const actor = { role: 'creator' as const, id: workflow.ownerCreatorId }
    const context = executionContext(index, id, actor)
    if (!context || context.application.status !== 'Completed' || !['Open', 'Active', 'Completed', 'Archived'].includes(context.campaign.status)) return null
    const { campaign, application } = context
    const org = demoBrandId(campaign.brand)
    if (!org || !validCampaignOwner(campaign.brand, campaign.ownerBrandId)) return null
    const event = workflow.history.at(-1)
    const applicationEvent = application.stageHistory?.at(-1)
    if (!event || event.action !== 'collaboration-transition' || event.from !== 'in-progress' || event.to !== 'completed' ||
        event.actor.role !== 'creator' || event.actor.id !== actor.id || event.operationId !== workflow.lastOperationId ||
        !event.operationId.trim() || event.id !== 'event-' + event.operationId ||
        !executionInstant(event.at) || workflow.updatedAt !== event.at ||
        applicationEvent?.status !== 'Completed' || applicationEvent.at !== event.at) return null
    const agreement = resolveExecutionAgreement(context)
    if (!agreement || Date.parse(event.at) < Date.parse(agreement.acceptedAt)) return null
    const units = resolveExecutionUnits(record, agreement)
    if (!units || !executionCompletion(units)) return null
    return { collaboration: id, creator: actor.id, org,...(org===agentOrg?{kinds:['creator','agent'] as const}:{}), evidence: event.id, completedAt: Date.parse(event.at) }
  } catch { return null }
}
