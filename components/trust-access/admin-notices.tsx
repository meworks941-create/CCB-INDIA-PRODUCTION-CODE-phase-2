import {verifiedSubject} from '@/lib/foundation/auth.server'
import {workspacePool,withWorkspaceReader} from '@/lib/foundation/reader'
import {policies,type EventKind} from '@/lib/notifications/policy'
export async function AdminNotices({permission}:{permission:'access.review'|'moderation.review'|'finance.reconcile'}){
 const actor=await verifiedSubject()
 if(!actor)return null
 const rows=await withWorkspaceReader(workspacePool(),actor.subject,async db=>
  (await db.query<{items:{kind:EventKind;created:string}[]}>('select ccb_private.p15_admin_notices($1) items',[permission])).rows[0].items).catch(()=>[])
 if(!rows.length)return null
 return <details><summary>Recent notifications · {rows.length}</summary>{rows.map((row,i)=><p key={i}>{policies[row.kind].title} · {new Date(row.created).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})}</p>)}</details>
}
