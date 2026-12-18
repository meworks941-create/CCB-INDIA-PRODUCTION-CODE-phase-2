'use server'
import {verifiedSubject} from '@/lib/foundation/auth.server'
import {identityTransaction} from '@/lib/foundation/profile.server'
import {withWorkspaceReader,workspacePool} from '@/lib/foundation/reader'
import {requiredId,sequence} from '@/lib/foundation/social-input'
import {requireFeature} from '@/lib/instagram/access'

export async function caseNotes(workspace:string,id:string,offset:number){
 try{
  const actor=await verifiedSubject()
  if(!actor||!Number.isSafeInteger(offset))throw Error()
  return await withWorkspaceReader(workspacePool(),actor.subject,async db=>{
   await requireFeature(db,requiredId(workspace),'Capacity')
   const result=await db.query('select ccb_private.f01_case_notes($1,$2,$3) data',[workspace,requiredId(id),offset])
   return result.rows[0].data as {shared:string[];available:{title:string;body:string;day:string;revision:number;id:string}[]}
  })
 }catch{return null}
}

export async function submitEvidence(workspace:string,id:string,revision:string,note:string,version:number,operation:string){
 try{
  const actor=await verifiedSubject()
  if(!actor||!Number.isSafeInteger(version))throw Error()
  await identityTransaction(actor.subject,async db=>{
   await requireFeature(db,requiredId(workspace),'Capacity')
   await db.query('select ccb_private.f01_attach($1,$2,$3,$4,$5,$6)',[workspace,requiredId(id),sequence(revision),requiredId(note),version,requiredId(operation)])
  })
  return true
 }catch{return false}
}

