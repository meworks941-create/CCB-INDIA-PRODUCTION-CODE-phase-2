'use server'
import { redirect } from 'next/navigation'
import { randomUUID } from 'node:crypto'
import { verifiedSubject } from '@/lib/foundation/auth.server'
import { identityTransaction } from '@/lib/foundation/profile.server'
import { cleanForm,type Form } from '@/lib/trust-access/requests'
import { classifyEmail } from '@/lib/trust-access/policy'
import { isUuid } from '@/lib/foundation/access'
export async function submitAccess(form:FormData){
 const actor=await verifiedSubject()
 if(!actor)redirect('/login')
 const org=form.get('organization')
 let ok=false
 try{
  const email=classifyEmail(actor.email)
  if(!isUuid(org)||['invalid','disallowed'].includes(email.kind))throw Error()
  const fields=cleanForm({...Object.fromEntries(form),email:email.email,consent:form.get('consent')==='on'} as Form,email.email)
  await identityTransaction(actor.subject,db=>db.query('select ccb_private.p02_request_access($1,$2,$3)',[org,JSON.stringify(fields),randomUUID()]))
  ok=true
 }catch{}
 redirect('/brand-verification?result='+(ok?'saved':'failed'))
}
export async function reviewAccess(form:FormData){
 const actor=await verifiedSubject()
 if(!actor)redirect('/login')
 let ok=false
 try{
 const [id,revision,decision,message,note]=['request','revision','decision','explanation','note'].map(k=>String(form.get(k)??'').trim())
 if(!isUuid(id)||!Number.isSafeInteger(Number(revision))||!message||message.length>1000||note.length>2000)throw Error()
 await identityTransaction(actor.subject,db=>db.query('select ccb_private.p02_review_access($1,$2,$3,$4,$5,$6)',[id,revision,decision,message,note,randomUUID()]))
 ok=true
 }catch{}
 redirect('/brand-verification?review=1&result='+(ok?'saved':'failed'))
}
