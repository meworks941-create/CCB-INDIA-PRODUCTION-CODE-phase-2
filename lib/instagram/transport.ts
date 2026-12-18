import {request} from 'node:https'
import {Instagram,ProviderError} from './provider.ts'

// Keep token inspection, refresh and exchange URLs out of framework fetch
// instrumentation, caching and request diagnostics. Never follow redirects.
export const metaTransport:typeof fetch=async(input,init)=>{
 if(typeof input!=='string')throw new ProviderError('invalid')
 const url=new URL(input)
 if(!['https://graph.instagram.com','https://api.instagram.com','https://graph.facebook.com'].includes(url.origin)||url.username||url.password)
  throw new ProviderError('invalid')
 const headers=new Headers(init?.headers)
 const body=init?.body
 if(body&&!(body instanceof URLSearchParams))throw new ProviderError('invalid')
 if(body)headers.set('Content-Type','application/x-www-form-urlencoded')
 return new Promise<Response>((resolve,reject)=>{
  const failed=()=>reject(new ProviderError('temporary'))
  const req=request(url,{method:init?.method,headers:Object.fromEntries(headers),signal:init?.signal??AbortSignal.timeout(8000)},res=>{
   const chunks:Buffer[]=[]
   let length=0
   res.on('data',(chunk:Buffer)=>{
    length+=chunk.length
    if(length>2_000_000){res.destroy();failed()}else chunks.push(chunk)
   })
   res.on('error',failed)
   res.on('end',()=>{
    const status=res.statusCode??500
    if(status>=300&&status<400||status<200||status>599||status===204||status===205)return failed()
    resolve(new Response(Buffer.concat(chunks),{status,headers:res.headers['retry-after']?{'retry-after':res.headers['retry-after']}:undefined}))
   })
  })
  req.on('error',failed)
  req.end(body?.toString())
 })
}
export const instagramClient=(observe?:Instagram['observe'])=>new Instagram(metaTransport,observe)
