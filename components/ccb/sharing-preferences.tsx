'use client'
import {useEffect,useState} from 'react'
import {InsightDialog} from './insight-dialog'
import {ShieldCheck,LoaderCircle,ArrowUpRight} from 'lucide-react'
import {metricIds,metricRegistry,type PortfolioMetricId} from '@/lib/portfolio-disclosure'
import {Button} from '@/components/ui/button'

const groups=[
 {name:'Profile and growth',ids:['followers','netGrowth','growthPercent']},
 {name:'Performance and engagement',ids:['reach','views','interactions','likes','comments','shares','saves','engagementPerReach','contentViews','formatViews']},
 {name:'Audience insights',ids:['audienceCountries','audienceCities','audienceAges']},
 {name:'Collaboration history',ids:['completedCollaborations']}
] satisfies {name:string;ids:PortfolioMetricId[]}[]
type Props={workspace:string;revision:number;initial:string[];busy:boolean;save:(data:FormData,committed:()=>void)=>Promise<void>;status:string}
export function SharingPreferences({workspace,revision,initial,busy,save,status}:Props){
 // Store only local edits. New server values flow through untouched switches.
 const [edits,edit]=useState<Map<string,boolean>>(()=>new Map())
 const [group,open]=useState<(typeof groups)[number]>()
 const [seenRevision,setSeenRevision]=useState(revision)
 if(seenRevision!==revision){
  setSeenRevision(revision)
  // Once confirmed by the server an edit must never override a later revocation.
  edit(current=>new Map([...current].filter(([id,value])=>value!==initial.includes(id))))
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
 const change=(ids:PortfolioMetricId[],value:boolean)=>edit(current=>{
  const next=new Map(current)
  for(const id of ids){
   if(value===initial.includes(id))next.delete(id)
   else next.set(id,value)
  }
  return next
 })
 return <section className="panel consent-card" aria-labelledby="sharing-heading">
  <header><h2 id="sharing-heading"><ShieldCheck size={21}/>Sharing controls</h2></header>
  <p>Instagram sharing is paused. Select a category to edit individual metrics.</p>
  <form action={submit} aria-busy={busy}>
   <input type="hidden" name="workspace" value={workspace}/><input type="hidden" name="revision" value={revision}/>
   <input type="hidden" name="command" value="consent"/>
   {Array.from(choices,id=><input key={id} type="hidden" name="metrics" value={id}/>)}
   <div className="vi-groups">{groups.map(g=>{
    const {name,ids}=g,count=ids.filter(id=>choices.has(id)).length
    const mixed=count>0&&count<ids.length
    const description=count+' of '+ids.length+' selected'
    return <div key={name} className="vi-category" data-mixed={mixed} data-category={ids[0]}>
     <button type="button" className="vi-control" disabled={busy} aria-haspopup="dialog" onClick={()=>open(g)}>
      <strong>{name}</strong><small>{description} <ArrowUpRight size={13}/></small>
     </button>
     <input type="checkbox" role="switch" disabled={busy} checked={count===ids.length}
      aria-label={name+' - '+description} onChange={e=>mixed?open(g):change(ids,e.target.checked)}/>
    </div>
   })}</div>
   {group&&<InsightDialog title={group.name} close={()=>open(undefined)}>
    <p>Choose individual preferences. Save on the sharing page to apply changes.</p>
    <div className="vi-checks">{group.ids.map(id=><label key={id}>
     <input type="checkbox" value={id} checked={choices.has(id)} disabled={busy} onChange={e=>change([id],e.target.checked)}/>
     <span><strong>{metricRegistry[id].label}</strong><small>{metricRegistry[id].definition}</small></span>
    </label>)}</div>
    <div className="vi-actions"><button type="button" className="text-action" onClick={()=>change(group.ids,false)}>Clear category</button>
     <button type="button" className="text-action" onClick={()=>change(group.ids,true)}>Select all</button>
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