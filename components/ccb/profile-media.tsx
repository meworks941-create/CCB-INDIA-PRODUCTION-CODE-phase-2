'use client'
import {createContext,useContext,useEffect,useRef,useState,type CSSProperties,type ReactNode} from 'react'
import {Camera,ImagePlus,Upload,Trash2,X} from 'lucide-react'
import {cropBox,inspectImage,maxBytes,validateDimensions,type MediaSlot,type Position} from '@/lib/profile-image'

type Media=Partial<Record<MediaSlot,string>>
type Preview={workspace:string;media:Media;apply:(slot:MediaSlot,asset:Blob|null)=>void}
const Context=createContext<Preview|null>(null)

// One mounted authenticated workspace owns these URLs. A future R2 mutation
// can take the cropped Blob here and return the authorized versioned asset.
export function ProfileMediaProvider({workspace,editable,children}:{workspace:string;editable:boolean;children:ReactNode}){
 const [media,set]=useState<Media>({})
 const urls=useRef<Media>({})
 useEffect(()=>{
  function clear(){
   Object.values(urls.current).forEach(url=>URL.revokeObjectURL(url))
   urls.current={}
   set({})
  }
  window.addEventListener('ccb:directory-logout',clear)
  window.addEventListener('pagehide',clear)
  return ()=>{clear();window.removeEventListener('ccb:directory-logout',clear);window.removeEventListener('pagehide',clear)}
 },[])
 function apply(slot:MediaSlot,asset:Blob|null){
  if(!editable)return
  const previous=urls.current[slot]
  const url=asset?URL.createObjectURL(asset):undefined
  urls.current={...urls.current,[slot]:url}
  set(urls.current)
  if(previous)URL.revokeObjectURL(previous)
 }
 const style={'--preview-photo':media.avatar?'url("'+media.avatar+'")':undefined,'--preview-cover':media.cover?'url("'+media.cover+'")':undefined} as CSSProperties
 return <Context.Provider value={{workspace,media,apply}}>
  <div className="professional-workspace" data-preview-photo={media.avatar?'':undefined} data-preview-cover={media.cover?'':undefined} style={style}>{children}</div>
 </Context.Provider>
}

export function useProfileMedia(id?:string){
 const preview=useContext(Context)
 return preview&&id===preview.workspace?preview.media:{}
}
function tone(id:string){
 return Array.from(id).reduce((v,c)=>(Math.imul(v,31)+c.charCodeAt(0))>>>0,7)%6
}
export function Avatar({id,name,src,brand=false}:{id:string;name:string;src?:string|null;brand?:boolean}){
 const [failed,fail]=useState('')
 const url=useProfileMedia(id).avatar||src
 const words=name.trim().split(/\s+/)
 const suffix=words.at(-1)??''
 const initials=/^\d{1,2}$/.test(suffix)?suffix:words.slice(0,2).map(w=>Array.from(w)[0]).join('').toUpperCase()
 return <span className="pro-avatar" data-tone={tone(id)} data-brand={brand||undefined} aria-hidden>
  {url&&failed!==url?<img alt="" src={url} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={()=>fail(url)}/>:initials}
 </span>
}
export function Cover({id,src}:{id:string;src?:string|null}){
 const url=useProfileMedia(id).cover||src
 const [failed,fail]=useState('')
 return <span className="pro-cover" data-tone={tone(id)} aria-hidden>
  {url&&url!==failed?<img alt="" src={url} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={()=>fail(url)}/>:<i/>}
 </span>
}

export function ProfileMediaEditor({name,brand,owner}:{name:string;brand:boolean;owner:boolean}){
 const preview=useContext(Context)
 const [slot,edit]=useState<MediaSlot|null>(null)
 const [notice,announce]=useState('')
 if(!preview)return null
 const {workspace,media,apply}=preview
 const photo=brand?'Brand logo':'profile photo'
 function finish(asset:Blob|null){
  if(!slot||!owner)return
  apply(slot,asset)
  announce((slot==='cover'?'Cover':brand?'Logo':'Photo')+(asset?' preview updated.':' preview removed.'))
  edit(null)
 }
 return <section className="pro-editor" aria-label="Profile images">
  <Cover id={workspace}/>
  <div className="pro-edit-avatar"><Avatar id={workspace} name={name} brand={brand}/>
   {owner&&<button type="button" aria-label={'Change '+photo} onClick={()=>edit('avatar')}><Camera size={18}/></button>}
  </div>
  {owner&&<>
   <button type="button" className="pro-change" onClick={()=>edit('cover')}><ImagePlus size={16}/>Change cover</button>
   <div className="pro-options"><button type="button" onClick={()=>edit('avatar')}>{media.avatar?'Change ':'Add '}{photo}</button>
   {media.avatar&&<button type="button" onClick={()=>{apply('avatar',null);announce('Image preview removed.')}}>Remove {photo}</button>}
   {media.cover&&<button type="button" onClick={()=>{apply('cover',null);announce('Cover preview removed.')}}>Remove cover</button>}</div>
   <p>Private preview only. Images reset on reload or sign-out. Saving profile details does not publish images.</p>
   <small role="status">{notice}</small>
   {slot&&<CropDialog slot={slot} label={slot==='cover'?'cover banner':photo} logo={brand&&slot==='avatar'} current={media[slot]} close={()=>edit(null)} finish={finish}/>}
  </>}
 </section>
}

