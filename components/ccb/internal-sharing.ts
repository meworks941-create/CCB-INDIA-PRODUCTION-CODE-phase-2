import type {AnalyticsPreferences,SharingSettings} from '@/lib/portfolio-sharing-controls'
// Only display choices, never analytics, review proofs or pending grants.
export function readPrivateChoice(binding:string){
 try{
  const item=JSON.parse(sessionStorage.getItem('ccb:preview:'+binding)??'null')
  if(item&&typeof item.performance==='boolean'&&typeof item.audience==='boolean'&&
   typeof item.revision==='string'&&typeof item.draftRevision==='string'&&item.expires>Date.now())return item as AnalyticsPreferences&{revision:string;draftRevision:string}
 }catch{/* Storage may be disabled. */}
}
export function privateChoice(binding:string,data:SharingSettings,choices?:AnalyticsPreferences){
 try{
  const key='ccb:preview:'+binding
  if(choices)sessionStorage.setItem(key,JSON.stringify({performance:choices.performance,audience:choices.audience,
   revision:data.revision,draftRevision:data.draftRevision,expires:Date.now()+1800000}))
  else sessionStorage.removeItem(key)
  return true
 }catch{return false}
}
export function invalidateDirectory(workspace:string){
 window.dispatchEvent(new CustomEvent('ccb:permissions-changed',{detail:workspace}))
 broadcast('invalidate')
}
export function endDirectorySession(){
 try{
  for(const key of Object.keys(sessionStorage))if(key.startsWith('ccb:preview:'))sessionStorage.removeItem(key)
 }catch{/* Session storage can be disabled. */}
 window.dispatchEvent(new Event('ccb:directory-logout'))
 broadcast('logout')
}
function broadcast(reason:'invalidate'|'logout'){
 if(typeof BroadcastChannel!=='undefined'){
  const events=new BroadcastChannel('ccb-directory-change')
  events.postMessage(reason)
  events.close()
 }
}
