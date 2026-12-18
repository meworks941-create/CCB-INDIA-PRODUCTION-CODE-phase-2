'use client'
import {useEffect,useRef} from 'react'

/** Give an authenticated dialog a reversible same-page history entry. */
export function useWorkspaceDialog(open:boolean,close:()=>void,busy:boolean,dirty?:{current:boolean}){
 const panel=useRef<HTMLElement>(null)
 const last=useRef({busy,close})
 useEffect(()=>{last.current={busy,close}},[busy,close])
 function dismiss(){
  if(last.current.busy||dirty?.current&&!confirm('Discard unsaved changes?'))return false
  last.current.close()
  return true
 }
 useEffect(()=>{
  if(!open||!panel.current)return
  const original=document.activeElement
  const root=panel.current
  const ticket=crypto.randomUUID()
  const url=location.href
  const push=()=>history.pushState({...history.state,ccbDialog:ticket},'',url)
  const interactive=()=>[...root.querySelectorAll<HTMLElement>('button:enabled,input:enabled,select:enabled,textarea:enabled,a[href],[tabindex="0"]')].filter(x=>x.getClientRects().length)
  const key=(event:KeyboardEvent)=>{
   if(event.key==='Escape'){event.preventDefault();event.stopPropagation();dismiss()}
   if(event.key!=='Tab')return
   const elements=interactive()
   const index=elements.indexOf(document.activeElement as HTMLElement)
   if(index===-1||index===(event.shiftKey?0:elements.length-1)){
    event.preventDefault()
    elements.at(event.shiftKey?-1:0)?.focus()
   }
  }
  const back=()=>{if(location.href===url&&!dismiss())push()}
  const leaving=(e:BeforeUnloadEvent)=>{if(dirty?.current){e.preventDefault();e.returnValue=true}}
  const frame=requestAnimationFrame(()=>{
   push()
   ;(root.querySelector<HTMLElement>('input:enabled,textarea:enabled')??interactive()[0])?.focus()
  })
  document.addEventListener('keydown',key,true)
  window.addEventListener('popstate',back)
  window.addEventListener('beforeunload',leaving)
  return ()=>{
   cancelAnimationFrame(frame)
   document.removeEventListener('keydown',key,true)
   window.removeEventListener('popstate',back)
   window.removeEventListener('beforeunload',leaving)
   // History restoration can clear focus after the closing render.
   const restore=()=>requestAnimationFrame(()=>{
    if(location.href===url&&original instanceof HTMLElement&&original.isConnected&&
       (document.activeElement===document.body||document.activeElement===original))original.focus({preventScroll:true})
   })
   if(history.state?.ccbDialog===ticket&&location.href===url){
    window.addEventListener('popstate',restore,{once:true})
    history.back()
   }
   restore()
  }
 },[open,dirty])
 return {panel,dismiss}
}
