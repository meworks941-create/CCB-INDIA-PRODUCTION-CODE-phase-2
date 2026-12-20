'use server'
import {commercialInstagramDisclosure} from '@/lib/release-scope'
import {requireFeature,accessFor,permits} from '@/lib/instagram/access'
import { verifiedSubject } from '@/lib/foundation/auth.server'
import { withWorkspaceReader,workspacePool } from '@/lib/foundation/reader'
import { identityTransaction } from '@/lib/foundation/profile.server'
import { optionalId,requiredId,sequence } from '@/lib/foundation/social-input'
import {released,type DirectoryEntry} from '@/lib/instagram/disclosure'
import {previewGrants} from '@/lib/portfolio-sharing-controls'
import { isPortfolioMetric,type MetricEvidence } from '@/lib/portfolio-disclosure'
import { portfolioFields,safePortfolioProjection,validatePublication,type PortfolioRecord,type PortfolioSource } from '@/lib/foundation/portfolio-model'

export async function ownPortfolio(workspace:string){
 const visit=await verifiedSubject()
 if(!visit)return null
 try{
  return await withWorkspaceReader(workspacePool(),visit.subject,async db=>{
   return (await db.query<{draft:PortfolioRecord|null}>('select ccb_private.p03_portfolio_draft($1) draft',[requiredId(workspace)])).rows[0]?.draft??null
  })
 }catch{return null}
}
export async function viewPortfolio(workspace:string,owner:string,options:{preview?:'connected'|'not-connected';kit?:boolean}={}){
 const visit=await verifiedSubject()
 if(!visit)return null
 try{
  const source=await withWorkspaceReader(workspacePool(),visit.subject,async db=>{
   const access=await accessFor(db,requiredId(workspace))
   const publication=(await db.query<PortfolioSource>(
   'select * from ccb_private.p03_portfolio_projection($1,$2,$3)',[requiredId(workspace),requiredId(owner),options.preview??null])).rows[0]
   if(!publication)return null
   const evidence:MetricEvidence[]=[]
   const today=new Date().toISOString().slice(0,10)
   if(commercialInstagramDisclosure&&permits(access,workspace===owner?'View as Brand':'Discover Creators')&&publication.viewer_kind==='brand'&&publication.connected&&publication.metrics.includes('followers')){
    const row=options.preview==='connected'&&workspace===owner
     ?(await db.query<DirectoryEntry>('select * from ccb_private.p11_preview($1)',[owner])).rows[0]
     :(await db.query<DirectoryEntry>('select * from ccb_private.p11_features($1,array[$2::uuid])',[workspace,owner])).rows[0]
    const metric=row&&released(row,today)
    if(metric)evidence.push({accountId:owner,metric:'followers',observedOn:metric.observedOn,provenance:'measured',value:metric.value})
   }
   return safePortfolioProjection(publication,options.kit===true,evidence,today)
  })
  return source
 }catch{return null}
}
export async function updatePortfolioDraft(form:FormData){
 const visit=await verifiedSubject()
 if(!visit)return {ok:false,message:'Sign in to edit your portfolio.'}
 const action=form.get('command')
 if(action!=='save'&&action!=='publish'&&action!=='unpublish'&&action!=='consent')return {ok:false,message:'Invalid portfolio command.'}
 try{
  const owner=requiredId(form.get('workspace')),revision=sequence(form.get('revision'))
  let payload={}
  if(action==='save')payload=portfolioFields(form)
  if(action==='consent'){
   const metrics=form.getAll('metrics')
   if(metrics.some(x=>typeof x!=='string'||!isPortfolioMetric(x)))throw Error('Choose supported disclosure metrics.')
   payload={metrics:[...new Set(metrics)]}
  }
  if(action==='publish'){
   const draft=await ownPortfolio(owner)
   if(!draft||!validatePublication(draft))return {ok:false,message:'Save a valid portfolio with a name and headline first.'}
  }
  const current=action==='consent'?await ownPortfolio(owner):null
  await identityTransaction(visit.subject,async db=>{
   const access=await requireFeature(db,owner,action==='save'||action==='publish'?'Portfolio Builder':'Sharing')
   if(action==='consent'){
    if(access.kind!=='creator')throw Error()
    const old=current?.metrics
    if(!Array.isArray(old))throw Error()
    const keys=new Set(form.getAll('metrics').map(String).filter(isPortfolioMetric))
    // Require category access for new grants only. Existing choices and withdrawal remain possible.
    const allowed=previewGrants(keys,page=>permits(access,page))
    for(const key of keys)if(!old.includes(key)&&key!=='completedCollaborations'&&
     (!permits(access,'Overview')||!allowed.has(key)))throw Error()
   }
   await db.query('select ccb_private.p03_update_portfolio($1,$2,$3,$4)',[owner,revision,JSON.stringify(payload),action])
  })
  return {ok:true,message:action==='publish'?'Portfolio published.':action==='unpublish'?'Portfolio unpublished.':action==='consent'?'Disclosure preferences saved.':'Portfolio draft saved.'}
 }catch{return {ok:false,message:'Check the fields and your current permissions, then refresh and retry.'}}
}

export async function readPublishedPortfolio(workspace:string,owner:string,kit:boolean){
 // An absent/foreign workspace selection cannot fall back to a different account.
 if(!optionalId(workspace))return null
 return viewPortfolio(workspace,owner,{kit})
}
