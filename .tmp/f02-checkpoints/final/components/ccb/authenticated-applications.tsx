'use client'
import {useWorkspaceDialog} from './use-workspace-dialog'
import {useEffect,useState} from 'react'
import {applicantRanking,applicationPage,decideApplications,changeInvitation} from '@/app/commercial/actions'
import {allowedApplicationTransitions} from '@/lib/opportunity-applications'
import type {ApplicationStatus} from '@/lib/ccb-data'

type Response=Extract<Awaited<ReturnType<typeof applicationPage>>,{ok:true}>['value']
type Applicant=Response['rows'][number]
function ApplicantComparison({workspace,campaign}:{workspace:string;campaign:string}){
 const [matches,setMatches]=useState<Extract<Awaited<ReturnType<typeof applicantRanking>>,{ok:true}>['value']|null>(null)
 const [offset,move]=useState(0),[attempt,retry]=useState(0)
 const [error,setError]=useState(false)
 useEffect(()=>{
  let live=true
  setError(false);setMatches(null)
  applicantRanking(workspace,campaign,offset).then(reply=>{
   if(!live)return
   if(reply.ok)setMatches(reply.value)
   else setError(true)
  }).catch(()=>{if(live)setError(true)})
  return ()=>{live=false}
 },[workspace,campaign,offset,attempt])
 if(error)return <p role="status">Comparison unavailable. Check access and the campaign brief. <button className="small-button" onClick={()=>retry(x=>x+1)}>Retry</button></p>
 if(!matches)return <p role="status">Checking current profiles…</p>
 return <section className="panel panel-spaced"><h3>Campaign fit</h3>
 <p>Visible applicants with a current proposed fee. Missing evidence needs confirmation. Ranking does not select anyone.</p>
 {matches.limitations.map(note=><p key={note}>{note}</p>)}
 {matches.total===0?<p>No current applicant matches to compare.</p>:<div className="table-wrap"><table className="data-table">
 <thead><tr><th>Creator</th><th>Assessment</th><th>Evidence coverage</th><th>Required checks</th></tr></thead>
 <tbody>{matches.page.map(match=><tr key={match.id}><td>{match.name}</td><td>{match.group}</td>
 <td>{Math.round(100*match.score.coverage)}%</td><td>{match.checks.map(c=>c.key+' · '+c.status).join(', ')||'None specified'}</td></tr>)}</tbody>
 </table></div>}
 {offset>0&&<button className="small-button" onClick={()=>move(offset-20)}>Previous applicants</button>}
 {matches.more&&<button className="small-button" onClick={()=>move(offset+20)}>Next applicants</button>}</section>
}
export function AuthenticatedApplications({workspace,creator,editable}:{workspace:string;creator:boolean;editable:boolean}){
 const [query,setQuery]=useState(''),[cursor,setCursor]=useState<{id:string;at:string}|null>(null)
 const [result,setResult]=useState<Response|null>(null),[version,setVersion]=useState(0),[message,setMessage]=useState('')
 const [selected,setSelected]=useState<string[]>([]),[busy,setBusy]=useState(false)
 const [comparison,compare]=useState<string|null>(null)
 const [review,setReview]=useState<{rows:Applicant[];next:ApplicationStatus}|null>(null),[confirmed,setConfirmed]=useState(false)
 const dialog=useWorkspaceDialog(!!review,()=>setReview(null),busy)
 useEffect(()=>{
  let live=true
  setResult(null);compare(null);setSelected([]);setReview(null)
  const timer=setTimeout(()=>applicationPage(workspace,query,cursor).then(response=>{
   if(!live)return
   if(response.ok)setResult(response.value)
   else setMessage(response.message)
  }).catch(()=>{if(live)setMessage('Unable to load applications.')}),150)
  return ()=>{clearTimeout(timer);live=false}
 },[workspace,query,cursor,version])
 const selectedRows=result?.rows.filter(row=>selected.includes(row.id))??[]
 const choices=(rows:Applicant[])=>!rows.length||rows[0].state==='Invited'?[]:allowedApplicationTransitions(creator?'creator':'brand',rows[0].state)
  .filter(next=>['Shortlisted','Accepted','Rejected','Withdrawn'].includes(next)&&rows.every(row=>row.campaign_id===rows[0].campaign_id&&row.state===rows[0].state))
 const open=(rows:Applicant[],next:ApplicationStatus)=>{setReview({rows,next});setConfirmed(false);setMessage('')}
 const decide=async()=>{
  if(!review||busy)return
  setBusy(true)
  try{
   const first=review.rows[0]
   const response=await decideApplications(workspace,first.campaign_id,first.campaign_revision,review.next,review.rows.map(({id,revision})=>({id,revision})),confirmed,crypto.randomUUID())
   setMessage(response.ok?'Application status updated.':response.message);setReview(null)
   setVersion(n=>n+1)
  }catch{setMessage('Unable to update the application.')}finally{setBusy(false)}
 }
 const respond=async(row:Applicant,action:'accept'|'decline'|'withdraw')=>{
  if(busy||!confirm('Confirm '+action+' invitation for '+row.campaign_title+'?'))return
  setBusy(true)
  try{
   const reply=await changeInvitation(workspace,row.campaign_id,row.id,Number(row.campaign_revision),Number(row.revision),action,crypto.randomUUID())
   setMessage(reply.ok?'Invitation updated.':reply.message)
   setVersion(n=>n+1)
  }catch{setMessage('Unable to update the invitation.')}finally{setBusy(false)}
 }
 const last=result?.rows.at(-1)
 return <section className="panel">
 <div className="panel-head"><div><h2 className="panel-title">{creator?'Application history':'Applicant review'}</h2>
 <p className="panel-description">{creator?'Track opportunities and review each application stage.':'Review proposals and select creators for negotiation.'}</p></div>
 <label className="form-field">Search applications<input className="form-control" type="search" maxLength={120} value={query} onChange={e=>{setQuery(e.target.value);setCursor(null)}}/></label></div>
 {message&&<p role="status">{message}</p>}
 {!creator&&comparison&&<><button className="small-button" onClick={()=>compare(null)}>Close comparison</button><ApplicantComparison key={comparison} workspace={workspace} campaign={comparison}/></>}
 {selectedRows.length>0&&<div className="campaign-card-actions">{selectedRows.length} selected <button className="small-button" onClick={()=>setSelected([])}>Clear selection</button>{!choices(selectedRows).length&&<span>Select applications from the same campaign and stage with an available action.</span>} {choices(selectedRows).map(next=><button className="small-button" key={next} onClick={()=>open(selectedRows,next)}>{next}</button>)}</div>}
 {result?.rows.length?<div className="table-wrap"><table className="data-table application-rows"><thead><tr>{!creator&&editable&&<th>Select</th>}<th>Campaign</th><th>{creator?'Organization':'Creator'}</th><th>Proposed fee</th><th>Status</th><th>Next step</th></tr></thead>
 <tbody>{result.rows.map(row=><tr key={row.id}>{!creator&&editable&&<td data-field="Select"><input type="checkbox" aria-label={'Select '+row.creator_name+' for '+row.campaign_title} checked={selected.includes(row.id)} onChange={e=>setSelected(old=>e.target.checked?[...old,row.id]:old.filter(id=>id!==row.id))}/></td>}
 <td data-field="Campaign"><strong>{row.campaign_title}</strong>{!creator&&<button className="small-button" onClick={()=>compare(row.campaign_id)}>Compare applicants</button>}<details><summary>View status history</summary><ol>{row.history.map(entry=><li key={entry.at+entry.stage}>{entry.stage} · {new Date(entry.at).toLocaleDateString('en-IN')}</li>)}</ol></details></td>
 <td data-field={creator?'Organization':'Creator'}>{creator?row.organization_name:row.creator_name}</td><td data-field="Proposed fee">{row.fee===null?'Unavailable':new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(Number(row.fee)/100)}</td>
 <td data-field="Status"><span className="status-pill">{row.state}</span></td><td data-field="Next step">{editable&&row.state==='Invited'&&<>{creator&&<p>Commercial terms are agreed separately.</p>}
 {(creator?['accept','decline'] as const:['withdraw'] as const).map(action=><button key={action} className="small-button" disabled={busy} onClick={()=>respond(row,action)}>{action[0].toUpperCase()+action.slice(1)} invitation</button>)}</>}
 {editable&&choices([row]).map(next=><button className="small-button" key={next} onClick={()=>open([row],next)}>{{Accepted:'Select creator',Shortlisted:'Shortlist',Withdrawn:'Withdraw application',Rejected:'Reject'}[next as 'Accepted'|'Shortlisted'|'Withdrawn'|'Rejected']}</button>)}</td></tr>)}</tbody></table></div>:
 <p className="empty-state">{result?'No applications in this view.':'Loading applications…'}</p>}
 {cursor&&<button className="small-button" onClick={()=>setCursor(null)}>First page</button>}
 {result?.more&&last&&<button className="small-button" onClick={()=>setCursor({at:last.updated_time,id:last.id})}>Next page</button>}
 {review&&<div className="dialog-backdrop"><section ref={dialog.panel} className="dialog-card" role="dialog" aria-modal="true" aria-label="Review application decision"><h2>Review application decision</h2>
 <p>{review.rows.length} application(s) for {review.rows[0].campaign_title} will move to {review.next}.</p>
 {review.next==='Accepted'&&<label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I reviewed the proposed fees and the outstanding evidence for availability and requirements.</label>}
 <div className="dialog-actions"><button className="small-button" disabled={busy} onClick={dialog.dismiss}>Back</button><button className="small-button primary" disabled={busy||review.next==='Accepted'&&!confirmed} onClick={decide}>Confirm decision</button></div></section></div>}
 </section>
}