const initial={zoom:1,x:0,y:0}
const clamp=(v:number)=>Math.max(-1,Math.min(1,v))
function CropDialog({slot,label,logo,current,close,finish}:{slot:MediaSlot;label:string;logo:boolean;current?:string;close:()=>void;finish:(blob:Blob|null)=>void}){
 const dialog=useRef<HTMLDialogElement>(null),canvas=useRef<HTMLCanvasElement>(null)
 const [bitmap,show]=useState<ImageBitmap>()
 const [pos,move]=useState<Position>(initial)
 const [error,fail]=useState(''),[progress,report]=useState<number|null>(null)
 const generation=useRef(0),reader=useRef<FileReader|null>(null)
 const drag=useRef<{x:number;y:number;from:Position}|null>(null)
 const cover=slot==='cover'
 const box=bitmap?cropBox(bitmap.width,bitmap.height,cover,logo,pos):null
 useEffect(()=>{
  const el=dialog.current!
  el.showModal()
  return ()=>{generation.current++;reader.current?.abort();el.close()}
 },[])
 useEffect(()=>()=>bitmap?.close(),[bitmap])
 useEffect(()=>{
  if(!bitmap||!box)return
  const ctx=canvas.current?.getContext('2d')
  if(!ctx)return
  ctx.clearRect(0,0,box.outW,box.outH)
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(bitmap,box.left,box.top,box.w,box.h)
 },[box,bitmap])
 function select(file?:File){
  if(!file)return
  const key=++generation.current
  reader.current?.abort()
  show(undefined);fail('');move(initial);report(null)
  if(!file.size||file.size>maxBytes){fail('Choose an image up to 10 MB.');return}
  const input=new FileReader()
  reader.current=input
  report(0)
  input.onprogress=e=>{if(key===generation.current)report(Math.round(e.loaded/file.size*90))}
  input.onerror=()=>{report(null);fail('Could not read this image. Try another file.')}
  input.onload=async()=>{
   if(key!==generation.current)return
   report(95)
   let image:ImageBitmap|undefined
   try{
    inspectImage(input.result as ArrayBuffer,file.type,slot)
    image=await createImageBitmap(file,{imageOrientation:'from-image'})
    if(key!==generation.current){image.close();return}
    validateDimensions(image.width,image.height,slot)
    show(image)
   }catch(e){
    image?.close()
    if(key===generation.current)fail(e instanceof Error&&!(e instanceof DOMException)?e.message:'This image could not be decoded. Choose a different file.')
   }finally{if(key===generation.current)report(null)}
  }
  input.readAsArrayBuffer(file)
 }
 function save(){
  if(!bitmap||!canvas.current||progress!==null)return
  const key=++generation.current
  report(98)
  canvas.current.toBlob(blob=>{
   if(key!==generation.current)return
   if(blob)finish(blob)
   else{report(null);fail('Could not process this image. Try another file.')}
  },'image/webp',0.92)
 }
 return <dialog ref={dialog} className="pro-crop" aria-labelledby="crop-title" onCancel={close}
  onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();select(e.dataTransfer.files[0])}}>
  <header><h2 id="crop-title">Change {label}</h2><button aria-label="Close" onClick={close}><X size={18}/></button></header>
  {bitmap&&box?<><canvas width={box.outW} height={box.outH} ref={canvas} className={cover?'wide':'round'} aria-label="Image crop preview"
   onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,from:pos}}}
   onLostPointerCapture={()=>{drag.current=null}}
   onPointerMove={e=>{
    const start=drag.current
    if(!start||!e.currentTarget.hasPointerCapture(e.pointerId))return
    const scale=2*box.outW/e.currentTarget.clientWidth
    move({...pos,x:box.w===box.outW?0:clamp(start.from.x+(e.clientX-start.x)*scale/Math.abs(box.outW-box.w)),
     y:box.h===box.outH?0:clamp(start.from.y+(e.clientY-start.y)*scale/Math.abs(box.outH-box.h))})
   }}/>
   <p>Drag to reposition or use the sliders.{logo?' The initial fit keeps the full logo visible.':''}</p>
   {(['zoom','x','y'] as const).map(k=><label key={k}>{{zoom:'Zoom',x:'Horizontal',y:'Vertical'}[k]}
    <input type="range" min={k==='zoom'?1:-1} max={k==='zoom'?4:1} step=".01" value={pos[k]} onChange={e=>move({...pos,[k]:Number(e.target.value)})}/>
   </label>)}
   <button onClick={()=>move(initial)}>Reset crop</button>
  </>:current?<img src={current} alt="Current preview" className={cover?'wide':'round'}/>:null}
  <label className="pro-drop"><Upload size={18}/>{bitmap?'Choose another image':'Choose an image or drop it here'}
   <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{select(e.target.files?.[0]);e.target.value=''}}/>
  </label>
  <p>JPG, PNG or WebP · up to 10 MB · {cover?'4:1 cover':'1:1 crop'}<br/>This preview stays in this tab until reload or sign-out.</p>
  {progress!==null&&<progress aria-label="Processing image" value={progress} max="100"/>}
  {error&&<p role="alert">{error}</p>}
  <footer>{current&&<button onClick={()=>finish(null)}><Trash2 size={16}/>Remove</button>}<button onClick={close}>Cancel</button>
   <button className="primary" disabled={!bitmap||progress!==null} onClick={save}>Save preview</button></footer>
 </dialog>
}
