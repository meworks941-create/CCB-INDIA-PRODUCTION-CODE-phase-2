'use client'
import {useEffect,useId,useRef,type ReactNode} from 'react'
import {FilePenLine, X} from 'lucide-react'

export function WorkspaceEditor({title,children,busy,cancel,message}:{title:string;children:ReactNode;busy:boolean;cancel:()=>void;message?:string}){
 const ref=useRef<HTMLDialogElement>(null)
 const heading=useId()
 useEffect(()=>{
  const dialog=ref.current!
  const opener=document.activeElement
  dialog.showModal()
  dialog.querySelector<HTMLInputElement>('input:not([type=hidden])')?.focus()
  return ()=>{
   dialog.close()
   if(opener instanceof HTMLElement&&opener.isConnected)opener.focus()
  }
 },[])
 return <dialog ref={ref} className="workspace-editor" aria-labelledby={heading} onCancel={event=>{event.preventDefault();if(!busy)cancel()}}>
  <header><h2 id={heading}>{title}</h2>
   <button type="button" className="icon-button" aria-label="Close editor" disabled={busy} onClick={cancel}><X size={18}/></button>
  </header>
  <fieldset disabled={busy}>{children}</fieldset>
  <p role="status">{busy?'Saving…':message}</p>
 </dialog>
}

export function LibraryEmpty({title,detail}:{title:string;detail:string}){
 return <div className="library-empty"><FilePenLine aria-hidden="true" size={25}/><strong>{title}</strong><p>{detail}</p></div>
}