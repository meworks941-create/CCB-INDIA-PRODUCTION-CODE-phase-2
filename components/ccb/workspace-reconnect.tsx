'use client'

import {useEffect,useRef,useTransition} from 'react'
import {useRouter} from 'next/navigation'

// Only mounted after a transient read failure. Retry the server component
// once without replaying a POST, retaining account data or changing the URL.
export function WorkspaceReconnect(){
 const router=useRouter()
 const attempted=useRef(false)
 const [retrying,start]=useTransition()
 useEffect(()=>{
  const retry=()=>{
   if(attempted.current||document.hidden||!navigator.onLine)return
   attempted.current=true
   start(()=>router.refresh())
  }
  // Give a transient outage a moment to recover before the single recheck.
  const timer=setTimeout(retry,1200)
  window.addEventListener('online',retry)
  document.addEventListener('visibilitychange',retry)
  return ()=>{
   clearTimeout(timer)
   window.removeEventListener('online',retry)
   document.removeEventListener('visibilitychange',retry)
  }
 },[router])
 return retrying?<span role="status">Rechecking workspace access…</span>:<a href="">Try again</a>
}
