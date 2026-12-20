'use client'
import {useSocialRefresh} from './use-social-refresh'
import {useEffect,useRef,useState} from 'react'
import {refreshQueue} from '@/lib/foundation/refresh-queue'
import {decideFollowerRequest} from '@/app/social/actions'
import {allowedDecisions,committedDecision,type FollowerRequest,type DecisionAction} from '@/lib/foundation/social-model'

const labels:Record<DecisionAction,string>={
 requested:'Request permission',withdrawn:'Withdraw request',approved:'Approve',rejected:'Reject',revoked:'Revoke approval'
}
const states:Record<FollowerRequest['decision'],string>={
 none:'No request',requested:'Pending',approved:'Approved',withdrawn:'Withdrawn',rejected:'Rejected',revoked:'Revoked'
}
type Entry=FollowerRequest&{name:string}
export function BrandPermissions({workspace,side,enabled=false}:{workspace:string;side:'brand'|'creator';enabled?:boolean}){
 const {version:networkVersion}=useSocialRefresh(workspace)
 const [records,set]=useState<{rows:Entry[];next:string|null}|null>()
 const [stack,move]=useState<(string|null)[]>([null])
 const [notice,tell]=useState(''),[busy,lock]=useState(false),[version,refresh]=useState(0)
 const cursor=stack.at(-1)??null
 const request=useRef<(()=>Promise<void>)|null>(null)
 useEffect(()=>{
  if(busy)return
  const controller=new AbortController()
  const params=new URLSearchParams({workspace,...(cursor?{after:cursor}:{})})
  const queue=refreshQueue(async()=>{
   const result=await fetch('/social/permissions?'+params,{cache:'no-store',signal:controller.signal})
   if(!result.ok)return null
   const page=await result.json() as {rows:Entry[];next:string|null}
   return Array.isArray(page?.rows)?page:null
  },page=>set(page))
  request.current=queue.refresh
  window.addEventListener('focus',queue.refresh)
  return ()=>{queue.dispose();controller.abort();request.current=null;window.removeEventListener('focus',queue.refresh)}
 },[workspace,cursor,busy])
 useEffect(()=>{void request.current?.()},[workspace,cursor,version,enabled,networkVersion,busy])
 async function act(row:Entry,action:DecisionAction){
  if(busy)return
  lock(true)
  try{
   const r=await decideFollowerRequest(workspace,row.target,row.pair_version,row.version,action)
   if(r.ok)set(current=>current?{...current,rows:current.rows.map(item=>committedDecision(item,row,action))}:current)
   tell(r.ok?'Decision saved. Instagram data remains private.':r.message)
  }catch{tell('Connection interrupted. Check the latest decision before retrying.')}
  finally{lock(false);refresh(v=>v+1)}
 }
 return <section className="panel panel-spaced" data-consent={side}>
  <div className="panel-head"><h2 className="panel-title">{side==='brand'?'Creator permissions':'Brand requests'}</h2>
   <button className="small-button" disabled={busy} onClick={()=>refresh(v=>v+1)}>Refresh requests</button></div>
  {side==='brand'&&<p className="panel-description">Only connected Brands can request a follower count. Directory sharing requires separate creator approval.</p>}
  {side==='creator'&&<p>Only connected Brand owners can request your follower count. Turning off Followers or disconnecting cancels approval.</p>}
  {records===undefined?<p role="status">Loading requests…</p>:records===null?<p role="status">Requests unavailable. Only the workspace owner can manage these permissions.</p>:<>
   {!records.rows.length&&<p>No eligible connections on this page.</p>}
   {records.rows.map(row=><article className="e02-row" key={row.target}>
    <div className="request-heading"><h3>{row.name}</h3><span className="request-state" data-state={row.decision}>{states[row.decision]}</span></div>
    {side==='creator'&&row.decision==='requested'&&!enabled&&<p>To approve, select Followers and save your preferences above.</p>}
    <div className="campaign-card-actions">{allowedDecisions(side,row.decision).map(action=>
     <button key={action} type="button" data-tone={action==='revoked'||action==='rejected'?'danger':undefined} className={action==='approved'?'small-button primary':'small-button'} disabled={busy||action==='approved'&&!enabled} onClick={()=>void act(row,action)}>{labels[action]}</button>)}</div>
   </article>)}
   {stack.length>1&&<button className="small-button" disabled={busy} onClick={()=>{set(undefined);move(s=>s.slice(0,-1))}}>Previous connections</button>}
   {records.next&&<button className="small-button" disabled={busy} onClick={()=>{set(undefined);move(s=>[...s,records.next])}}>More connections</button>}
  </>}
  {busy&&<p role="status">Saving decision...</p>}
  {!busy&&notice&&<p role="status">{notice}</p>}
 </section>
}
