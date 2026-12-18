'use client'
import {useEffect,useRef,useState} from 'react'
import {Plus,Archive,ArrowDownUp,RefreshCw} from 'lucide-react'
import {WorkspaceEditor,LibraryEmpty} from './workspace-editor'
import {listEntries,writeEntry} from '@/app/professional/actions'
import {indiaDay,rupees,toMinor,type Tool,type Entry,type Amendments,type Entries} from '@/lib/foundation/professional'

const names={quotation:'Quotation',expense:'Expense',template:'Negotiation template',brief:'Campaign brief','external-feedback':'Self-reported feedback'}
type Kind=keyof typeof names
const collections={brief:'Campaign briefs',template:'Negotiation templates',expense:'Expenses',quotation:'Quotes','external-feedback':'Private feedback',amendment:'Amendments'}
function useRecords<K extends Tool>(workspace:string,kind:K,resource:string|null){
 const [query,search]=useState(''),[oldest,sort]=useState(false)
 const [page,setPage]=useState(0),[archive,setArchive]=useState(false),[version,reload]=useState(0)
 const [message,note]=useState(''),[busy,lock]=useState(false)
 const [failed,fail]=useState(false)
 const [data,setData]=useState<Entries|Amendments|null>(null)
 useEffect(()=>{
  let active=true
  setData(null);fail(false)
  const load=()=>{void listEntries(workspace,kind,resource,page*10,archive,query,oldest).then(v=>{
   if(active){setData(v);fail(!v)}
  }).catch(()=>{if(active)fail(true)})}
  const timer=setTimeout(load,query?200:0)
  return ()=>{active=false;clearTimeout(timer)}
 },[workspace,kind,resource,page,archive,version,query,oldest])
 const retry=useRef<{fingerprint:string;id:string;operation:string}|null>(null)
 const running=useRef(false)
 const save=async (cmd:string,id:string|null,rev:number,fields:Record<string,string>={})=>{
  if(running.current)return false
  running.current=true
  lock(true)
  const fingerprint=JSON.stringify([workspace,kind,resource,id,rev,cmd,fields])
  if(retry.current?.fingerprint!==fingerprint)retry.current={fingerprint,id:id??crypto.randomUUID(),operation:crypto.randomUUID()}
  const ok=await writeEntry(workspace,kind,resource,retry.current.id,rev,cmd,fields,retry.current.operation).catch(()=>false)
  if(ok)retry.current=null
  running.current=false
  lock(false);note(ok?'Saved.':'Could not save. Check the fields or reopen the latest version.')
  if(ok){setPage(0);reload(v=>v+1)}
  return ok
 }
 const footer=<><p role="status">{failed?'Could not load this list. Check your access and try again.':!data?'Loading...':message}</p><div className="campaign-card-actions">
 {page>0&&<button disabled={busy} className="small-button" onClick={()=>setPage(page-1)}>Previous</button>}
 {data&&data.rows.length>10&&<button disabled={busy} className="small-button" onClick={()=>setPage(page+1)}>Next</button>}
 {(failed||kind==='amendment')&&<button className="small-button" disabled={busy} onClick={()=>reload(v=>v+1)}><RefreshCw size={16}/>{failed?'Try again':'Refresh history'}</button>}</div></>
 const filters=<div className="campaign-card-actions record-filters">
  <label>Search {kind==='brief'?'briefs':collections[kind].toLowerCase()}<input type="search" maxLength={120} className="form-control" disabled={busy} value={query}
   placeholder="Title, notes or date" onChange={e=>{search(e.target.value);setPage(0)}}/></label>
  <button className="small-button" disabled={busy} onClick={()=>{sort(!oldest);setPage(0)}} aria-label={oldest?'Sort newest first':'Sort oldest first'}><ArrowDownUp size={15}/>{oldest?'Oldest first':'Newest first'}</button>
  {(query||oldest)&&<button className="small-button" onClick={()=>{search('');sort(false);setPage(0)}}>Reset filters</button>}
 </div>
 return {data,page,archive,query,message,save,note,busy,footer,filters,toggle:()=>{setPage(0);setArchive(!archive)}}
}
export function ExternalFeedback({workspace,id}:{workspace:string;id:string}){
 const [opened,show]=useState(false)
 return <details onToggle={e=>{if(e.currentTarget.open)show(true)}}><summary>Private feedback history</summary>
 {opened&&<ProfessionalNotes kind="external-feedback" workspace={workspace} resource={id}/>}</details>
}
export function ProfessionalNotes({workspace,kind,resource=null}:{workspace:string;kind:Kind;resource?:string|null}){
 const state=useRecords(workspace,kind,resource)
 const data=state.data as Entries|null
 const [creating,create]=useState(false)
 const [edit,select]=useState<Entry|null>(null),[income,setIncome]=useState('')
 const dirty=useRef(false)
 const formRef=useRef<HTMLFormElement>(null)
 useEffect(()=>{
  const leaving=(event:BeforeUnloadEvent)=>{if(dirty.current){event.preventDefault();event.returnValue=true}}
  const navigate=(event:Event)=>{
   if(dirty.current&&!event.defaultPrevented&&!confirm('Discard unsaved changes?'))event.preventDefault()
  }
  window.addEventListener('ccb:leave-draft',navigate)
  window.addEventListener('beforeunload',leaving)
  return ()=>{window.removeEventListener('beforeunload',leaving);window.removeEventListener('ccb:leave-draft',navigate)}
 },[])
 useEffect(()=>{if(edit)formRef.current?.querySelector('input')?.focus()},[edit])
 const discard=()=>!dirty.current||confirm('Discard unsaved changes?')
 const cancel=()=>{if(discard()){dirty.current=false;select(null);create(false);state.note('')}}
 const amount=kind==='quotation'||kind==='expense'
 const label=names[kind]
 let net=''
 if(data?.expenses&&income)try{net='₹'+rupees(String(BigInt(toMinor(income))-BigInt(data.expenses)))}catch{net='Check the amount'}
 return <section className="panel panel-spaced" data-tool={kind}><div className="library-heading"><h2 className="panel-title">{state.archive?'Archived ':''}{collections[kind]}</h2>
 {!state.archive&&<button className="small-button primary" disabled={state.busy||!data} onClick={()=>{state.note('');create(true)}}><Plus size={17}/>{kind==='brief'?'Create draft':kind==='quotation'?'New quote':kind==='expense'?'Add expense':kind==='template'?'New template':'Add feedback'}</button>}</div>
 {kind!=='brief'&&<p>{kind==='external-feedback'?'Private feedback log. These entries never affect platform ratings.':'Private to you. Saving here does not issue an invoice, sign a contract or confirm payment.'}</p>}
 {kind==='expense'&&data?.expenses&&<><p>All active expenses ₹{rupees(data.expenses)}</p>
 <label>Compare with income (₹, unsaved estimate)<input inputMode="decimal" value={income} onChange={e=>setIncome(e.target.value)}/></label>
 {net&&<p>Estimated profit after recorded expenses {net}</p>}</>}
 {(creating||edit)&&<WorkspaceEditor title={(edit?'Edit ':'New ')+label.toLowerCase()} cancel={cancel} message={state.message} busy={state.busy}>
 <form ref={formRef} className="toolkit-form-grid" key={edit?.id??'add'} onChange={()=>{dirty.current=true}} onSubmit={async e=>{
  e.preventDefault()
  const form=e.currentTarget,fields=Object.fromEntries(new FormData(form)) as Record<string,string>
  if(!fields.title.trim()||(!amount&&!fields.body.trim())){state.note('Add a title and all required details.');return}
  try{if(amount)fields.minor=toMinor(fields.amount)}catch{state.note('Use rupees with up to two decimal places.');return}
  delete fields.amount
  if(await state.save('save',edit?.id??null,edit?.revision??0,fields)){dirty.current=false;form.reset();select(null);create(false)}
 }}>
 <label className="form-field">{label} title<input name="title" className="form-control" required maxLength={140} defaultValue={edit?.title}/></label>
 <label className="form-field">{kind==='brief'?'Plan date':'Record date'}<input className="form-control" required type="date" name="day" defaultValue={edit?.day??indiaDay()}/></label>
 {amount&&<label className="form-field">Amount (₹)<input className="form-control" name="amount" inputMode="decimal" required defaultValue={edit?.minor?rupees(edit.minor):''}/></label>}
 <label className="form-field record-detail">Details<textarea className="form-control" required={!amount} name="body" maxLength={2000} defaultValue={edit?.body}/></label>
 <div className="campaign-card-actions record-save"><button className="small-button primary" disabled={state.busy||!data}>{edit?'Save changes':kind==='brief'?'Save draft':'Save '+label.toLowerCase()}</button>
 <button type="button" className="small-button" disabled={state.busy} onClick={cancel}>Cancel</button></div></form></WorkspaceEditor>}
 <div className="record-tools"><button disabled={!!edit||state.busy} className="small-button" onClick={()=>{if(discard()){dirty.current=false;state.toggle()}}}><Archive size={16}/>{state.archive?'View active':'View archive'}</button>
 {state.filters}</div>
 {state.footer}
 {data&&!data.rows.length&&<LibraryEmpty title={state.query?'No matches':state.archive?'Archive is empty':kind==='brief'?'Start your first brief':'No '+collections[kind].toLowerCase()+' yet'} detail={state.query?'Try another title or date.':state.archive?'Archived items will appear here.':kind==='brief'?'Drafts stay private to your workspace.':'Your saved work will appear here.'}/>}
 {data?.rows.slice(0,10).map(row=><article className="library-item" key={row.id} style={{overflowWrap:'anywhere'}}><h3>{row.title}</h3><p>{row.day} {row.minor&&' · ₹'+rupees(row.minor)}</p><p style={{whiteSpace:'pre-wrap'}}>{row.body}</p>
 {!state.archive&&<><button className="small-button" disabled={state.busy||edit?.id===row.id} onClick={()=>{if(discard()){state.note('');dirty.current=false;select(row)}}}>Edit</button>
 <button className="small-button" onClick={async()=>{try{await navigator.clipboard.writeText([row.title,row.day,row.minor&&'₹'+rupees(row.minor),row.body].filter(Boolean).join('\n'));state.note('Copied.')}catch{state.note('Select the text to copy manually.')}}}>Copy details</button></>}
 <button disabled={state.busy||!!edit} className="small-button" onClick={()=>{if(state.archive||confirm('Move this to the archive? You can restore it later.'))void state.save(state.archive?'restore':'archive',row.id,row.revision)}}>{state.archive?'Restore':'Archive'}</button>
 </article>)}</section>
}
type AgreementProps={workspace:string;id:string;active:boolean;refresh:()=>void}
export function AmendmentHistory(props:AgreementProps){
 const [open,expand]=useState(false)
 return <details onToggle={e=>expand(e.currentTarget.open)}><summary>Agreement amendments</summary>
 {open&&<AgreementChanges {...props}/>}</details>
}
function AgreementChanges({workspace,id,active,refresh}:AgreementProps){
 const state=useRecords(workspace,'amendment',id),data=state.data as Amendments|null
 const [unit,select]=useState(''),[edit,change]=useState(false)
 const selected=data?.units.find(u=>u.id===unit)??data?.units[0]
 return <>
 <p>Change delivery instructions or a deadline. Original terms and payment records stay intact. Both parties must agree. Do not use this form to change fees, rights, deliverable counts or approval rules.</p>
 {active&&data?.units.length&&state.page===0&&!data.rows.some(x=>!x.decision)?<form className="toolkit-form-grid" onSubmit={async e=>{
  e.preventDefault()
  const fields=Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>
  if(!selected||(!fields.day&&!edit)||((!fields.day||fields.day===selected.day)&&(!edit||fields.instructions.trim()===selected.requirements))){state.note('Change the deadline or instructions first.');return}
  if(!confirm('Send these exact changes for independent review?'))return
  if(await state.save('propose',null,data.revision,{...fields,unitRevision:String(selected.revision)}))refresh()
 }}>
 <label>Deliverable<select name="unit" required value={selected?.id??''} onChange={e=>{select(e.target.value);change(false)}}>{data.units.map(u=><option key={u.id} value={u.id}>{u.title} · {u.day??'No date'}</option>)}</select></label>
 <p>Current instructions · {selected?.requirements||'None'}</p>
 <label>New deadline (optional)<input key={selected?.id} name="day" type="date" min={indiaDay()}/></label>
 <label><input type="checkbox" checked={edit} onChange={e=>change(e.target.checked)}/> Revise delivery instructions</label>
 {edit&&<label>Proposed instructions<textarea name="instructions" required maxLength={2000} defaultValue={selected?.requirements}/></label>}
 <label>Reason<textarea required name="body" maxLength={600}/></label>
 <button className="small-button" disabled={state.busy}>Propose amendment</button></form>:null}
 {data?.rows.slice(0,10).map(x=><article key={x.id}><strong>Version {x.version} · {x.title}</strong>
 <p>{x.mine?'Your proposal':'Partner proposal'} · {x.prior??'No date'} → {x.day??'No date'} · {x.decision?({accept:'Accepted',decline:'Declined',withdraw:'Withdrawn'}[x.decision]):active?'Awaiting decision':'Closed without acceptance'}</p>
 {x.instructions&&<div style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}><p>Previous instructions · {x.previous||'None'}</p><p>Proposed instructions · {x.instructions}</p></div>}
 <p>{x.body}</p><small>Proposed {new Date(x.created).toLocaleString('en-IN')}{x.decided&&' · Decided '+new Date(x.decided).toLocaleString('en-IN')}</small>
 {active&&!x.decision&&(x.mine?['withdraw']:['accept','decline']).map(cmd=><button className="small-button" key={cmd} disabled={state.busy} onClick={async()=>{
  if(confirm('Confirm '+cmd+' for version '+x.version+' including the exact changes shown?')&&await state.save(cmd,x.id,x.version))refresh()
 }}>{cmd}</button>)}</article>)}
 {state.footer}</>
}

