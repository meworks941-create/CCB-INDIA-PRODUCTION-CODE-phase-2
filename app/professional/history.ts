'use server'
import {verifiedSubject} from '@/lib/foundation/auth.server'
import {withWorkspaceReader,workspacePool} from '@/lib/foundation/reader'
import {requiredId} from '@/lib/foundation/social-input'
import {requireFeature} from '@/lib/instagram/access'
import {historyModes,type ContractRow} from '@/lib/foundation/contract-history'

export async function contractHistory(workspace:string,page:string,term:string,lo:string,hi:string,status:string,n:number){
 try{
  const actor=await verifiedSubject()
  if(!actor||!Object.hasOwn(historyModes,page)||!Number.isSafeInteger(n)||typeof term!=='string'||term.length>120||
   ![lo,hi].every(v=>typeof v==='string'&&(!v||/^\d{4}-\d{2}-\d{2}$/.test(v))))throw Error()
  return await withWorkspaceReader(workspacePool(),actor.subject,async db=>{
   const access=await requireFeature(db,requiredId(workspace),page)
   if(['Content Calendar','Overview','Campaign Analytics'].includes(page)){
    if(access.kind==='creator')throw Error()
    await requireFeature(db,workspace,'Collaborations')
   }
   const result=await db.query('select ccb_private.f01_contracts($1,$2,$3,$4,$5,$6,$7) data',[workspace,historyModes[page],term.trim(),lo||null,hi||null,status,n])
   const rows=result.rows[0].data.rows as ContractRow[]
   return {rows:rows.slice(0,10),more:rows.length>10}
  })
 }catch{return null}
}

