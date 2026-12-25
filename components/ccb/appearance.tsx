'use client'
import {useEffect,useSyncExternalStore} from 'react'
import {Moon,Sun,Monitor} from 'lucide-react'
import {appearanceKey,preference,effectiveTheme,modes,type Appearance} from '@/lib/foundation/appearance'

const query='(prefers-color-scheme: dark)'
const changed='ccb:appearance'
const current=()=>preference(document.documentElement.dataset.appearance)
function subscribe(update:()=>void){
 window.addEventListener(changed,update)
 return ()=>window.removeEventListener(changed,update)
}
function apply(value:Appearance){
 const el=document.documentElement
 el.dataset.appearance=value
 const dark=effectiveTheme(value,matchMedia(query).matches)==='dark'
 el.classList.toggle('dark',dark)
 document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#10131c':'#f6f7fb')
 window.dispatchEvent(new Event(changed))
}
export function AppearanceSync(){
 useEffect(()=>{
  const media=matchMedia(query)
  const refresh=()=>apply(current())
  const storage=(event:StorageEvent)=>{
   if(event.key===appearanceKey||event.key===null)apply(preference(event.newValue))
  }
  refresh()
  media.addEventListener('change',refresh)
  window.addEventListener('storage',storage)
  return ()=>{media.removeEventListener('change',refresh);window.removeEventListener('storage',storage)}
 },[])
 return null
}
function setMode(mode:Appearance){
 try{localStorage.setItem(appearanceKey,mode)}catch{/* Keep this tab usable in restricted storage. */}
 apply(mode)
}
export function AppearancePicker(){
 const value=useSyncExternalStore(subscribe,current,()=> 'system' as const)
 return <div role="group" aria-label="Appearance" className="studio-modes">
 {modes.map(mode=>{
  const Icon={system:Monitor,light:Sun,dark:Moon}[mode]
  return <button type="button" key={mode} data-appearance-mode={mode} aria-pressed={value===mode} onClick={()=>setMode(mode)}><Icon aria-hidden size={17}/>{mode[0].toUpperCase()+mode.slice(1)}</button>
 })}
 </div>
}
export function AppearanceToggle(){
 const dark=useSyncExternalStore(subscribe,()=>document.documentElement.classList.contains('dark'),()=>false)
 return <div className="pro-appearance" role="group" aria-label="Theme">
  <button type="button" aria-label="Light theme" aria-pressed={!dark} onClick={()=>setMode('light')}><Sun size={18}/></button>
  <button type="button" aria-label="Dark theme" aria-pressed={dark} onClick={()=>setMode('dark')}><Moon size={17}/></button>
 </div>
}
