'use client'
import {useEffect,useMemo,useRef,useState} from 'react'
import {Bell} from 'lucide-react'
import type {Actor} from '@/lib/connections/participants'
import {categories,optionalCategories,policies,type Category,type Destination} from '@/lib/notifications/policy'
import type {Notification} from '@/lib/notifications/contracts'
import {eventOperations,localEnabled,notifications,subscribeNotifications} from '@/lib/notifications/local'
import styles from './notifications.module.css'

type Scope=Parameters<typeof notifications.sync>[0]
type View=Awaited<ReturnType<typeof notifications.sync>>
type Route=(page:Destination,resource:string)=>void
const labels:Record<Category,string>={network:'Professional network',campaign:'Campaign updates',intelligence:'Creator planning',
 contract:'Agreements and deliverables',billing:'Subscription billing',payments:'Campaign payments and refunds',security:'Account and safety'}
export function useNotifications(actor?:Actor,admin=false,applicant=false){
 const scope=useMemo<Scope|null>(()=>admin?{admin:true}:actor?{actor:{side:actor.side,participant:actor.participant,user:actor.user},applicant}:null,
  [admin,applicant,actor?.side,actor?.participant,actor?.user])
 const [state,setState]=useState<{scope:Scope;data:View|null}|null>(null)
 const [issue,setIssue]=useState('')
 const epoch=useRef(0)
 useEffect(()=>{
  if(!scope||!localEnabled())return
  const current=++epoch.current
  let pending:number|undefined,processing=false,dirty=false
  const update=()=>{
   if(processing){dirty=true;return}
   if(pending!==undefined)return
   pending=window.setTimeout(async()=>{
    pending=undefined;processing=true
    try{
     const data=await notifications.sync(scope)
     if(current===epoch.current){setIssue('');setState({scope,data})}
    }catch{if(current===epoch.current){setIssue('Notifications are temporarily unavailable.');setState({scope,data:null})}}
    finally{processing=false;if(dirty&&current===epoch.current){dirty=false;update()}}
   },80)
  }
  update()
  const stop=subscribeNotifications(update)
  return ()=>{++epoch.current;stop();if(pending!==undefined)window.clearTimeout(pending)}
 },[scope])
 async function change(task:(active:Scope)=>Promise<View>){
  if(!scope)return
  const guard=epoch.current
  try{const data=await task(scope);if(guard===epoch.current){setIssue('');setState({scope,data})}}
  catch{if(guard===epoch.current)setIssue('This notification action is unavailable for the current account.')}
 }
 async function open(id:string,navigate:Route){
  if(!scope)return
  const guard=epoch.current
  try{const next=await notifications.destination(scope,id);if(guard===epoch.current)navigate(next.page,next.resource)}
  catch{if(guard===epoch.current)setIssue('This destination is no longer available for the current account.')}
 }
 return {data:state?.scope===scope?state?.data:null,issue,change,open}
}
type Controller=ReturnType<typeof useNotifications>
function Rows({rows,controller,navigate,preview=false}:{rows:readonly Notification[];controller:Controller;navigate:Route;preview?:boolean}){
 if(!rows.length)return <p>No notifications in this view.</p>
 return <ul className={styles.rows}>{rows.map(row=>{
  const policy=policies[row.source.kind]
  return <li key={row.id} className={styles.row} data-unread={row.readAt===null}>
   <strong>{policy.title}{row.count>1&&' ('+row.count+')'}</strong>
   {!preview&&<p>{policy.body}</p>}
   <small>{labels[policy.category]} · {new Date(row.created).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})}</small>
   <div className={styles.actions}><button className="small-button" onClick={()=>void controller.open(row.id,navigate)}>Open</button>
    {!preview&&row.readAt===null&&<button className="small-button" onClick={()=>void controller.change(scope=>notifications.read(scope,row.id))}>Mark read</button>}
   </div>
  </li>
 })}</ul>
}
export function NotificationBell({controller,navigate,inbox}:{controller:Controller;navigate:Route;inbox:()=>void}){
 const count=controller.data?.count??0
 return <details className={styles.bell}><summary className="icon-button c16-notification-trigger" aria-label={'Open notifications, '+count+' unread'}>
  <Bell size={17}/>{count>0&&<span className="c16-nav-badge">{count>99?'99+':count}</span>}</summary>
  <div className={styles.preview}><h2>Recent notifications</h2>
   <Rows controller={controller} rows={controller.data?.rows('',false,0,4).rows??[]} navigate={navigate} preview/>
   {controller.issue&&<p role="status">{controller.issue}</p>}
   <button className="small-button" onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');inbox()}}>View all notifications</button>
  </div>
 </details>
}
export function NotificationInbox({controller,navigate}:{controller:Controller;navigate:Route}){
 const [category,setCategory]=useState<Category|''>(''),[unread,setUnread]=useState(false),[offset,setOffset]=useState(0)
 const data=controller.data,list=data?.rows(category,unread,offset,10)
 return <section className="panel panel-spaced" data-testid="e11-inbox" aria-label="Shared notifications">
  <h2>Notifications</h2><p role="status">{controller.issue||((data?.count??0)+' unread')}</p>
  <div className={styles.actions}>
   <button className="small-button" aria-pressed={!unread} onClick={()=>{setUnread(false);setOffset(0)}}>All notifications</button>
   <button className="small-button" aria-pressed={unread} onClick={()=>{setUnread(true);setOffset(0)}}>Unread only</button>
   <label>Category <select aria-label="Notification category" value={category} onChange={e=>{setCategory(e.target.value as Category|'');setOffset(0)}}>
    <option value="">All categories</option>{categories.map(item=><option key={item} value={item}>{labels[item]}</option>)}
   </select></label>
   <button className="small-button" disabled={!data?.count} onClick={()=>{setOffset(0);void controller.change(scope=>notifications.read(scope,null))}}>Mark all as read</button>
  </div>
  <Rows rows={list?.rows??[]} controller={controller} navigate={navigate}/>
  {(offset>0||(list?.total??0)>10)&&<div className={styles.actions}>
   <button className="small-button" disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-10))}>Previous notifications</button>
   <button className="small-button" disabled={offset+10>=(list?.total??0)} onClick={()=>setOffset(offset+10)}>Next notifications</button>
  </div>}
  <details><summary>Notification preferences</summary>
   {optionalCategories.map(item=><label className={styles.preference} key={item}><input type="checkbox" checked={data?.preferences[item]!==false}
    disabled={!data} onChange={e=>void controller.change(scope=>notifications.preference(scope,item,e.target.checked))}/>{labels[item]}</label>)}
   <p>Contractual, financial and account notices stay available in your workspace.</p>
  </details>
 </section>
}
export function AdminNotificationInbox({navigate}:{navigate:Route}){
 const controller=useNotifications(undefined,true)
 return <NotificationInbox controller={controller} navigate={navigate}/>
}
export function ApplicantNotificationInbox({actor,navigate}:{actor:Actor;navigate:Route}){
 const controller=useNotifications(actor,false,true)
 return <NotificationInbox controller={controller} navigate={navigate}/>
}
export function NotificationOperations({user}:{user:string}){
 const [data,setData]=useState<Awaited<ReturnType<typeof eventOperations>>|null>(null),[error,setError]=useState('')
 async function run(action:'inspect'|'simulate'|'replay',id?:string){
  try{setData(await eventOperations(user,action,id));setError('')}
  catch{setError('Event processing is unavailable for the current session.')}
 }
 useEffect(()=>{void run('inspect')},[user])
 return <section aria-label="Event processing" data-testid="e11-operations">
  <h2>Processing status</h2>
  <p>Pending {data?.pending??0} · Retry scheduled {data?.retries??0} · Failed {data?.terminal??0} · Recovered {data?.completed??0}</p>
  {error&&<p role="alert">{error}</p>}
  <div className={styles.actions}><button className="small-button" onClick={()=>void run('inspect')}>Refresh processing status</button>
   <button className="small-button" onClick={()=>void run('simulate')}>Simulate notification retry</button></div>
  {data?.failures.map(job=><article className={styles.row} key={job.reference}>
   <p>{job.type} · {job.failure} · {job.attempts} attempts</p>
   <p>{job.reference} · Last processed {new Date(job.updatedAt??job.due).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})}</p>
   {job.replayId&&['transient','rate-limited'].includes(job.failure??'')&&
    <button className="small-button" onClick={()=>void run('replay',job.replayId!)}>Replay notification job</button>}
  </article>)}
 </section>
}
