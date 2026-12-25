'use client'
import {useEffect,useRef,useState} from 'react'
import {ArrowLeft,MapPin,MessageCircle} from 'lucide-react'
import {changeRelationship,messageProfile} from '@/app/social/actions'
import {relationshipActions,type NetworkPerson} from '@/lib/foundation/social-model'
import {relationshipLabels} from '@/lib/foundation/social-input'
import type {Action,Side} from '@/lib/connections/model'
import {useDirectory,type Results} from './creator-discovery'
import {DirectoryAnalytics} from './consent-preview'
import {SafetyReportButton} from './authenticated-safety'
import {Avatar,Cover} from './profile-media'
import './connections.css'

export function MessagingProfile({workspace,binding,side,id,pair,close,changed,version,manage}:{
 workspace:string;binding:string;side:Side;id:string;pair:string|null;close:()=>void;changed:()=>void;version:number;manage:boolean
}){
 const [person,set]=useState<NetworkPerson|null>()
 const [error,fail]=useState(''),[busy,lock]=useState(false),[attempt,recheck]=useState(0)
 const op=useRef<{key:string;id:string}|null>(null)
 const panel=useRef<HTMLDialogElement>(null)
 useEffect(()=>{
  const el=panel.current!
  el.showModal()
  return ()=>el.close()
 },[])
 useEffect(()=>{
  let current=true
  void messageProfile(workspace,id,pair).then(result=>{
   if(!current)return
   if(result.ok){set(result.value);fail('')}
   else{set(undefined);fail(result.message)}
  }).catch(()=>{if(current)fail('Unable to refresh this profile.')})
  return ()=>{current=false}
 },[workspace,id,pair,version,attempt])
 const detailed=side!=='creator'&&person?.kind==='creator'&&!manage
 const {data,failed,retry}=useDirectory<Results>(workspace,detailed?JSON.stringify({workspace,binding,target:id}):'')
 const full=data?.state==='profile'&&data.row?.participant_id===id?data:null
 async function act(action:Action){
  if(!person||busy)return
  if(!['accept','request'].includes(action)&&!confirm(relationshipLabels[action]+'?'))return
  const key=action+person.revision
  if(op.current?.key!==key)op.current={key,id:crypto.randomUUID()}
  lock(true)
  const result=await changeRelationship(workspace,id,action,person.revision,op.current.id).catch(()=>null)
  lock(false)
  if(result?.ok){changed();close()}
  else fail(result?.message??'Could not confirm the change. Please retry.')
 }
 const controls=pair&&person&&<div className="cn-actions">
  {!manage&&person.can_message&&<button className="primary" onClick={close}><MessageCircle size={17}/>Message</button>}
  {relationshipActions(person,workspace).filter(a=>manage||!['remove','block'].includes(a)).map(action=>
   <button key={action} disabled={busy} onClick={()=>void act(action)}>{relationshipLabels[action]}</button>)}
  {manage&&<SafetyReportButton workspace={workspace} title="account" target={{kind:'profile',party:{id,side:person.kind}}}/>}
 </div>
 const profile=full?.row&&{row:full.row,publication:full.publication,actions:controls,omitEmptyAnalytics:true}
 return <dialog ref={panel} aria-label={manage?'Manage connection':'Professional profile'} className={detailed?'msg-profile cp-message':'msg-profile'} onCancel={close}>
  <div className="cn-page"><button className="cn-back" onClick={close}><ArrowLeft size={17}/>Back to {pair?'messages':'reviews'}</button>
  {(error||failed)&&<p role="alert">{error||'Unable to refresh profile.'} <button onClick={()=>{if(failed)retry();recheck(n=>n+1)}}>Retry</button></p>}
  {person?<article className="cn-profile creator-directory">
   {profile?<DirectoryAnalytics profile={profile}/>:<>
    <Cover id={id}/>
    <div className="cn-bio"><Avatar id={id} name={person.name} brand={person.kind==='brand'}/>
     <div className="cn-identity"><div><h2>{person.name}</h2><span className="cn-role">{person.kind==='brand'?'Brand':person.kind==='creator'?'Creator':'Agency'}</span></div>
     {(person.location||person.category)&&<p>{person.location&&<MapPin size={16}/>}{[person.location,person.category].filter(Boolean).join(' · ')}</p>}</div>
     {controls}</div>
    {person.description&&!manage&&<section><h3>About</h3><p>{person.description}</p></section>}
   </>}
  </article>:!error&&<p role="status">{person===null?'This profile is unavailable.':'Loading profile…'}</p>}</div>
 </dialog>
}
