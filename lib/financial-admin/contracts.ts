import type {Party} from '../connections/participants.ts'
export type Source='subscription'|'campaign'
export type Environment='simulator'|'sandbox'
export type Transaction=Readonly<{
 id:string;source:Source;owner:Party;creator:string|null;agreement:string|null;obligation:string|null;
 order:string;payment:string;environment:Environment;at:number;currency:'INR';amount:number;
 collected:boolean;status:'pending'|'failed'|'verified';creatorShare:number;commission:number;unallocated:number;
 settled:number;coverage:{start:number;end:number}|null;plan:string|null;offerVersion:number|null;
 mandate:string|null;checkout:string|null;description:string
}>
export type RefundState='requested'|'under-review'|'information'|'approved'|'rejected'|'execution-pending'|
 'submitted'|'processing'|'completed'|'failed'|'reconciliation'
export type Refund=Readonly<{
 id:string;transaction:string;original:Transaction;amount:number;currency:'INR';reason:string;requestedBy:string;
 approvalBy:string|null;executedBy:string|null;state:RefundState;revision:number;policy:string;providerId:string|null;at:number
}>
export type RefundObservation=Readonly<{
 refund:string;originalPayment:string;order:string;reference:string;amount:number;currency:string;environment:Environment;
 status:'submitted'|'processing'|'completed'|'failed';at:number
}>
export type Discrepancy=Readonly<{
 id:string;source:Source;kind:string;reference:string;transaction:string|null;expected:number|null;observed:number|null;
 at:number;owner:Party|null
}>
export type CaseState='awaiting-review'|'under-review'|'evidence-required'|'action-proposed'|'resolution-pending'|'resolved'|'reopened'
export type FinanceCase=Readonly<{
 id:string;evidence:Discrepancy;state:CaseState;revision:number;reviewer:string;linkedRefund:string|null;reason:string
}>
export type SettlementView=Readonly<{
 id:string;obligation:string;creator:string;vendor:string|null;verification:'verified-for-split'|'unavailable';
 split:string|null;expected:number;observed:number;settled:number;state:string;at:number
}>
