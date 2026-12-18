'use client'
import {useEffect,useState} from 'react'
import {executionPage,executeWork,reviewWork,cancelWork} from '@/app/commercial/actions'
import {AmendmentHistory} from './professional-tools'
import {ReviewForm} from './reputation'
import {SafetyReportButton} from './authenticated-safety'
import {ExecutionWorkspace} from './execution-workspace'
type Records=Extract<Awaited<ReturnType<typeof executionPage>>,{ok:true}>['value']
function FeedbackPanel({workspace,id,target,feedback,refresh}:{workspace:string;id:string;target:string;feedback:Records['rows'][number]['feedback'];refresh:()=>void}){
 return <section>{feedback?.map(row=><article key={row.id}><h3>{row.own?'Your review':'Partner review'} · {row.published?'Published':'Pending publication'}</h3><p>{row.rating} of 5 stars</p><p>{row.feedback}</p>
 {!row.own&&row.published&&<SafetyReportButton workspace={workspace} title="review" target={{kind:'review',review:row.id}}/>}</article>)}
 {feedback&&!feedback.some(row=>row.own)&&<ReviewForm id={id} target={target} source={{submit:async(coll,input)=>{
  const reply=await reviewWork(workspace,coll,input,input.operation)
  if(!reply.ok)throw Error(reply.message)
  refresh()
 }}}/>}</section>
}
export function AuthenticatedExecution({workspace,side,page,onNavigate}:{workspace:string;side:'brand'|'agent'|'creator';page:string;onNavigate:(page:string)=>void}){
 const [data,setData]=useState<Records|null>(null),[after,setAfter]=useState<string|null>(null),[version,setVersion]=useState(0),[message,setMessage]=useState('')
 useEffect(()=>{let live=true
  executionPage(workspace,after).then(res=>{if(!live)return;if(res.ok)setData(res.value);else {setData(null);setMessage(res.message)}}).catch(()=>{if(live){setData(null);setMessage('Unable to load execution records.')}})
  return ()=>{live=false}
 },[workspace,after,version])
 const creator=side==='creator'
 const reviews=(r:Records['rows'][number])=>r.lifecycle==='completed'?<FeedbackPanel feedback={data?.rows.find(item=>item.id===r.id)?.feedback??[]} refresh={()=>setVersion(v=>v+1)} key={'feedback:'+r.id} workspace={workspace} id={r.id} target={creator?r.brand:r.creator}/>:null
 return <>{message&&<p role="status">{message}</p>}{data?page==='Reviews'?<section className="panel"><h2>Completed collaborations</h2>
 {data.rows.filter(r=>r.lifecycle==='completed').map(r=><article key={r.id}><h3>{r.campaign}</h3>{reviews(r)}</article>)}{!data.rows.some(r=>r.lifecycle==='completed')&&<p>No completed collaborations on this page.</p>}</section>:
 <ExecutionWorkspace role={creator?'creator':'brand'} commercialSide={side==='agent'?'agent':'brand'} records={data.rows}
  reviewFirst={page==='Content Approvals'||page==='Deliverable reviews'} onCampaigns={()=>onNavigate('Campaigns')} onPayments={()=>onNavigate(creator?'Earnings':'Campaign Payments')}
  participantTools={r=><><AmendmentHistory key={'amendments:'+r.id} workspace={workspace} id={r.id} active={['confirmed','in-progress'].includes(r.lifecycle)} refresh={()=>setVersion(v=>v+1)}/><SafetyReportButton workspace={workspace} target={{kind:'collaboration',collaboration:r.id}} title="collaboration conduct"/>
   {['confirmed','in-progress'].includes(r.lifecycle)&&<button className="small-button" onClick={async()=>{
    if(!confirm('Cancel this collaboration? Delivery will close. The agreement and financial obligations will stay on record.'))return
    const result=await cancelWork(workspace,r.id,r.revision,crypto.randomUUID()).catch(()=>null)
    setMessage(result?.ok?'Collaboration cancelled.':result?.message??'Unable to cancel the collaboration.')
    setVersion(v=>v+1)
   }}>Cancel collaboration</button>}
   {r.lifecycle==='completed'&&<FeedbackPanel feedback={data?.rows.find(item=>item.id===r.id)?.feedback??[]} refresh={()=>setVersion(v=>v+1)} key={'feedback:'+r.id} workspace={workspace} id={r.id} target={creator?r.brand:r.creator}/>}</>}
  onAction={async(id,rev,action)=>{try{const reply=await executeWork(workspace,id,rev,crypto.randomUUID(),action)
   setMessage(reply.ok?'Execution updated.':reply.message);setVersion(n=>n+1);return reply.ok
  }catch{setMessage('Unable to update execution.');return false}}}/>:!message&&<p>Loading collaboration details…</p>}
 {after&&<button className="small-button" onClick={()=>{setData(null);setAfter(null)}}>First page</button>}
 {data?.more&&<button className="small-button" onClick={()=>{setData(null);setAfter(data.rows.at(-1)!.id)}}>Next page</button>}
 </>
}

