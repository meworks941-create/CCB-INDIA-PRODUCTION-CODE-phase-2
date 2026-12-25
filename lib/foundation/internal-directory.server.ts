import 'server-only'
import {headers} from 'next/headers'
import type {PoolClient} from 'pg'
import {internalHostIssue,reviewedCatalog,recipient,reportedEnabled} from './internal-policy.ts'
import {reportedLeaders} from './reported-groups.ts'
import {projectedInsights} from './internal-insights.ts'
import type {Access} from '../instagram/access'
import type {CreatorProfile,DirectorySource} from './creator-directory'

export {reportedLeaders}
export async function internalRequestIssue(){
 const h=await headers()
 if(h.get('sec-fetch-site')&&h.get('sec-fetch-site')!=='same-origin')return 'origin' as const
 return internalHostIssue(process.env,process.env.CCB_F05_BUILD_BRANCH,h)
}

type Features={reported:boolean;distributions?:boolean}
export async function internalEnabled(db:PoolClient,access:Access,preview=false,features?:Features){
 if(features){features.reported=false;features.distributions=false}
 if(process.env.CCB_F05_INTERNAL_DIRECTORY_69!=='1'||!access.source?.internal||
  access.source.policy!=='e07.1-internal'||!reviewedCatalog()||await internalRequestIssue()!==null)return false
 const pilot=!!features&&reportedEnabled(process.env)
 const capability=pilot?`, has_function_privilege(current_user,to_regprocedure(
   case when $1::boolean then 'ccb_private.f70_preview(uuid,text)' else 'ccb_private.f70_insights(uuid,uuid,text)' end
  ),'EXECUTE') as reported`:''
 const {rows}=await db.query(`select current_user='ccb_workspace_runtime' and has_function_privilege(
  current_user,to_regprocedure('ccb_private.f69_insights(uuid,uuid,text)'),'EXECUTE')
  and (not $1::boolean or has_function_privilege(current_user,
   to_regprocedure('ccb_private.f69_preview(uuid,text)'),'EXECUTE')) as enabled${capability},
   has_function_privilege(current_user,to_regprocedure('ccb_private.f71_insights(uuid,uuid,text)'),'EXECUTE')
   and has_function_privilege(current_user,to_regprocedure('ccb_private.f71_preview(uuid,text)'),'EXECUTE')
   and has_function_privilege('ccb_p02_profile',to_regprocedure('ccb_private.f71_save(uuid,bigint,bigint,text,bigint,text,boolean,text)'),'EXECUTE') as distributions`,[preview])
 if(features)features.reported=pilot&&rows[0]?.enabled===true&&rows[0]?.reported===true
 if(features)features.distributions=rows[0]?.enabled===true&&rows[0]?.distributions===true
 return rows[0]?.enabled===true
}

export async function previewEnabled(db:PoolClient,access:Access,features?:Features){
 return access.kind==='creator'&&await internalEnabled(db,access,true,features)
}

export async function viewerEnabled(db:PoolClient,access:Access,features?:Features){
 return recipient(access.kind)&&await internalEnabled(db,access,false,features)
}

type Projection={insights:unknown;as_of:Date;reported?:unknown}
function project(row:Projection,surface:'card'|'profile',started:number,clock:number,pilot:boolean,distributions=false){
 const current=projectedInsights(row.insights,surface,row.as_of,started,distributions)
 if(!pilot)return current
 const reported=reportedLeaders(row.reported,row.as_of,clock)
 return reported?{...current,reported}:current
}

export async function readInternalProfile(db:PoolClient,viewer:string,target:string,pilot=false,distributions=false){
 const started=Date.now(),clock=performance.now()
 const extra=pilot?",ccb_private.f70_insights($1,$2,'profile') as reported":''
 const {rows}=await db.query<Projection&{profile:DirectorySource|null}>(`
  select ccb_private.f05_profile($1,$2) as profile,ccb_private.${distributions?'f71_insights':'f69_insights'}($1,$2,'profile') as insights,
   statement_timestamp() as as_of${extra}`,[viewer,target])
 const row=rows[0]
 return {profile:row?.profile??null,projection:row?.profile?project(row,'profile',started,clock,pilot,distributions):{}}
}

export async function attachCards(db:PoolClient,viewer:string,rows:CreatorProfile[],pilot=false){
 if(!rows.length)return rows
 const started=Date.now(),clock=performance.now()
 const extra=pilot?",ccb_private.f70_insights($1,id,'card') as reported":''
 const result=await db.query<Projection&{id:string}>(`
  select id,ccb_private.f69_insights($1,id,'card') as insights,statement_timestamp() as as_of${extra} from unnest($2::uuid[]) as visible(id)`,
  [viewer,rows.map(r=>r.participant_id)])
 const answers=new Map(result.rows.map(r=>[r.id,project(r,'card',started,clock,pilot)]))
 return rows.map(r=>({...r,...answers.get(r.participant_id)}))
}
