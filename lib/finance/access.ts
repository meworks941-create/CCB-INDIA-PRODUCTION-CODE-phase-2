import {EntitlementEngine,resolveEffectivePlan,type Scope,type Status} from '../entitlements/engine.ts'
import {pageIndex,developmentConfiguration,definition,type PlanId,type Workspace,type Configuration} from '../entitlements/catalog.ts'
import {isReleasedFeature,isReleasedWorkspacePage} from '../release-scope.ts'

export type DatabaseScope={kind:Workspace;owner:string;manage:boolean;internal:boolean;status:Status;plan:PlanId|null;
 start:string|null;end:string|null;revision:number|null;now:string;policy:string|null}
export const engine=new EntitlementEngine(developmentConfiguration,isReleasedFeature)
export function toScope(source:DatabaseScope,workspace:string):Scope{
 const now=Date.parse(source.now),owner={id:workspace,workspace:source.kind}
 const state=source.policy==='e07.1-internal'&&source.revision&&source.plan?{id:workspace,owner,plan:source.plan,status:source.status,
  start:source.start===null?null:Date.parse(source.start),end:source.end===null?null:Date.parse(source.end),revision:source.revision,updatedAt:now}:null
 return {principal:{actor:source.owner,authorized:source.owner===workspace&&!!workspace,owner},now,state}
}
export function allowed(source:DatabaseScope,workspace:string,page:string,config?:Configuration){
 const feature=pageIndex[source.kind].get(page==='Discover Brands'&&source.kind==='agent'?'Connections':page)
 if(!feature||!isReleasedWorkspacePage(page))return false
 const scope=toScope(source,workspace)
 const policy=config?new EntitlementEngine(config,isReleasedFeature):engine
 if(definition(feature).kind==='commercial'&&(!source.internal||!resolveEffectivePlan(scope).tier))return false
 return policy.decide(scope,feature).allowed
}
export function internalRuntime(env:NodeJS.ProcessEnv){
 return env.CCB_NEW_PROJECT_REF==='xwywyiinrwjelzcwwgyb'&&env.CCB_OLD_PROJECT_REF!==env.CCB_NEW_PROJECT_REF&&
 ![env.CCB_ENVIRONMENT,env.VERCEL_ENV,env.DEPLOYMENT_ENV].some(s=>s&&/^(production|prod)$/i.test(s.trim()))
}

