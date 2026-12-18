import {internalEnabled} from './internal.server.ts'
import {processPage} from './worker.ts'
import {runtime} from './vault.ts'

// The database owns due times, backoff, leases and connection generations.
// A Node server only wakes the existing claim loop. No local queue or owner list.
type Host=typeof globalThis & {ccbInstagramPoller?:NodeJS.Timeout}
export async function startInstagramWorker(){
 const host=globalThis as Host
 if(!internalEnabled(process.env)||host.ccbInstagramPoller)return
 try{await runtime()}catch{
  console.warn('[instagram-sync] background worker unavailable: missing internal runtime')
  return
 }
 if(host.ccbInstagramPoller)return
 const schedule=(ms:number)=>{
  host.ccbInstagramPoller=setTimeout(async()=>{
   let delay=60000
   try{
    const page=await processPage()
    if(page)delay='error' in page?10000:500
   }catch{
    console.warn('[instagram-sync] background check deferred')
   }finally{schedule(delay)}
  },ms)
  host.ccbInstagramPoller.unref()
 }
 schedule(5000)
 console.info('[instagram-sync] internal background checks enabled')
}
