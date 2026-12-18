import {followerRequests} from '../actions'
import {isUuid} from '@/lib/foundation/access'

// Independent reads avoid the browser's mutation queue when several panels
// receive the same invalidation. Reuse the owner, relationship and feature gates.
export async function GET(request:Request){
 const params=new URL(request.url).searchParams
 const id=params.get('workspace'),after=params.get('after')
 const headers={'Cache-Control':'private, no-store','Vary':'Cookie'}
 if(!id||!isUuid(id)||(after!==null&&!isUuid(after)))
  return new Response(null,{status:400,headers})
 const result=await followerRequests(id,after)
 return result.ok?Response.json(result.value,{headers}):new Response(null,{status:403,headers})
}