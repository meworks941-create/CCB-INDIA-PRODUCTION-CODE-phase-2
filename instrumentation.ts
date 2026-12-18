// Keep Node-only worker credentials and timers out of browser and edge bundles.
export async function register(){
 if(process.env.NEXT_RUNTIME==='nodejs'&&process.env.NEXT_PHASE!=='phase-production-build'){
  const {startInstagramWorker}=await import('./lib/instagram/scheduler')
  const {internalEnabled}=await import('./lib/instagram/internal.server')
  if(internalEnabled(process.env)){
   const {startTrendWorker}=await import('./lib/trends/runtime.server')
   startTrendWorker()
  }
  await startInstagramWorker()
 }
}
