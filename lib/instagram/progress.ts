export type ImportStatus={
 purpose?:'initial'|'incremental';historyDays?:number|null;clock?:string;limited?:boolean;resume?:string|null;state:string;started:string;updated:string;finished:string|null;available:string;retry:number;calls:number
 phase:string;offset:number;computed:boolean;error:string|null
 totals:Partial<Record<'media'|'insights'|'batches'|'saved'|'pages',number>>
}
export const stages=['Profile','Account insights','Media','Audience','Activity','Analytics']
export function measure(job:ImportStatus,now=Date.now()){
 const elapsed=Math.max(0,(job.finished?Date.parse(job.finished):now)-Date.parse(job.started))
 const stopped=['cancelled','terminal-failure'].includes(job.state)
 const retry=job.state==='retry-scheduled'
 const committed=job.state==='succeeded'&&!!job.finished
 const complete=committed&&job.computed
 const waiting=!committed&&!stopped&&now-Date.parse(job.updated)>120000
 const current=committed?complete?6:5:Math.max(0,['profile','daily','media','audience','activity'].indexOf(job.phase))
 const left=current===3?13-job.offset:current===4?1:null
 const batches=job.totals.batches??0
 const duration=Date.parse(job.updated)-Date.parse(job.started)
 // Unified demographics can take two calls per remaining commit. Suppressed
 // populations can end earlier, so retain a range instead of a countdown.
 const remainingCalls=left&&job.historyDays&&current===3?left*2-1:left
 const eta=left&&duration>0&&batches>=3&&job.calls>=3&&!retry&&!waiting&&!stopped?
  [Math.max(1,Math.floor(duration/Math.max(job.calls,batches)*left/1000)),
   Math.ceil(Math.max(duration/batches*(left+1),duration/job.calls*((remainingCalls??left)+1))/1000)]:null
 return {elapsed,current,complete,stopped,retry,waiting,eta,percent:current===2&&!stopped?null:Math.floor(100*current/6)}
}
