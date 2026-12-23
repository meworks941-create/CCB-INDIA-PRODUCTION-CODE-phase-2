// Keep Node-only worker credentials and timers out of browser and edge bundles.
export async function register(){
 if(process.env.NEXT_RUNTIME==='nodejs'&&process.env.NEXT_PHASE!=='phase-production-build'){
  // Vercel can suspend function instances between requests. The same
  // application's persistent Node host owns both process-wide pollers.
  if(process.env.VERCEL==='1'||(process.env.NODE_ENV==='development'&&process.env.CCB_LOCAL_SKIP_JOBS==='1'))return
  const {startInstagramWorker}=await import('./lib/instagram/scheduler')
  const {internalEnabled}=await import('./lib/instagram/internal.server')
  if(internalEnabled(process.env)){
   const {startTrendWorker}=await import('./lib/trends/runtime.server')
   startTrendWorker()
  }
  await startInstagramWorker()
 }
}
