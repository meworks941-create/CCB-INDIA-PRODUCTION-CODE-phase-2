'use client'
import {useCallback,useEffect,useState} from 'react'

// One authenticated invalidation stream per workspace in this document.
const streams=new Map<string,{stream:EventSource;refs:number;ready:boolean}>()
function subscribeChanges(workspace:string){
 const active=streams.get(workspace)
 if(active){active.refs++;return active}
 const entry={stream:new EventSource('/social/live?participant='+encodeURIComponent(workspace)),refs:1,ready:false}
 const invalidate=()=>window.dispatchEvent(new CustomEvent('ccb:permissions-changed',{detail:workspace}))
 entry.stream.addEventListener('invalidate',invalidate)
 entry.stream.addEventListener('denied',invalidate)
 entry.stream.addEventListener('ready',()=>{entry.ready=true})
 entry.stream.addEventListener('error',()=>{entry.ready=false})
 entry.stream.addEventListener('denied',()=>{entry.ready=false;entry.stream.close();streams.delete(workspace)})
 streams.set(workspace,entry)
 return entry
}
export function useSocialRefresh(workspace:string,pending?:{current:boolean},intervalMs=25_000){
 const [version,refresh]=useState(0)
 const [connected,setConnected]=useState(false)
 useEffect(()=>{
  let timer:ReturnType<typeof setTimeout>|undefined
  let online=false
  function update(){
   if(timer || document.visibilityState==='hidden')return
   timer=setTimeout(()=>{timer=undefined;refresh(value=>value+1)},180)
  }
  const entry=subscribeChanges(workspace),stream=entry.stream
  // Initial data is fetched on mount. Only reconnects may have missed changes.
  let interrupted=false
  const ready=()=>{online=true;setConnected(true);if(interrupted)update();interrupted=false}
  const offline=()=>{interrupted=true;online=false;setConnected(false)}
  const denied=()=>{offline();refresh(value=>value+1)}
  if(entry.ready)ready()
  stream.addEventListener('ready',ready)
  stream.addEventListener('invalidate',update)
  stream.addEventListener('denied',denied)
  stream.addEventListener('error',offline)
  // A periodic tick must not cancel and duplicate an already-running read.
  // Permission events, restoration and explicit refresh still take priority.
  const poll=setInterval(()=>{if(!online&&!pending?.current)update()},7000)
  // Keep the inbox badge poll out of phase with the directory and settings
  // transactions. Events and foreground checks still invalidate immediately.
  const reauthorize=setInterval(()=>{if(online&&!pending?.current)update()},intervalMs)
  document.addEventListener('visibilitychange',update)
  window.addEventListener('online',update)
  return ()=>{
   stream.removeEventListener('ready',ready)
   stream.removeEventListener('invalidate',update)
   stream.removeEventListener('denied',denied)
   stream.removeEventListener('error',offline)
   if(--entry.refs===0)queueMicrotask(()=>{if(!entry.refs){stream.close();if(streams.get(workspace)===entry)streams.delete(workspace)}})
   clearInterval(poll);clearInterval(reauthorize);clearTimeout(timer)
   document.removeEventListener('visibilitychange',update)
   window.removeEventListener('online',update)
  }
 },[workspace,pending,intervalMs])
 const request=useCallback(()=>refresh(value=>value+1),[])
 return {version,connected,refresh:request}
}
