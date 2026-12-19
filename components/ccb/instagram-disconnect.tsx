'use client'
import {useId,useRef,useState} from 'react'
import {LoaderCircle} from 'lucide-react'

type Props={disabled:boolean;disconnect:()=>Promise<void>}

// Keep opening the dialog and painting progress independent of the analytics tree.
export function InstagramDisconnect({disabled,disconnect}:Props){
 const dialog=useRef<HTMLDialogElement>(null)
 const [working,setWorking]=useState(false)
 const id=useId()
 async function confirmDisconnect(){
  if(working||disabled)return
  setWorking(true)
  try{await disconnect()}
  finally{
   dialog.current?.close()
   setWorking(false)
  }
 }
 return <>
  <button type="button" className="small-button" data-tone="danger" disabled={disabled}
   aria-haspopup="dialog" onClick={()=>dialog.current?.showModal()}>Disconnect</button>
  <dialog ref={dialog} className="instagram-confirm" aria-labelledby={id} aria-describedby={id+'-description'}
   onCancel={event=>{if(working)event.preventDefault()}}>
   <h2 id={id} className="panel-title">Disconnect Instagram?</h2>
   <p id={id+'-description'} className="panel-description">Future updates will stop. Your imported insights will be kept.</p>
   <div className="campaign-card-actions">
    <button type="button" className="small-button" disabled={working} onClick={()=>dialog.current?.close()}>Cancel</button>
    <button type="button" className="small-button" data-tone="danger" disabled={disabled||working}
     aria-busy={working} aria-label={working?'Disconnecting…':'Disconnect Instagram'} onClick={confirmDisconnect}>
     {working&&<LoaderCircle size={16} aria-hidden="true"/>}
     {working?'Disconnecting…':'Disconnect Instagram'}
    </button>
   </div>
   <span className="sr-only" role="status">{working?'Disconnecting Instagram':''}</span>
  </dialog>
 </>
}
