'use client'
import {useEffect,useId,useRef,type ReactNode} from 'react'
import {X} from 'lucide-react'
import './visual-insights.css'

export function InsightDialog({title,children,close}:{title:string;children:ReactNode;close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null),id=useId()
 useEffect(()=>{
  const dialog=ref.current!
  dialog.showModal()
  return ()=>dialog.close()
 },[])
 return <dialog ref={ref} aria-labelledby={id} className="vi-dialog" onCancel={e=>{e.preventDefault();close()}}
  onClick={e=>{if(e.target===e.currentTarget)close()}}>
  <div><header><h2 id={id}>{title}</h2><button type="button" className="vi-control" aria-label="Close" onClick={close}><X size={19}/></button></header>{children}</div>
 </dialog>
}
