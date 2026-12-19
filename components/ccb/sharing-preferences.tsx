'use client'
import {useEffect,useState} from 'react'
import {InsightDialog} from './insight-dialog'
import {ShieldCheck,LoaderCircle,ArrowUpRight} from 'lucide-react'
import {metricIds,metricRegistry,type PortfolioMetricId} from '@/lib/portfolio-disclosure'
import {Button} from '@/components/ui/button'

import {primarySharing,otherSharing,groupSelection,editSharing,type SharingGroup} from '@/lib/portfolio-sharing-controls'

type Props={workspace:string;revision:number;initial:string[];busy:boolean;save:(data:FormData,committed:()=>void)=>Promise<void>;status:string}
export function SharingPreferences({workspace,revision,initial,busy,save,status}:Props){
 // Store only local edits. New server values flow through untouched switches.
 const [edits,edit]=useState<Map<string,boolean>>(()=>new Map())
 const [group,open]=useState<SharingGroup>()
 const [seenRevision,setSeenRevision]=useState(revision)
 if(seenRevision!==revision){
  setSeenRevision(revision)
  // A remote revision can include a revocation. Never merge stale grants into it.
  edit(new Map())
  open(undefined)
 }
 const choices=new Set(metricIds.filter(id=>edits.get(id)??initial.includes(id)))
 const discard=()=>edit(new Map())
 const submit=(data:FormData)=>save(data,discard)
 const dirty=metricIds.some(id=>choices.has(id)!==initial.includes(id))
 useEffect(()=>{
  if(!dirty)return
  const guard=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true}
  const navigate=(e:Event)=>{
   if(!e.defaultPrevented&&!confirm('Discard unsaved analytics sharing changes?'))e.preventDefault()
  }
  window.addEventListener('ccb:leave-draft',navigate)
  window.addEventListener('beforeunload',guard)
  return ()=>{window.removeEventListener('beforeunload',guard);window.removeEventListener('ccb:leave-draft',navigate)}
 },[dirty])
 const change=(ids:PortfolioMetricId[],value:boolean)=>edit(current=>editSharing(current,initial,ids,value))
 return <section className="panel consent-card" aria-labelledby="sharing-heading">
  <header><h2 id="sharing-heading"><ShieldCheck size={21}/>Sharing controls</h2></header>
  <p>Instagram data stays private while sharing is paused. Save your preferences here.</p>
  <form action={submit} aria-busy={busy}>
   <input type="hidden" name="workspace" value={workspace}/><input type="hidden" name="revision" value={revision}/>
   <input type="hidden" name="command" value="consent"/>
   {Array.from(choices,id=><input key={id} type="hidden" name="metrics" value={id}/>)}
   <div className="vi-groups">{primarySharing.map(g=>{
    const {name,ids}=g
    const {count,all,mixed}=groupSelection(g,choices)
    const description=mixed?'Custom · '+count+' of '+ids.length:all?'All selected':'None selected'
    return <div key={name} className="vi-category" data-mixed={mixed} data-category={ids[0]}>
     <button type="button" className="vi-control" disabled={busy} aria-haspopup="dialog" onClick={()=>open(g)}>
      <strong>{name}</strong><span>{g.description}</span><small>{description} <ArrowUpRight size={13}/></small>
     </button>
     <input type="checkbox" role="switch" disabled={busy} checked={all} aria-haspopup={mixed?'dialog':undefined}
      aria-label={name+' - '+description} onChange={e=>mixed?open(g):change(ids,e.target.checked)}/>
    </div>
   })}</div>
   <button type="button" className="vi-other" disabled={busy} aria-haspopup="dialog" onClick={()=>open(otherSharing)}>
    <strong>{otherSharing.name} <ArrowUpRight size={14}/></strong>
    <span>{otherSharing.description} · {groupSelection(otherSharing,choices).count} of {otherSharing.ids.length}</span>
   </button>
   {group&&<InsightDialog title={group.name} close={()=>open(undefined)}>
    <p>Choose individual preferences, then save to apply changes.</p>
    <div className="vi-checks">{group.ids.map(id=><label key={id}>
     <input type="checkbox" value={id} checked={choices.has(id)} disabled={busy} onChange={e=>change([id],e.target.checked)}/>
     <span><strong>{metricRegistry[id].label}</strong><small>{metricRegistry[id].definition}</small></span>
    </label>)}</div>
    <div className="vi-actions"><button type="button" className="text-action" onClick={()=>change(group.ids,false)}>Clear category</button>
     {group!==otherSharing&&<button type="button" className="text-action" onClick={()=>change(group.ids,true)}>Select all</button>}
     <Button type="button" onClick={()=>open(undefined)}>Done</Button></div>
   </InsightDialog>}
   <div className="preference-footer">
    <span role="status">{busy?'Saving preferences…':dirty?'Unsaved changes':status||initial.length+' of '+metricIds.length+' selected'}</span>
    <div className="campaign-card-actions">
     <button type="button" className="small-button" data-tone="danger" disabled={busy||!initial.length} hidden={!initial.length}
      onClick={()=>{
       if(!confirm('Withdraw all analytics sharing preferences? This leaves your portfolio visibility unchanged.'))return
       const data=new FormData()
       data.set('workspace',workspace);data.set('revision',String(revision));data.set('command','consent')
       void submit(data)
      }}>Withdraw all</button>
     {dirty&&<button type="button" className="text-action" disabled={busy} onClick={discard}>Discard changes</button>}
     <Button type="submit" disabled={busy||!dirty}>{busy&&<LoaderCircle className="animate-spin" aria-hidden="true"/>}Save preferences</Button>
    </div>
   </div>
   {dirty&&status&&<p role="status">{status}</p>}
  </form>
 </section>
}