'use client'
import {displayDate} from '@/lib/foundation/display-date'
import {useEffect,useRef,useState} from 'react'
import Link from 'next/link'
import {Bell} from 'lucide-react'
import {categories,optionalCategories,policies,type Category} from '@/lib/notifications/policy'
import type {Inbox,Instruction,Notice} from '@/lib/notifications/canonical'
import {changeNotice} from '@/app/notifications/actions'
import {useSocialRefresh} from './use-social-refresh'
import styles from './notifications.module.css'

const labels:Record<Category,string>={network:'Professional network',campaign:'Campaign updates',intelligence:'Creator planning',
 contract:'Agreements and deliverables',billing:'Subscription billing',payments:'Campaign payments and refunds',security:'Account and safety'}

export function useInbox(workspace:string,page:string,navigate:(page:string)=>void,binding:string,reviewAccess=false){
 const [access,restrict]=useState<'changed'|'expired'|'denied'|null>(null)
 const pending=useRef(false)
 const preview=page!=='Notifications'
 const {version,connected,refresh}=useSocialRefresh(workspace,pending,access?0:preview?29000:25000)
 const [category,setCategory]=useState<Category|''>(''),[unread,setUnread]=useState(false),[offset,setOffset]=useState(0)
 const [response,set]=useState<{key:string;data:Inbox}|null>(null),[issue,notify]=useState(''),[busy,lock]=useState(false)
 const key=JSON.stringify([workspace,binding,preview,category,unread,offset])
 const current=useRef(workspace)
 const data=response?.key===key?response.data:null
 useEffect(()=>{
  current.current=workspace
  return ()=>{current.current=''}
 },[workspace])
 useEffect(()=>{
  if(busy||document.hidden||access)return
  const controller=new AbortController()
  let timeout:ReturnType<typeof setTimeout>
  const cancel=()=>{clearTimeout(timeout);pending.current=false;controller.abort()}
  const hide=()=>{if(document.hidden)cancel()}
  const load=async()=>{
   if(controller.signal.aborted||document.hidden)return
   pending.current=true
   timeout=setTimeout(()=>{cancel();set(null);notify('Notifications timed out. Select Refresh to try again.')},30000)
   try{
    const response=await fetch('/social/inbox',{method:'POST',cache:'no-store',signal:controller.signal,
      headers:{'content-type':'application/json'},body:JSON.stringify({workspace,binding,category,unread,offset,preview})})
    const result=await response.json()
    if(controller.signal.aborted||document.hidden)return
    if(response.status===409&&result?.state==='changed'){
     // Discard the previous account's deep link before a browser reload.
     // Do not navigate or substitute a different membership on an actual denial.
     history.replaceState(null,'','/')
     restrict('changed')
     return
    }
    if(response.status===401&&result?.state==='expired'){restrict('expired');return}
    if(response.status===403&&result?.state==='denied'){restrict('denied');return}
    if(!response.ok||!result?.inbox)throw Error()
    const next:Inbox=result.inbox
    set(old=>old?.key===key&&JSON.stringify(old.data)===JSON.stringify(next)?old:{key,data:next})
    notify('')
    if(offset>0&&offset>=next.total)setOffset(0)
   }catch{
    if(controller.signal.aborted)return
    set(null)
    notify('Notifications temporarily unavailable.')
   }finally{
    clearTimeout(timeout)
    if(!controller.signal.aborted)pending.current=false
   }
  }
  const start=setTimeout(load,0)
  document.addEventListener('visibilitychange',hide)
  window.addEventListener('pagehide',cancel)
  return ()=>{cancel();clearTimeout(start);document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',cancel)}
 },[key,workspace,category,unread,offset,version,busy,binding,access,preview])
 useEffect(()=>{
  const clear=()=>{set(null)}
  window.addEventListener('pagehide',clear)
  return ()=>window.removeEventListener('pagehide',clear)
 },[])
 async function change(input:Instruction){
  if(busy)return
  lock(true)
  const result=await changeNotice(workspace,input).catch(()=>null)
  if(current.current!==workspace)return
  if(!result){set(null);notify('This notice changed. Refresh and try again.')}
  if(result?.page){
   if(result.page==='Brand access')window.location.assign('/brand-verification?organization='+encodeURIComponent(workspace))
   else if(result.page==='Messages'&&result.relationship)window.location.assign('/?'+new URLSearchParams({participant:workspace,page:'Messages',relationship:result.relationship}))
   else navigate(result.page)
  }
  lock(false);refresh()
 }
 function rows(items:Notice[],preview=false){
  if(!data)return <p role="status">{issue||'Loading notifications…'} {issue&&<button className="text-action" onClick={refresh}>Retry</button>}</p>
  if(!items.length)return <p>No notifications in this view.</p>
  return <ul className={styles.rows}>{items.map(row=>{
   const policy=policies[row.kind]
   return <li key={row.id} className={styles.row} data-unread={!row.read}>
    <strong>{policy.title}{row.count>1&&' ('+row.count+')'}</strong>
    {!preview&&<p>{policy.body}</p>}
    <small>{labels[policy.category]} · {displayDate(row.created,undefined,true)}</small>
    <div className={styles.actions}><button disabled={busy} className="small-button" onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');void change({cmd:'open',id:row.id,seq:row.seq})}}>Open</button>
     {reviewAccess&&row.kind==='collaboration-completed'&&<Link className="small-button" prefetch={false}
      onClick={e=>e.currentTarget.closest('details')?.removeAttribute('open')}
      href={'/?'+new URLSearchParams({participant:workspace,page:'Reviews',reviews:'pending'})}>Review opportunities</Link>}
     {!preview&&<button disabled={busy} className="small-button" onClick={()=>void change({cmd:row.read?'unread':'read',id:row.id,seq:row.seq})}>{row.read?'Mark unread':'Mark read'}</button>}
    </div>
   </li>
  })}</ul>
 }
 const count=data?.count??0
 const bell=<details className={styles.bell}><summary className="icon-button c16-notification-trigger" aria-label={'Open notifications, '+count+' unread'}>
  <Bell size={17}/>{count>0&&<span className="c16-nav-badge">{count>99?'99+':count}</span>}</summary>
  <div className={styles.preview}><h2>Recent notifications</h2>
   {rows(data?.rows.slice(0,4)??[],true)}
   <button className="small-button" onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');navigate('Notifications')}}>View all notifications</button>
  </div></details>
 const panel=preview?null:<section className="panel panel-spaced" data-testid="e11-inbox" data-live={connected} data-loaded={!!data} aria-label="Shared notifications">
  <h2 className="panel-title">Notifications</h2><p role="status">{issue||(data?count+' unread':'Checking access…')}</p>
  <div className={styles.actions}>
   <button className="small-button" aria-pressed={!unread} onClick={()=>{setUnread(false);setOffset(0)}}>All notifications</button>
   <button className="small-button" aria-pressed={unread} onClick={()=>{setUnread(true);setOffset(0)}}>Unread only</button>
   <label>Category <select aria-label="Notification category" value={category} onChange={e=>{setCategory(e.target.value as Category|'');setOffset(0)}}>
    <option value="">All categories</option>{categories.map(item=><option key={item} value={item}>{labels[item]}</option>)}
   </select></label>
   <button className="small-button" disabled={!data?.count||busy} onClick={()=>{if(data){setOffset(0);void change({cmd:'all',seq:data.watermark})}}}>Mark all as read</button>{(category||unread)&&<small>Applies to all categories.</small>}
   {(category||unread||offset>0)&&<button className="small-button" onClick={()=>{setCategory('');setUnread(false);setOffset(0)}}>Reset filters</button>}
   <button className="small-button" disabled={busy} onClick={refresh}>Refresh</button>
  </div>
  {rows(data?.rows??[])}
  {(offset>0||(data?.total??0)>10)&&<div className={styles.actions}>
   <button className="small-button" disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-10))}>Previous notifications</button>
   <button className="small-button" disabled={offset+10>=(data?.total??0)} onClick={()=>setOffset(offset+10)}>Next notifications</button>
  </div>}
  <details><summary>Notification preferences</summary>
   {optionalCategories.map(item=><label className={styles.preference} key={item}><input type="checkbox" checked={data?.preferences[item]?.value!==false}
    disabled={!data||busy} onChange={e=>void change({cmd:'preference',category:item,enabled:e.target.checked,seq:data?.preferences[item]?.rev??'0'})}/>{labels[item]}</label>)}
   <p>Contractual, financial and account notices stay available in your workspace.</p>
  </details>
 </section>
 return {bell,panel,access}
}
