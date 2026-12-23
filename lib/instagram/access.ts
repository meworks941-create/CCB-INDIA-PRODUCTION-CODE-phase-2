import type pg from 'pg'
import {type Workspace,type Configuration} from '../entitlements/catalog.ts'
import {allowed,internalRuntime,type DatabaseScope} from '../finance/access.ts'
export type Access={kind:Workspace;eligible:boolean;internal_test_access:boolean;simulated_paid_coverage:boolean;source?:DatabaseScope}
export function permits(access:Access|undefined,page:string,config?:Configuration){
 if(!access?.eligible)return false
 if(access.source)return allowed(access.source,access.source.owner,page,config)
 // Isolated policy tests only. Runtime queries always return a DB scope.
 if(!access.internal_test_access)return false
 const paid=access.simulated_paid_coverage
 return allowed({kind:access.kind,owner:'controlled',manage:false,internal:true,status:paid?'active':'free',
  plan:access.kind+(paid?'-pro':'-free') as DatabaseScope['plan'],policy:'e07.1-internal',revision:1,
  now:'2000-01-01',start:paid?'2000-01-01':null,end:paid?'2000-01-02':null},'controlled',page,config)
}
export async function accessFor(db:pg.PoolClient,workspace:string):Promise<Access>{
 const source:DatabaseScope=(await db.query('select ccb_private.p12_scope($1) as data',[workspace])).rows[0]?.data
 return checkedAccess(source,workspace)
}
export function checkedAccess(source:DatabaseScope|undefined,workspace:string):Access{
 if(!source||source.owner!==workspace||!internalRuntime(process.env))throw Error('Unavailable workspace')
 return {source,kind:source.kind,eligible:true,internal_test_access:source.internal,simulated_paid_coverage:source.status==='active'||source.status==='scheduled-cancellation'}
}
export async function requireFeature(db:pg.PoolClient,workspace:string,page:string){
 const access=await accessFor(db,workspace)
 if(!permits(access,page))throw Error('Access denied')
 return access
}
export const tools:Record<string,string>={
 'retire-target':'Areas to Improve','edit-goal':'Goal planner','complete-goal':'Goal planner','pause-goal':'Goal planner','resume-goal':'Goal planner','archive-goal':'Goal planner',
 'archive-experiment':'Experiment lab',reschedule:'Weekly plan',countries:'Audience Intelligence','action-groups':'Notifications',
 draft:'Content Studio',archive:'Content Studio',classify:'Content Analytics',preferences:'Content Studio',
 action:'Weekly plan',snooze:'Weekly plan',done:'Weekly plan',dismissed:'Weekly plan',goal:'Goal planner',experiment:'Experiment lab',
 'revise-experiment':'Experiment lab',assign:'Experiment lab',market:'Potential Market Finder',finding:'Areas to Improve',target:'Areas to Improve',report:'Reports'
}

