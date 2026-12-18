'use client'
import {CaseEvidence} from './case-evidence'
import {useEffect,useState} from 'react'
import {casesPage,decideCase,inspectEvidence,reportIncident} from '@/app/commercial/actions'
import {categories,type Action,type Target} from '@/lib/moderation/model'
import {ReportDialog,caseStatus} from './reporting'

export function SafetyReportButton({workspace,target,title}:{workspace:string;target:Target;title:string}){
 const [open,setOpen]=useState(false)
 return <><button className="small-button" type="button" onClick={()=>setOpen(true)}>Report {title}</button>
 {open&&<ReportDialog draft={{target,title}} close={()=>setOpen(false)} source={{submit:async(input)=>{
  const result=await reportIncident(workspace,input)
  if(!result.ok)throw Error(result.message)
  return result.value
 }}}/>}</>
}
type Page=Extract<Awaited<ReturnType<typeof casesPage>>,{ok:true}>['value']
type Evidence=Extract<Awaited<ReturnType<typeof inspectEvidence>>,{ok:true}>['value']
export function AuthenticatedSafety({workspace,creator=false}:{workspace:string|null;creator?:boolean}){
 const [filter,search]=useState('')
 const [data,setData]=useState<Page|null>(null),[cursor,setCursor]=useState<string|null>(null),[version,setVersion]=useState(0)
 const [selected,setSelected]=useState(''),[reason,setReason]=useState(''),[notice,setNotice]=useState(''),[restriction,setRestriction]=useState('')
 const [evidence,setEvidence]=useState<Evidence|null>(null),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false)
 useEffect(()=>{let live=true
  setData(null);setEvidence(null)
  casesPage(workspace,cursor).then(r=>{if(live){if(r.ok)setData(r.value);else{setData(null);setMsg(r.message)}}}).catch(()=>{if(live)setMsg('Unable to load cases.')})
  return ()=>{live=false}
 },[workspace,cursor,version])
 const item=data?.rows.find(row=>row.id===selected)
 const move=(id:string)=>{setSelected(id);setReason('');setNotice('');setRestriction('');setEvidence(null);setMsg('')}
 const change=async(action:Action)=>{
  if(!item||busy)return
  if(['withdraw','dismiss','resolve','restrict-review','restrict-social','reverse','warn'].includes(action)&&!confirm('Confirm '+action.replaceAll('-',' ')+' for '+item.reference+'?'))return
  setBusy(true)
  try{
   const r=await decideCase(workspace,item.id,item.revision,action,reason,notice,restriction||null,crypto.randomUUID())
   move(item.id);setMsg(r.ok?'Case updated.':r.message);setVersion(v=>v+1)
  }catch{setMsg('Unable to save. Check the current case and retry.')}finally{setBusy(false)}
 }
 const inspect=async()=>{
  if(!item||busy)return
  setBusy(true)
  setEvidence(null)
  try{const r=await inspectEvidence(item.id,crypto.randomUUID());if(r.ok)setEvidence(r.value);else setMsg(r.message)}catch{setMsg('Unable to inspect evidence.')}finally{setBusy(false)}
 }
 const actions:Action[]=!item?[]:workspace?(item.status==='submitted'?['withdraw']:item.status==='needs-information'?['respond']:[]):
   item.status==='under-review'?['request-information','note','dismiss','resolve','warn','restrict-social',...(item.target==='review'?['restrict-review' as const]:[]),'reverse']:
   item.status==='resolved'?['reopen','reverse']:item.status==='dismissed'?['reopen']:['submitted','reopened'].includes(item.status)?['start']:[]
 return <section className="panel" style={{overflowWrap:'anywhere',minWidth:0}}><div className="panel-head"><h2 className="panel-title">{workspace?'Your safety reports':'Moderation queue'}</h2></div>
 <label className="form-field">Search this page by reference, category or status<input type="search" className="form-control" disabled={busy} value={filter} onChange={e=>{move('');search(e.target.value)}}/></label>
 {filter&&<button className="small-button" disabled={busy} onClick={()=>search('')}>Clear search</button>}
 {msg&&<p role="status">{msg}</p>}{data?.rows.filter(row=>[row.reference,categories[row.category].label,caseStatus[row.status]].join(' ').toLowerCase().includes(filter.trim().toLowerCase())).map(row=><article key={row.id}><strong>{row.reference}</strong> · {categories[row.category].label} · {caseStatus[row.status]} <button type="button" className="small-button" disabled={busy} onClick={()=>move(row.id)}>Open case</button></article>)}
 {data&&!data.rows.length&&<p>No cases in this view.</p>}
 {data?.notices.map((notice,i)=><article key={i}><strong>{notice.action.replaceAll('-',' ')} {notice.reversed?'· Reversed':''}</strong>
 <p>{notice.notice}</p><time>{new Date(notice.at_time).toLocaleString()}</time></article>)}
 {item&&<section key={item.id}><h3>{item.reference}</h3>{item.explanation&&<p>{item.explanation}</p>}{item.request&&<p>Information requested · {item.request}</p>}{item.notice&&<p>{item.notice}</p>}
 <button type="button" className="small-button" disabled={busy} onClick={()=>move('')}>Close case</button>
 {creator&&workspace&&<CaseEvidence workspace={workspace} id={item.id} revision={item.revision} editable={['submitted','needs-information'].includes(item.status)}/>}
 {!workspace&&<button type="button" className="small-button" onClick={inspect} disabled={busy}>Inspect case evidence</button>}
 {evidence?.evidence.map((e,i)=><article key={i}><strong>{e.kind}</strong><p>{e.explanation}</p><p>{e.facts}</p>{e.excerpt&&<blockquote>{e.excerpt}</blockquote>}</article>)}
 {evidence&&<><details><summary>Decision history</summary>{evidence.decisions.map(d=><p key={d.revision}>{new Date(d.at).toLocaleString()} · {d.action} · {d.reason}</p>)}</details>
 <details><summary>Evidence access history</summary>{evidence.accesses.map((a,i)=><p key={i}>{new Date(a.at).toLocaleString()} · {a.result}</p>)}</details></>}
 {actions.length>0&&<label className="form-field">Reason or response<textarea className="form-control" maxLength={2000} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
 {!workspace&&actions.length>0&&<label className="form-field">Participant notice<input className="form-control" maxLength={2000} value={notice} onChange={e=>setNotice(e.target.value)}/></label>}
 {actions.includes('reverse')&&!!evidence?.restrictions.length&&<label className="form-field">Active restriction<select className="form-control" value={restriction} onChange={e=>setRestriction(e.target.value)}><option value="">Choose a restriction</option>{evidence.restrictions.map(r=><option key={r.id} value={r.id}>{r.scope} · {r.id}</option>)}</select></label>}
 <div className="dialog-actions" style={{flexWrap:'wrap'}}>{actions.map(action=><button key={action} data-action={action} className="small-button" onClick={()=>change(action)} disabled={busy||action==='reverse'&&!restriction}>{action.replaceAll('-',' ')}</button>)}</div>
 </section>}
 {cursor&&<button className="small-button" onClick={()=>{move('');setCursor(null)}}>First page</button>}
 {data?.more&&<button className="small-button" onClick={()=>{move('');setCursor(data.rows.at(-1)!.id)}}>Next page</button>}
 </section>
}

