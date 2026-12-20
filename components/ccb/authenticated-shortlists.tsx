'use client'
import {workspaceHref} from '@/lib/foundation/workspace-navigation'
import {useEffect,useState} from 'react'
import {changeShortlist,shortlistPage} from '@/app/commercial/actions'
import {CreatorCard} from './creator-profile'
import {CampaignPicker} from './campaign-picker'

type Page=Extract<Awaited<ReturnType<typeof shortlistPage>>,{ok:true}>['value']
type Input=Parameters<typeof changeShortlist>[1]
export function SaveCreator({workspace,creator}:{workspace:string;creator:string}){
 const [status,setStatus]=useState(''),[busy,setBusy]=useState(false)
 return <><button className="small-button" disabled={busy} onClick={async()=>{
  setBusy(true)
  try{const reply=await changeShortlist(workspace,{list:null,revision:'0',action:'add',members:[creator],operation:crypto.randomUUID()})
   setStatus(reply.ok?'Creator saved.':reply.message)
  }catch{setStatus('Unable to save creator.')}finally{setBusy(false)}
 }}>Save creator</button>{status&&<p role="status">{status}</p>}</>
}
export function AuthenticatedShortlists({workspace,editable}:{workspace:string;editable:boolean}){
 const [list,setList]=useState<string|null>(null),[after,setAfter]=useState<string|null>(null),[page,setPage]=useState<Page|null>(null)
 const [version,setVersion]=useState(0),[status,setStatus]=useState(''),[busy,setBusy]=useState(false)
 const [name,setName]=useState(''),[campaign,setCampaign]=useState('')
 const [selected,setSelected]=useState<string[]>([]),[destination,setDestination]=useState('')
 const [failed,fail]=useState(false)
 useEffect(()=>{
  let live=true
  setPage(null);fail(false)
  shortlistPage(workspace,list,after).then(r=>{if(live){if(r.ok)setPage(r.value);else {fail(true);setStatus(r.message)}}}).catch(()=>{if(live){fail(true);setStatus('Unable to read this list.')}})
  return ()=>{live=false}
 },[workspace,list,after,version])
 const active=page?.lists.find(l=>l.id===list)
 const move=(id:string|null)=>{setName('');setDestination('');setList(id);setAfter(null);setSelected([])}
 async function apply(input:Omit<Input,'operation'>){
  if(busy)return
  setBusy(true)
  try{
   const r=await changeShortlist(workspace,{...input,operation:crypto.randomUUID()})
   if(r.ok){setSelected([]);setDestination('');setStatus('Shortlist updated.');if(input.action==='delete')move(null);if(input.action==='create')move(input.list);setName('')}
   else setStatus(r.message)
   setVersion(n=>n+1)
  }catch{setStatus('Unable to update the shortlist.')}finally{setBusy(false)}
 }
 const target=page?.lists.find(l=>l.id===destination)
 return <section className="panel discovery-panel"><h2 className="panel-title">Creator shortlists</h2>
 <div className="module-toolbar"><label className="form-field">Show list<select className="form-control" value={list??''} onChange={e=>move(e.target.value||null)}><option value="">Saved creators</option>{page?.lists.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label></div>
 {editable&&<details><summary>Manage shortlists</summary><label className="form-field">List name<input className="form-control" value={name} maxLength={80} onChange={e=>setName(e.target.value)}/></label>
 <CampaignPicker workspace={workspace} value={campaign} onSelect={setCampaign} shortlist/>
  <button className="small-button" disabled={busy||!name.trim()} onClick={()=>apply({list:crypto.randomUUID(),revision:'0',action:'create',name,campaign:campaign||null})}>Create shortlist</button>
 {active&&<><button className="small-button" disabled={busy||!name.trim()} onClick={()=>apply({list,revision:active.revision,action:'rename',name})}>Rename shortlist</button>
 <button className="small-button" disabled={busy} onClick={()=>{if(window.confirm('Delete this shortlist and its memberships?'))void apply({list,revision:active.revision,action:'delete'})}}>Delete shortlist</button></>}</details>}
 {status&&<p role="status">{status}</p>}
 {!page&&(failed?<button className="small-button" onClick={()=>{setStatus('');setVersion(n=>n+1)}}>Retry</button>:<p role="status">Loading shortlist…</p>)}
 {!!page?.members.length&&<div className="creator-directory related-creators"><div className="creator-grid">
 {page.members.map(m=><CreatorCard key={m.id} row={{...m,photo:null,username:null,languages:[],verified:false,metrics:[]}}
   href={m.discoverable?workspaceHref(workspace,'Discover Creators')+'&creator='+m.id:undefined}
   tools={<label className="select-creator"><input type="checkbox" disabled={busy} aria-label={'Select '+m.name} checked={selected.includes(m.id)}
    onChange={e=>setSelected(ids=>e.target.checked?[...ids,m.id]:ids.filter(id=>id!==m.id))}/>Select</label>}/>)}
 </div></div>}
 {page&&!page.members.length&&<p>No visible creators in this list.</p>}
 {active?.campaign_id&&<a className="small-button" href={workspaceHref(workspace,'Budget optimizer')+'&campaign='+active.campaign_id}>Plan budget</a>}
 {selected.length>0&&<button className="small-button" disabled={busy} onClick={()=>setSelected([])}>Clear selection ({selected.length})</button>}
 {selected.length>4&&<p role="status">Select up to four creators to compare.</p>}
 {selected.length>0&&selected.length<=4&&<a className="small-button" href={workspaceHref(workspace,'Creator Comparison')+'&compare='+selected.join(',')}>Compare selected</a>}
 {editable&&selected.length>0&&<div className="module-toolbar"><label>Destination shortlist<select className="form-control" value={destination} onChange={e=>setDestination(e.target.value)}><option value="">Select a shortlist</option>{page?.lists.filter(l=>l.id!==list).map(l=><option value={l.id} key={l.id}>{l.name}</option>)}</select></label>
 <button className="small-button" disabled={busy||!target} onClick={()=>target&&apply({list:target.id,revision:target.revision,action:'add',members:selected})}>Add selected</button>
 <button className="small-button" disabled={busy} onClick={()=>{if(confirm('Remove these creators from this shortlist?'))void apply({list,revision:active?.revision??'0',action:'remove',members:selected})}}>Remove selected</button></div>}
 {after&&<button className="small-button" disabled={busy} onClick={()=>setAfter(null)}>First page</button>}{page?.more&&<button className="small-button" onClick={()=>setAfter(page.members.at(-1)!.id)}>Next page</button>}</section>
}
