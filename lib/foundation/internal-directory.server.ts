import 'server-only'
import {headers} from 'next/headers'
import type {PoolClient} from 'pg'
import {internalHost,reviewedCatalog,recipient} from './internal-policy.ts'
import {internalInsights} from './internal-insights.ts'
import type {Access} from '../instagram/access'
import type {CreatorProfile,DirectorySource} from './creator-directory'

export async function internalRequest(){
 const h=await headers()
 return internalHost(process.env,process.env.CCB_F05_BUILD_BRANCH,h)&&
  (!h.get('sec-fetch-site')||h.get('sec-fetch-site')==='same-origin')
}

export async function internalEnabled(db:PoolClient,access:Access){
 if(process.env.CCB_F05_INTERNAL_DIRECTORY_68!=='1'||!access.source?.internal||
  access.source.policy!=='e07.1-internal'||!reviewedCatalog()||!await internalRequest())return false
 const {rows}=await db.query(`select current_user='ccb_workspace_runtime' and has_function_privilege(
  current_user,to_regprocedure('ccb_private.f68_insights(uuid,uuid,text)'),'EXECUTE') as enabled`)
 return rows[0]?.enabled===true
}

export async function viewerEnabled(db:PoolClient,access:Access){
 return recipient(access.kind)&&await internalEnabled(db,access)
}

export async function readInternalProfile(db:PoolClient,viewer:string,target:string){
 return (await db.query<{profile:DirectorySource|null;insights:unknown;saved:null}>(`
  select ccb_private.f05_profile($1,$2) as profile,ccb_private.f68_insights($1,$2,'profile') as insights`,
  [viewer,target])).rows[0]
}

export async function attachCards(db:PoolClient,viewer:string,rows:CreatorProfile[]){
 if(!rows.length)return rows
 const result=await db.query<{id:string;insights:unknown}>(`
  select id,ccb_private.f68_insights($1,id,'card') as insights from unnest($2::uuid[]) as visible(id)`,
  [viewer,rows.map(r=>r.participant_id)])
 const answers=new Map(result.rows.map(r=>[r.id,r.insights]))
 return rows.map(r=>({...r,...internalInsights(answers.get(r.participant_id),'card')}))
}
