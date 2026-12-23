import 'server-only'
import {headers} from 'next/headers'
import type {PoolClient} from 'pg'
import {internalHostIssue,reviewedCatalog,recipient} from './internal-policy.ts'
import {projectedInsights} from './internal-insights.ts'
import type {Access} from '../instagram/access'
import type {CreatorProfile,DirectorySource} from './creator-directory'

export async function internalRequestIssue(){
 const h=await headers()
 if(h.get('sec-fetch-site')&&h.get('sec-fetch-site')!=='same-origin')return 'origin' as const
 return internalHostIssue(process.env,process.env.CCB_F05_BUILD_BRANCH,h)
}

export async function internalEnabled(db:PoolClient,access:Access){
 if(process.env.CCB_F05_INTERNAL_DIRECTORY_69!=='1'||!access.source?.internal||
  access.source.policy!=='e07.1-internal'||!reviewedCatalog()||await internalRequestIssue()!==null)return false
 const {rows}=await db.query(`select current_user='ccb_workspace_runtime' and has_function_privilege(
  current_user,to_regprocedure('ccb_private.f69_insights(uuid,uuid,text)'),'EXECUTE') as enabled`)
 return rows[0]?.enabled===true
}

export async function previewEnabled(db:PoolClient,access:Access){
 if(access.kind!=='creator'||!await internalEnabled(db,access))return false
 const {rows}=await db.query(`select has_function_privilege(current_user,
  to_regprocedure('ccb_private.f69_preview(uuid,text)'),'EXECUTE') as enabled`)
 return rows[0]?.enabled===true
}

export async function viewerEnabled(db:PoolClient,access:Access){
 return recipient(access.kind)&&await internalEnabled(db,access)
}

export async function readInternalProfile(db:PoolClient,viewer:string,target:string){
 const started=Date.now()
 const {rows}=await db.query<{profile:DirectorySource|null;insights:unknown;as_of:Date}>(`
  select ccb_private.f05_profile($1,$2) as profile,ccb_private.f69_insights($1,$2,'profile') as insights,
   statement_timestamp() as as_of`,[viewer,target])
 const row=rows[0]
 return {profile:row?.profile??null,projection:row?.profile?projectedInsights(row.insights,'profile',row.as_of,started):{}}
}

export async function attachCards(db:PoolClient,viewer:string,rows:CreatorProfile[]){
 if(!rows.length)return rows
 const started=Date.now()
 const result=await db.query<{id:string;insights:unknown;as_of:Date}>(`
  select id,ccb_private.f69_insights($1,id,'card') as insights,statement_timestamp() as as_of from unnest($2::uuid[]) as visible(id)`,
  [viewer,rows.map(r=>r.participant_id)])
 const answers=new Map(result.rows.map(r=>[r.id,projectedInsights(r.insights,'card',r.as_of,started)]))
 return rows.map(r=>({...r,...answers.get(r.participant_id)}))
}
