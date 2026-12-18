export const financialFixturesEnabled=process.env.NODE_ENV==='development'||process.env.NEXT_PUBLIC_CCB_E10_FIXTURE==='controlled'
export type Permission='summary'|'inspect'|'propose'|'approve'|'execute'|'settlements'|'reconcile'|'export'|'audit'
export const financialFixtures=[
 {id:'fixture-finance-maker',label:'Finance proposer',password:'FixtureFinanceMaker1!',rights:['summary','inspect','propose','settlements','reconcile','export','audit']},
 {id:'fixture-finance-checker',label:'Finance approver',password:'FixtureFinanceChecker1!',rights:['summary','inspect','approve','settlements','reconcile','audit']},
 {id:'fixture-finance-operator',label:'Finance operator',password:'FixtureFinanceOperator1!',rights:['summary','inspect','execute','settlements','reconcile','audit']}
] as const satisfies readonly {id:string;label:string;password:string;rights:readonly Permission[]}[]
export type FinancialPrincipal={id:string;active:boolean;rights:readonly Permission[]}
export const financialPrincipal=(id:string):FinancialPrincipal|null=>{
  const account=financialFixtures.find(item=>item.id===id)
  return account?{id,active:true,rights:account.rights}:null
}
export function checkPermission(actor:FinancialPrincipal|null,right:Permission){
  if(!actor?.id||!actor.active||!actor.rights.includes(right))throw Error('Current financial permission required.')
  return actor.id
}
export const refundPolicy=Object.freeze({
  version:'e10-fictional-proportional-1',
  campaignAllocation:'cumulative-proportional',
  subscriptionCoverage:'preserve-verified-period',
  settledRecovery:'record-unresolved',
  currency:'INR'
} as const)
export const requirements=['refund','settlement','dispute','commission','tax-and-withholding','gateway-fees','agent-responsibility',
  'finance-grants','merchant-and-vendors','server-authority','atomic-storage','restricted-audit','verified-webhooks'] as const
export function validateFinancialRelease(approved:ReadonlySet<string>=new Set()){
  throw Error('Financial operations are disabled. '+(requirements.filter(r=>!approved.has(r)).join(', ')||'Fictional policy only.'))
}
