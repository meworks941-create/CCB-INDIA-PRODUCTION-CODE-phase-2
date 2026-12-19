'use client'
import {useEffect,useState} from 'react'
import {InsightDialog} from './insight-dialog'
import {Shield,LoaderCircle,Info} from 'lucide-react'
import {metricIds,metricRegistry} from '@/lib/portfolio-disclosure'
import {Button} from '@/components/ui/button'

import {primarySharing,editSharing,type SharingGroup} from '@/lib/portfolio-sharing-controls'

type Props={workspace:string;revision:number;initial:string[];busy:boolean;save:(data:FormData,committed:()=>void)=>Promise<void>;status:string}
export function SharingPreferences({workspace,revision,initial,busy,save,status}:Props){
 // Store only local edits. New server values flow through untouched switches.
 const [edits,edit]=useState<Map<string,boolean>>(()=>new Map())
 const [group,open]=useState<SharingGroup>()
 const [showResult,setShowResult]=useState(true)
 const [seenRevision,setSeenRevision]=useState(revision)
 if(seenRevision!==revision){
  setSeenRevision(revision)
  // A remote revision can include a revocation. Never merge stale grants into it.
  edit(new Map())
  open(undefined)
 }
 const choices=new Set(metricIds.filter(id=>edits.get(id)??initial.includes(id)))
 const discard=()=>edit(new Map())
 const submit=(data:FormData)=>{setShowResult(true);return save(data,discard)}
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
 const change=(category:SharingGroup,enable:boolean)=>{
  setShowResult(false)
  edit(current=>editSharing(current,initial,category.ids,enable))
 }
 return <section className="panel consent-card" aria-labelledby="sharing-heading">
  <header><h2 id="sharing-heading"><Shield aria-hidden="true" size={21}/>Sharing controls</h2></header>
  <p>Instagram sharing is paused. Your data stays private even when a preference is on.</p>
  <form action={submit} aria-busy={busy}>
   <input type="hidden" name="workspace" value={workspace}/><input type="hidden" name="revision" value={revision}/>
   <input type="hidden" name="command" value="consent"/>
   {Array.from(choices,id=><input key={id} type="hidden" name="metrics" value={id}/>)}
   <div className="vi-groups">{primarySharing.map(category=>{
    const {name,ids}=category
    // Existing grants count as on. Only an explicit group edit changes the saved metric set.
    const enabled=ids.some(id=>choices.has(id))
    const stateId='sharing-state-'+ids[0]
    return <div key={name} className="vi-category" data-category={ids[0]}>
     <button type="button" className="vi-control" aria-haspopup="dialog" aria-label={name+' measurements'} onClick={()=>open(category)}>
      <strong>{name} <Info size={15} aria-hidden="true"/></strong>
      <span>{category.description}</span>
      <small id={stateId}>{enabled?'On':'Off'}</small>
     </button>
     <button type="button" role="switch" disabled={busy} aria-checked={enabled}
      aria-label={name} aria-describedby={stateId} onClick={()=>change(category,!enabled)}/>
    </div>
   })}</div>
   <div className="preference-footer">
    <span role="status">{busy?'Saving preferences…':showResult&&status?status:dirty?'Unsaved changes':''}</span>
    <Button type="submit" disabled={busy||!dirty}>{busy&&<LoaderCircle className="animate-spin" aria-hidden="true"/>}Save preferences</Button>
   </div>
  </form>
  {group&&<InsightDialog title={group.name} close={()=>open(undefined)}>
   <ul className="vi-measurements">{group.ids.map(id=><li key={id}>{metricRegistry[id].label}</li>)}</ul>
  </InsightDialog>}
 </section>
}
