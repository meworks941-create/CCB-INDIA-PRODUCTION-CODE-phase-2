import { createClient } from '@supabase/supabase-js'
import { serverAuth } from '@/lib/foundation/auth.server'
import { publicAuthConfig } from '@/lib/foundation/config'
import { reason,transient,withWorkspaceReader,workspacePool } from '@/lib/foundation/reader'
import { isUuid } from '@/lib/foundation/access'

export const runtime='nodejs'
function retryStream(){
 return new Response('retry: 4000\n\n',{headers:{'Content-Type':'text/event-stream','Cache-Control':'private, no-store'}})
}
export async function GET(request:Request){
 const {auth}=await serverAuth()
 const token=(await auth.getSession()).data.session?.access_token
 if(!token)return new Response(null,{status:401})
 // A failed transport must not permanently close EventSource. A retry
 // contains no events and must repeat both authentication and membership.
 const verified=await auth.getUser(token).catch(()=>null)
 if(request.signal.aborted)return new Response(null,{status:204})
 if(!verified||verified.error?.name==='AuthRetryableFetchError'||(verified.error?.status??0)>=500)return retryStream()
 const {data:{user},error}=verified
 if(error||!user?.email_confirmed_at||user.is_anonymous)return new Response(null,{status:401})
 const actor={subject:user.id}
 if(request.signal.aborted)return new Response(null,{status:204})
 const participant=new URL(request.url).searchParams.get('participant')
 if(!isUuid(participant))return new Response(null,{status:400})
 const membership=()=>withWorkspaceReader(workspacePool(),actor.subject,async db=>{
  const {rows}=await db.query<{allowed:boolean}>('select ccb_private.workspace_test_access($1) as allowed',[participant])
  return rows[0]?.allowed===true
 })
 // A pool timeout must not permanently disable EventSource for this tab.
 // Recheck from a new scoped transaction before opening any private channel.
 const eligible=async()=>{
  try{return await membership()}catch(error){
   const code=reason(error)
   if(request.signal.aborted||!transient.includes(code))throw error
   console.warn('[CCB] Live membership check interrupted code='+code+' retry=1')
   return membership()
  }
 }
 try{
  if(!await eligible())return new Response(null,{status:403})
 }catch(error){
  if(request.signal.aborted)return new Response(null,{status:204})
  const code=reason(error)
  console.error('[CCB] Live membership unavailable code='+code)
  if(!transient.includes(code))return new Response(null,{status:503})
  // A retry-only stream carries no data and triggers a fresh authenticated GET.
  return retryStream()
 }
 if(request.signal.aborted)return new Response(null,{status:204})
 const {url,key}=publicAuthConfig(process.env)
 const client=createClient(url,key,{accessToken:async()=>token})
 await client.realtime.setAuth(token)
 let dispose=()=>{}
 const stream=new ReadableStream<Uint8Array>({
  start(controller){
   const encode=new TextEncoder()
   const channel=client.channel('ccb-network:'+actor.subject,{config:{private:true}})
   let closed=false,checking=false
   let pending=false
   let timeout:ReturnType<typeof setTimeout>|undefined
   let interval:ReturnType<typeof setInterval>|undefined
   dispose=()=>{
    if(closed)return
    closed=true
    clearTimeout(timeout);clearInterval(interval)
    request.signal.removeEventListener('abort',dispose)
    void client.removeChannel(channel).finally(()=>client.realtime.disconnect()).catch(()=>{})
    try{controller.close()}catch{}
   }
   const emit=(event:string)=>{if(!closed)controller.enqueue(encode.encode('event: '+event+'\ndata: {}\n\n'))}
   const check=async(event:string)=>{
    if(closed)return
    if(checking){if(event==='invalidate')pending=true;return}
    checking=true
    try{if(await eligible())emit(event);else {emit('denied');dispose()}}
    catch(error){if(!request.signal.aborted)console.error('[CCB] Live recheck unavailable code='+reason(error));dispose()}
    finally{checking=false;if(pending&&!closed){pending=false;void check('invalidate')}}
   }
   request.signal.addEventListener('abort',dispose,{once:true})
   if(request.signal.aborted){dispose();return}
   timeout=setTimeout(dispose,55_000)
   interval=setInterval(()=>void check('heartbeat'),20_000)
   channel.on('broadcast',{event:'invalidate'},()=>void check('invalidate')).subscribe(state=>{
    if(state==='SUBSCRIBED')emit('ready')
    if(['TIMED_OUT','CHANNEL_ERROR','CLOSED'].includes(state))dispose()
   })
   if(!closed)controller.enqueue(encode.encode('retry: 4000\n\n'))
  },
  cancel(){dispose()}
 })
 return new Response(stream,{headers:{'Content-Type':'text/event-stream','Cache-Control':'private, no-store','X-Accel-Buffering':'no'}})
}
