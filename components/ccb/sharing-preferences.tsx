'use client'
import {useEffect,useState,type ReactNode} from 'react'
import {InsightDialog} from './insight-dialog'
import {Shield,LoaderCircle,Info} from 'lucide-react'
import {metricIds,metricRegistry} from '@/lib/portfolio-disclosure'
import {Button} from '@/components/ui/button'

import {primarySharing,editSharing,switchSharing,performanceOptions,previewGrants,type SharingGroup} from '@/lib/portfolio-sharing-controls'

type Props={recipients?:(dirty:boolean)=>ReactNode;workspace:string;revision:number;initial:string[];busy:boolean;save:(data:FormData,committed:()=>void)=>Promise<void>;status:string}
export function SharingPreferences({recipients,workspace,revision,initial,busy,save,status}:Props){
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
 const effective=previewGrants(choices,()=>true)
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
  edit(current=>switchSharing(current,initial,category,enable))
 }
 return <section className="panel consent-card" aria-labelledby="sharing-heading">
  <header><h2 id="sharing-heading"><Shield aria-hidden="true" size={21}/>Sharing controls</h2></header>
  <p>Choose measurements, then approve each internal audience separately.</p>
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
      <span>{category===primarySharing[0]?
       !enabled?'Reach, views, total engagement, engagement rate, likes, comments, shares and saves':
       !effective.has('engagementPerReach')?'Engagement rate is off':
       'Includes total engagement and engagement rate'
       :category.description}</span>
      {enabled&&<span>{(category===primarySharing[0]?performanceOptions:ids).filter(id=>choices.has(id)).length} selected · View measurements</span>}
      <small id={stateId}>{enabled?'On':'Off'}</small>
     </button>
     <button type="button" role="switch" disabled={busy} aria-checked={enabled}
      aria-label={name} aria-describedby={stateId} onClick={()=>change(category,!enabled)}/>
    </div>
   })}</div>
   {dirty&&<p>Saving changes ends both internal approvals. Review each audience again after saving.</p>}
   <div className="preference-footer">
    <span role="status">{busy?'Saving preferences…':showResult&&status?status:dirty?'Unsaved changes':''}</span>
    <Button type="submit" disabled={busy||!dirty}>{busy&&<LoaderCircle className="animate-spin" aria-hidden="true"/>}Save preferences</Button>
   </div>
  </form>
  {recipients?.(dirty||busy)}
  {group&&<InsightDialog title={group.name} close={()=>open(undefined)}>
   <p>Selected measurements set the limit for your preview and recipient approvals.</p>
   <div className="sharing-options">
    {(group===primarySharing[0]?performanceOptions:group.ids).map(id=>
     <div key={id} data-on={choices.has(id)}>
      <span>{id==='interactions'?'Total engagement':id==='engagementPerReach'?'Engagement rate':metricRegistry[id].label}</span>
      <small>{!choices.has(id)?'Off':effective.has(id)?'On':'Requires other selections'}</small>
     </div>)}
   </div>
   {group===primarySharing[0]&&<>
    <p>Turning on My Performance includes total engagement and rate. Internal discovery prioritizes totals over likes, comments, shares and saves. Followers take priority over audience breakdowns.</p>
    <div className="review-options">
     <button type="button" className="small-button" disabled={busy} onClick={()=>{
      const include=!effective.has('engagementPerReach')
      setShowResult(false)
      edit(old=>editSharing(old,initial,include?['reach','views','interactions','engagementPerReach']:['interactions','engagementPerReach'],include))
     }}>{effective.has('engagementPerReach')?'Use individual components':'Include total engagement and rate'}</button>
     <p>Including engagement also selects reach and views.</p>
     {(['followers','formatViews'] as const).map(id=><button key={id} type="button" className="small-button" disabled={busy||(!choices.has(id)&&
       (id==='formatViews'?!choices.has('views'):!primarySharing[0].ids.some(key=>choices.has(key))))}
      onClick={()=>{setShowResult(false);edit(old=>editSharing(old,initial,[id],!choices.has(id)))}}>
      {choices.has(id)?'Exclude':'Include'} {id==='followers'?'followers':'format medians'}
     </button>)}
    </div>
   </>}
   <div className="sharing-done"><button type="button" className="small-button primary" onClick={()=>open(undefined)}>Done</button></div>
  </InsightDialog>}
 </section>
}
