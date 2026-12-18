'use client'
import {commercialInstagramDisclosure} from '@/lib/release-scope'
import {useEffect,useState} from 'react'
import {agreementPage,negotiate,changeInvitation} from '@/app/commercial/actions'
import type {NegotiationRow} from '@/lib/collaborations/negotiation-view'
import {NegotiationWorkspace} from './negotiation-workspace'
export function AuthenticatedNegotiations({workspace,creator,name}:{workspace:string;creator:boolean;name:string}){
 const [page,setPage]=useState<{rows:(NegotiationRow&{sharedFollowers:number|null})[];more:boolean}|null>(null),[after,setAfter]=useState<string|null>(null)
 const [error,setError]=useState(''),[version,setVersion]=useState(0),[pending,setPending]=useState(false)
 useEffect(()=>{
  let live=true
  const recheck=()=>{
   if(creator||!commercialInstagramDisclosure)return
   setPage(previous=>previous&&({...previous,rows:previous.rows.map(r=>({...r,sharedFollowers:null}))}))
   setVersion(v=>v+1)
  }
  window.addEventListener('focus',recheck)
  agreementPage(workspace,after).then(result=>{
   if(!live)return
   if(result.ok)setPage(result.value);else {setPage(null);setError(result.message)}
  }).catch(()=>{if(live){setPage(null);setError('Unable to load agreement details.')}})
  return ()=>{live=false;window.removeEventListener('focus',recheck)}
 },[after,workspace,version,creator])
 const act=async(id:string,action:'propose'|'accept'|'decline'|'withdraw',rev:number,terms:unknown=null,available=false,confirmed=false)=>{
  const row=page?.rows.find(x=>x.application.id===id)
  if(!row||pending)return false
  setPending(true)
  try{
   const reply=await negotiate(workspace,id,action,rev,row.negotiation.offers.at(-1)?.id??null,crypto.randomUUID(),terms,available,confirmed)
   setError(reply.ok?'Negotiation updated.':reply.message);setVersion(v=>v+1)
   return reply.ok
  }catch{setError('Unable to update the negotiation.');return false}finally{setPending(false)}
 }
 const respond=async(id:string,action:'accept'|'decline'|'withdraw')=>{
  const row=page?.rows.find(item=>item.application.id===id)
  if(!row?.campaign.revision||pending)return
  setPending(true)
  try{
   const reply=await changeInvitation(workspace,row.campaign.id,id,row.campaign.revision,row.application.revision,action,crypto.randomUUID())
   setError(reply.ok?'Invitation updated.':reply.message);setVersion(v=>v+1)
  }catch{setError('Unable to change the invitation.')}finally{setPending(false)}
 }
 if(!page)return <p role="status">{error||'Loading collaboration terms…'}</p>
 return <>{error&&<p role="status">{error}</p>}
 {!creator&&page.rows.some(r=>r.sharedFollowers!=null)&&<details className="panel panel-spaced">
  <summary>Prepare for negotiation</summary>
  {page.rows.filter(r=>r.sharedFollowers!=null).map(r=><p key={r.application.id}>{r.application.creator} · {r.application.campaign} · {r.sharedFollowers!.toLocaleString('en-IN')} shared followers</p>)}
  <p>Confirm deliverables, timing and measurement windows with the Creator. Follower counts do not establish expected reach, price or revenue.</p>
 </details>}
 <NegotiationWorkspace role={creator?'creator':'brand'} brandId={name} creatorId={workspace}
  canonicalRows={page.rows} campaigns={page.rows.map(r=>r.campaign)} applications={page.rows.map(r=>r.application)}
  records={page.rows.map(r=>({applicationId:r.application.id,workflow:{negotiation:r.negotiation}}))}
  onSubmitOffer={(id,terms,revision)=>act(id,'propose',revision,terms)}
  onAcceptOffer={(id,revision,available,confirmed)=>act(id,'accept',revision,null,available,confirmed)}
  onWithdrawOffer={(id,revision)=>act(id,'withdraw',revision)} onDeclineNegotiation={(id,revision)=>act(id,'decline',revision)} onToast={setError}
  onInvitationResponse={respond} onInvitationWithdraw={id=>respond(id,'withdraw')}/>
 {after&&<button className="small-button" onClick={()=>{setPage(null);setAfter(null)}}>First page</button>}
 {page.more&&<button className="small-button" onClick={()=>{setPage(null);setAfter(page.rows.at(-1)!.application.id)}}>Next page</button>}
 </>
}

