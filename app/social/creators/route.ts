import {discoverCreators,previewCreator} from '@/app/commercial/actions'

export async function POST(request:Request){
 const headers={'Cache-Control':'private, no-store',Vary:'Cookie'}
 try{
  if(request.headers.get('content-type')!=='application/json')throw Error()
  const {workspace,binding,preview,surface,privateDraft,query,offset,category,location,connected,order,target}=await request.json()
  if(typeof workspace!=='string'||typeof binding!=='string'||!/^[a-f0-9]{64}$/.test(binding))throw Error()
  const result=preview===true?await previewCreator(workspace,surface,privateDraft,binding):
   await discoverCreators(workspace,query,offset,category,location,connected,order,target,binding)
  if(result.ok)return Response.json(result.value,{headers})
  if(result.temporary)return Response.json(null,{status:503,headers})
 }catch{/* Do not forward authentication, SQL or provider details. */}
 return Response.json(null,{status:403,headers})
}
