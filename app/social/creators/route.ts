import {discoverCreators,previewCreator} from '@/app/commercial/actions'

export async function POST(request:Request){
 const headers={'Cache-Control':'private, no-store',Vary:'Cookie'}
 try{
  if(request.headers.get('content-type')!=='application/json')throw Error()
  const {workspace,preview,query,offset,category,location,connected,order,target}=await request.json()
  const result=preview===true?await previewCreator(workspace):
   await discoverCreators(workspace,query,offset,category,location,connected,order,target)
  if(result.ok)return Response.json(result.value,{headers})
 }catch{/* Do not forward authentication, SQL or provider details. */}
 return Response.json(null,{status:403,headers})
}
