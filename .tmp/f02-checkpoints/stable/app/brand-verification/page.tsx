import {AppearancePicker} from '@/components/ccb/appearance'
import {AdminNotices} from '@/components/trust-access/admin-notices'
import { notFound,redirect } from 'next/navigation'
import { AccountAuthLayout } from '@/components/ccb/account-entry'
import { verifiedSubject } from '@/lib/foundation/auth.server'
import { identityTransaction } from '@/lib/foundation/profile.server'
import { workspacePool,withWorkspaceReader } from '@/lib/foundation/reader'
import { regions,industries } from '@/lib/trust-access/requests'
import { submitAccess,reviewAccess } from './actions'
import { Button } from '@/components/ui/button'
export default async function Verification({searchParams}:{searchParams:Promise<{review?:string;result?:string;organization?:string}>}){
 const actor=await verifiedSubject();if(!actor)redirect('/login')
 const params=await searchParams,review=params.review==='1'
 const rows=await identityTransaction(actor.subject,async db=>(await db.query('select * from ccb_private.p02_access_list($1)',[review])).rows).catch(()=>null)
 if(!rows)notFound()
 const orgs=review?[]:await withWorkspaceReader(workspacePool(),actor.subject,async db=>(await db.query("select participant_id,display_name from ccb_api.list_my_workspaces() where kind='brand' limit 50")).rows)
 return <AccountAuthLayout wide role={review?'Reviewer':'Brand'} title={review?'Review access requests':'Brand access requests'}>
 <AppearancePicker/>
 {review&&<AdminNotices permission="access.review"/>}
 {params.result && <p role="status">{params.result==='saved'?'Request updated.':'Request could not be updated. Check your details and current permissions.'}</p>}
 {rows.map(row=><article key={row.request_id}><h2>{row.business_name}</h2><p>{row.status} · Revision {row.revision}</p><p>{row.reason}</p><p>{row.explanation}</p>
 {review && ['pending','under-review','approved'].includes(row.status) && <form action={reviewAccess} className="demo-login-form"><input type="hidden" name="request" value={row.request_id}/><input type="hidden" name="revision" value={row.revision}/><label>Decision<select name="decision">{(row.status==='approved'?['revoked']:['approved','rejected']).map(s=><option key={s}>{s}</option>)}</select></label>
 <label>Applicant explanation<input name="explanation" required maxLength={1000}/></label><label>Private note<input name="note" maxLength={2000}/></label><Button>Record decision</Button></form>}</article>)}
 {!review && orgs.length>0 && <form className="demo-login-form" action={submitAccess}>
 <label>Organization<select className="form-control" name="organization" defaultValue={params.organization}>{orgs.map(o=><option key={o.participant_id} value={o.participant_id}>{o.display_name}</option>)}</select></label>
 {Object.entries({name:'Applicant name',business:'Business name',phone:'Contact number',city:'City',link:'Professional HTTPS link (optional)',description:'Business description',reason:'Reason for requesting access'}).map(([name,label])=><label className="form-field" key={name}>{label}<input className="form-control" name={name} required={name!=='link'}/></label>)}
 {Object.entries({industry:industries,country:Object.keys(regions),state:Object.values(regions).flat()}).map(([name,values])=><label className="form-field" key={name}>{name}<select className="form-control" name={name}>{values.map(s=><option key={s}>{s}</option>)}</select></label>)}
 <label><input type="checkbox" name="consent" required/> I consent to review of this request.</label><Button>Submit request</Button></form>}
 {!rows.length && !orgs.length && <p>No access requests are available.</p>}<a href="/">Back to workspace</a></AccountAuthLayout>
}
