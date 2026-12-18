export const enabled=process.env.NODE_ENV==='development'||process.env.NEXT_PUBLIC_CCB_E11_FIXTURE==='controlled'
export const eventOperator={id:'fixture-event-operator',password:'FixtureEventOperator1!'} as const
export const optionalCategories=['network','campaign','intelligence'] as const
export const categories=[...optionalCategories,'contract','billing','payments','security'] as const
export type Category=typeof categories[number]
export type OptionalCategory=typeof optionalCategories[number]
export type Destination='Connections'|'Messages'|'Applications'|'My Applications'|'Collaborations'|'Content Approvals'|
 'Growth & experiments'|'Content Calendar'|'Subscription'|'Campaign Payments'|'Earnings'|'Safety reports'|'Reviews'|
 'Brand access'|'Admin access'|'Admin reports'|'Admin finance'
type Nature='relationship'|'conversation'|'business'|'reminder'|'account'|'money'|'review'
type Policy={category:Category;title:string;body:string;destination:Destination;resource:Nature;
 priority:'normal'|'important';days:number;groupMinutes:number;channels:readonly ('in-app'|'email'|'push')[]}
const policy=(category:Category,title:string,body:string,destination:Destination,resource:Nature,groupMinutes=0):Policy=>({
 category,title,body,destination,resource,groupMinutes,priority:['contract','billing','payments','security'].includes(category)?'important':'normal',
 days:category==='network'?14:60,channels:['in-app']
})
export const policies={
 'connection-request':policy('network','Connection requested','You have an incoming professional connection request.','Connections','relationship'),
 'connection-accepted':policy('network','Connection accepted','A professional connection was accepted.','Connections','relationship'),
 'message-received':policy('network','Conversation activity','An authorized conversation has new activity.','Messages','conversation',30),
 'campaign-invitation':policy('campaign','Campaign invitation','A campaign has invited you to review an opportunity.','My Applications','business'),
 'application-received':policy('campaign','Application received','An application is ready to review.','Applications','business'),
 'application-updated':policy('campaign','Application updated','Your campaign application has a new status.','My Applications','business'),
 'creator-selected':policy('contract','Campaign selection','A campaign recorded your selection.','My Applications','business'),
 'campaign-updated':policy('campaign','Campaign updated','A campaign you are working on changed status.','Collaborations','business'),
 'proposal-received':policy('contract','Offer received','A collaboration has a new offer or counteroffer.','Collaborations','business'),
 'agreement-action':policy('contract','Agreement awaiting action','Your response is needed on the current offer.','Collaborations','business'),
 'agreement-accepted':policy('contract','Agreement confirmed','Both parties accepted the same offer version.','Collaborations','business'),
 'deliverable-submitted':policy('contract','Deliverable submitted','A submission is ready for review.','Content Approvals','business'),
 'revision-requested':policy('contract','Revision requested','A deliverable was returned for revision.','Collaborations','business'),
 'content-approved':policy('contract','Content approved','A submitted version was approved.','Collaborations','business'),
 'publication-recorded':policy('contract','Publication reference recorded','A collaboration has a new publication reference.','Collaborations','business'),
 'collaboration-completed':policy('contract','Collaboration completed','A collaboration reached completion.','Collaborations','business'),
 'review-published':policy('campaign','Review published','An eligible collaboration review is now published.','Reviews','review'),
 'billing-activated':policy('billing','Subscription activated','A verified payment funded your coverage.','Subscription','money'),
 'billing-renewed':policy('billing','Subscription renewed','A verified renewal funded your next period.','Subscription','money'),
 'billing-failed':policy('billing','Subscription payment failed','Review the latest status in your billing history.','Subscription','money'),
 'billing-cancelled':policy('billing','Future renewal cancelled','Review your remaining coverage in billing.','Subscription','money'),
 'billing-ended':policy('billing','Paid coverage ended','Your subscription history remains available.','Subscription','money'),
 'billing-reconciliation':policy('billing','Subscription payment under review','Review the status available in your billing history.','Subscription','money'),
 'obligation-created':policy('payments','Payment obligation recorded','An accepted agreement has a payment record.','Earnings','money'),
 'payment-requested':policy('payments','Payment requested','Review the outstanding payment obligation.','Campaign Payments','money'),
 'payment-collected':policy('payments','Collection verified','A campaign payment was verified.','Campaign Payments','money'),
 'payment-failed':policy('payments','Campaign payment attempt failed','Review the current payment status.','Campaign Payments','money'),
 'creator-earnings-recognized':policy('payments','Campaign earnings recognized','Your earnings reflect a verified campaign collection.','Earnings','money'),
 'split-confirmed':policy('payments','Provider allocation confirmed','Review the separate settlement status in earnings.','Earnings','money'),
 'settlement-updated':policy('payments','Settlement status updated','Review the latest provider settlement status.','Earnings','money'),
 'settlement-completed':policy('payments','Settlement verified','A provider settlement for this payment was verified.','Earnings','money'),
 'payment-reconciliation':policy('payments','Campaign payment under review','Review the current payment status and any open items.','Campaign Payments','money'),
 'refund-requested':policy('payments','Refund requested','A refund is awaiting review.','Subscription','money'),
 'refund-approved':policy('payments','Refund approved','A refund was approved for processing.','Subscription','money'),
 'refund-rejected':policy('payments','Refund decision recorded','Your refund request was declined.','Subscription','money'),
 'refund-failed':policy('payments','Refund attempt failed','Review refund history for the current status.','Subscription','money'),
 'refund-completed':policy('payments','Refund verified','A completed refund was verified.','Subscription','money'),
 'finance-case':policy('payments','Financial evidence needs review','Open Financial Management to inspect the case.','Admin finance','account'),
 'access-requested':policy('security','Brand access request received','A new access request is ready for a reviewer.','Admin access','account'),
 'access-updated':policy('security','Brand access status updated','Open Brand access to view the latest decision.','Brand access','account'),
 'report-received':policy('security','Report received','A safety report was received.','Safety reports','account'),
 'report-updated':policy('security','Safety case updated','Open Safety reports to review the status available to you.','Safety reports','account'),
 'restriction-updated':policy('security','Account safety status updated','Review the current notice in Safety reports.','Safety reports','account'),
 'moderation-case':policy('security','Safety case requires review','Open Reports and Moderation to review the case.','Admin reports','account'),
 'deliverable-due':policy('contract','Deliverable deadline approaching','Review the current deliverable and due date.','Collaborations','reminder'),
 'negotiation-due':policy('contract','Offer deadline approaching','Review your pending negotiation.','Collaborations','reminder'),
 'payment-due':policy('payments','Payment obligation remains open','Review your outstanding campaign payment.','Campaign Payments','reminder'),
 'coverage-due':policy('billing','Paid coverage ending soon','Review the current coverage period.','Subscription','reminder'),
 'planning-due':policy('intelligence','Planned activity approaching','Review your private Creator plan.','Growth & experiments','reminder')
} as const
export type EventKind=keyof typeof policies
export const internalEvents=['connection-block','connection-unblock','report-inspected','review-submitted','commission-allocated','mandate.updated','financial-audit'] as const
export const releaseRequirements=['authenticated-ownership','private-realtime','durable-outbox','durable-jobs','lease-correctness',
 'verified-delivery-provider','approved-policies','consent','retention','operational-recovery'] as const
export function validateNotificationRelease(){
 throw Error('Production event processing and external delivery are disabled. '+releaseRequirements.join(', '))
}
