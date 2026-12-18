'use client'
import './visual-insights.css'
import {ReportHistory} from './report-history'
import {useEffect,useState} from 'react'
import {deliveryReport,deliveryBreakdown,saveDeliveryReport} from '@/app/professional/actions'
import {deliveryComparison} from '@/lib/foundation/professional'
type Model=Awaited<ReturnType<typeof deliveryReport>>
function Breakdown({workspace,campaign,report}:{workspace:string;campaign:string;report:NonNullable<Model>['report']}){
 const [offset,move]=useState(0),[open,expand]=useState(false),[version,refresh]=useState(0)
 const [detail,set]=useState<Awaited<ReturnType<typeof deliveryBreakdown>>>()
 useEffect(()=>{
  let active=true
  set(undefined)
  if(!open)return
  const reset=()=>{set(undefined);refresh(n=>n+1)}
  window.addEventListener('focus',reset)
  deliveryBreakdown(workspace,campaign,report.revision,offset).then(v=>{if(active)set(v)}).catch(()=>{if(active)set(null)})
  return ()=>{active=false;window.removeEventListener('focus',reset)}
 },[workspace,campaign,report.revision,offset,open,version])
 const prior=detail?.previous
 const delta=prior?deliveryComparison(report,prior,report.objective):null
 return <details onToggle={e=>expand(e.currentTarget.open)}><summary>Creator contributions and period comparison</summary>
 {open&&(detail===undefined?<p role="status">Loading delivery details…</p>:!detail?<p role="alert">Details unavailable. Reload the saved settings to check access and dates.</p>:<>
 <p>Counts reflect current delivery status grouped by mandatory deadline. Names stay out of the downloaded summary.</p>
 {prior?<><p>Preceding period · {prior.from} through {prior.through} · {prior.done} of {prior.total} fulfilled · {prior.published} of {prior.required} publication references</p>
 <p>{delta===null?'Both periods need eligible work for this objective.':(delta>0?'+':'')+delta.toFixed(1)+' percentage points for the selected objective'}</p></>
 :<p>{report.from?'No eligible previous period for comparison.':'Save a deadline range to compare with the preceding period of equal length.'}</p>}
 {!detail.rows.length&&<p>No contributing creators in this period.</p>}
 {detail.rows.slice(0,10).map((r,i)=><p key={offset+i}><strong>{r.name}</strong> · {r.done} of {r.total} fulfilled · {r.published} of {r.required} publication references</p>)}
 {offset>0&&<button className="small-button" onClick={()=>move(offset-10)}>Previous contributors</button>}
 {detail.rows.length>10&&<button className="small-button" onClick={()=>move(offset+10)}>Next contributors</button>}
 </>)}</details>
}
export function DeliveryReport({workspace,campaign}:{workspace:string;campaign:string}){
 const [data,set]=useState<Model>(),[version,reload]=useState(0),[busy,lock]=useState(false),[notice,say]=useState('')
 useEffect(()=>{
  let active=true
  set(undefined)
  deliveryReport(workspace,campaign).then(r=>{if(active)set(r)}).catch(()=>{if(active)set(null)})
  return ()=>{active=false}
 },[workspace,campaign,version])
 const refresh=()=>reload(x=>x+1)
 const retry=<button className="small-button" disabled={busy} onClick={refresh}>Reload saved settings</button>
 if(!data)return data===undefined?<p role="status">Loading report…</p>:<p role="alert">Report unavailable. {retry}</p>
 const r=data.report
 const publication=r.objective==='publication'
 const total=publication?r.required:r.total,n=publication?r.published:r.done
 async function download(){
  lock(true)
  try{
   const live=await deliveryReport(workspace,campaign,true)
   if(!live||JSON.stringify(live.report)!==JSON.stringify(r)){say('Access or results changed. Review the current report first.');refresh();return}
   const text=[r.title,'Mandatory deliverables · '+(r.from?r.from+' through '+r.through:'All deadlines'),
    'Contributing creators: '+r.contributors,'Fulfilled: '+r.done+' of '+r.total,'Publication references: '+r.published+' of '+r.required,
    'Objective: '+r.objective,'Generated '+new Date().toISOString(),'Operational counts only. No revenue or Instagram analytics included.'].join('\n')
   const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}))
   const link=document.createElement('a')
   link.download='campaign-delivery.txt';link.href=url;link.click()
   setTimeout(()=>URL.revokeObjectURL(url),1000)
   say('Download requested for the saved report.')
  }catch{say('Unable to export. Please retry.')}finally{lock(false)}
 }
 return <section className="panel panel-spaced" aria-label="Saved campaign report"><h3>{r.title}</h3>
 <div className="vi-delivery">
  <div className="vi-goal"><strong>{total?(100*n/total).toFixed(1)+'%':'—'}</strong>
   <span>{publication?'Publication references':'Fulfillment'}<small>{total?n+' of '+total+' required':'No eligible deliverables'}</small></span></div>
  <div>{[{label:'Fulfilled',count:r.done,max:r.total},{label:'Publication references',count:r.published,max:r.required}].map(item=>
   <div className="vi-progress" key={item.label}><span>{item.label}</span><b>{item.max?item.count+' / '+item.max:'Not required'}</b>
    {item.max>0&&<progress max={item.max} value={item.count} aria-label={item.label}/>}</div>)}</div>
 </div>
 <p>{r.from?r.from+' through '+r.through:'All deadlines'} &middot; {r.contributors} contributing creators</p>
 <p className="panel-description">Mandatory work on confirmed agreements only. Cancelled work and undated items in date filters are excluded. References don’t verify reach or sales.</p>
 {data.manage&&<form key={'settings:'+campaign+':'+r.revision} className="toolkit-form-grid" onSubmit={async e=>{
  e.preventDefault()
  const form=new FormData(e.currentTarget),from=String(form.get('from')),through=String(form.get('through'))
  if(!!from!==!!through||from>through){say('Enter both dates in order or clear both.');return}
  lock(true)
  try{
   const ok=await saveDeliveryReport(workspace,campaign,r.revision,String(form.get('objective')),from,through)
   say(ok?'Report settings saved.':'Check permissions and reload before retrying.')
   if(ok)refresh()
  }catch{say('Could not save settings. Please retry.')}finally{lock(false)}
 }}>
 <label>Objective<select name="objective" defaultValue={r.objective}><option value="fulfillment">Fulfillment</option><option value="publication">Publication references</option></select></label>
 <label>Due from<input name="from" type="date" defaultValue={r.from??''}/></label>
 <label>Due through<input name="through" type="date" defaultValue={r.through??''}/></label>
 <button className="small-button" disabled={busy}>Save report settings</button></form>}
 <div className="campaign-card-actions">{retry}<button className="small-button" disabled={busy} onClick={download}>Export saved report</button></div>
 <Breakdown key={'breakdown:'+campaign+':'+r.revision} workspace={workspace} campaign={campaign} report={r}/>
 <ReportHistory key={'history:'+campaign+':'+r.revision} workspace={workspace} id={campaign} creator={false}/>
 <p role="status">{notice}</p></section>
}

