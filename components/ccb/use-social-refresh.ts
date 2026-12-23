'use client'
import {useCallback,useEffect,useState} from 'react'

// Leave room for the measured 5s renewal tail before the bell's 29s
// poll. This schedules a read only. The separate hard cutoff never moves.
export function directoryRenewalDelay(remaining:number,elapsed:number){
 const lead=Math.min(14000,Math.max(7000,elapsed+2000))
 // An expiring grant cannot be prolonged by polling every second.
 if(remaining+elapsed<=lead||remaining<=2000)return null
 return Math.max(1000,remaining-lead)
}

// One stream, lifecycle and wake-up timer per visible workspace. No user data
// is retained here. A zero interval means the reader owns its own deadline.
type Subscriber={
 interval:number
 pending?:{current:boolean}
 due:number
 last:number
 refresh:()=>void
 connected:(online:boolean)=>void
}
const streams=new Map<string,ReturnType<typeof coordinator>>()
function coordinator(workspace:string){
 const readers=new Set<Subscriber>()
 let source:EventSource|undefined
 let timer:ReturnType<typeof setTimeout>|undefined
 let ready=false,closed=false,failures=0
 let dirty=false
 function pause(){
  clearTimeout(timer)
  dirty=false
  const stream=source
  source=undefined
  stream?.close()
  ready=false
 }
 function schedule(){
  clearTimeout(timer)
  if(document.hidden||!readers.size||closed)return
  const next=Math.min(...Array.from(readers,r=>r.due))
  if(!Number.isFinite(next))return
  timer=setTimeout(()=>{
   if(document.hidden||closed)return
   const now=Date.now()
   if(!ready&&!dirty)failures=Math.min(4,failures+1)
   for(const r of readers){
    if(now<r.due)continue
    if(!r.pending?.current||dirty)r.refresh()
    r.last=now
    r.due=now+delay(r)
   }
   dirty=false
   schedule()
  },Math.max(0,next-Date.now()))
 }
 function delay(r:Subscriber){
  if(!r.interval)return Infinity
  return ready?r.interval:Math.min(r.interval,7000*2**Math.min(failures,4))
 }
 function wake(){
  if(document.hidden||closed)return
  for(const r of readers)r.due=Math.min(r.due,Date.now()+180)
  dirty=true
  schedule()
 }
 function open(){
  if(source||document.hidden||closed||!readers.size)return
  const stream=new EventSource('/social/live?participant='+encodeURIComponent(workspace))
  source=stream
  function state(online:boolean){
   if(source!==stream)return
   ready=online
   if(online)failures=0
   else failures=Math.min(4,failures+1)
   for(const r of readers){
    if(r.interval)r.connected(online)
    // Reconnects must not postpone an existing refresh or start a second
    // directory renewal. The stream carries invalidations, never analytics.
    if(!dirty&&r.interval)r.due=r.last+delay(r)
   }
   schedule()
  }
  stream.addEventListener('ready',()=>state(true))
  stream.addEventListener('error',()=>state(false))
  function invalidate(){
   if(source!==stream)return
   window.dispatchEvent(new CustomEvent('ccb:permissions-changed',{detail:workspace}))
   wake()
  }
  stream.addEventListener('invalidate',invalidate)
  stream.addEventListener('denied',()=>{
   if(source!==stream)return
   invalidate()
   pause()
   for(const r of readers){r.connected(false);r.refresh();r.last=Date.now();r.due=r.last+delay(r)}
   dirty=false
   schedule()
  })
 }
 function visibility(){
  if(document.hidden){pause();return}
  open();wake()
 }
 function restore(e:PageTransitionEvent){if(e.persisted)visibility()}
 document.addEventListener('visibilitychange',visibility)
 window.addEventListener('pagehide',pause)
 window.addEventListener('pageshow',restore)
 window.addEventListener('online',visibility)
 return {subscribe(r:Subscriber){
  readers.add(r)
  r.last=Date.now()
  r.due=r.last+delay(r)
  if(r.interval)r.connected(ready)
  open();schedule()
  return ()=>{
   readers.delete(r)
   schedule()
   if(!readers.size)queueMicrotask(()=>{
    if(readers.size)return
    closed=true;pause()
    document.removeEventListener('visibilitychange',visibility)
    window.removeEventListener('pagehide',pause)
    window.removeEventListener('pageshow',restore)
    window.removeEventListener('online',visibility)
    streams.delete(workspace)
   })
  }
 }}
}

export function useSocialRefresh(workspace:string,pending?:{current:boolean},intervalMs=25_000){
 const [version,refresh]=useState(0)
 const [connected,setConnected]=useState(false)
 const request=useCallback(()=>refresh(value=>value+1),[])
 useEffect(()=>{
  let entry=streams.get(workspace)
  if(!entry){entry=coordinator(workspace);streams.set(workspace,entry)}
  return entry.subscribe({interval:intervalMs,pending,due:0,last:0,refresh:request,connected:setConnected})
 },[workspace,pending,intervalMs,request])
 return {version,connected,refresh:request}
}
