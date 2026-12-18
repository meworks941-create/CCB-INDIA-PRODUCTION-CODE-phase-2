import {readFile} from 'node:fs/promises'
import {setTimeout as sleep} from 'node:timers/promises'
import pg from 'pg'
import {postgresOptions} from '../lib/foundation/postgres.ts'
import {internalRuntime} from '../lib/finance/access.ts'
import {processPage} from '../lib/instagram/worker.ts'

export async function connect(){
 if(!internalRuntime(process.env))throw Error('Internal environment required')
 const settings=postgresOptions('workspace')
 const {password}=JSON.parse(await readFile('.ccb-private/events-runtime.json','utf8'))
 if(!/^[a-f0-9]{72}$/.test(password))throw Error('Invalid worker configuration')
 const db=new pg.Client({...settings,user:settings.user.replace(/^ccb_p01_reader/,'ccb_p15_worker'),password,application_name:'ccb-p15'})
 db.on('error',()=>{})
 await db.connect()
 return db
}
export async function call(db,cmd,job=null,gen=null,limit=8){
 return (await db.query('select ccb_private.p15_worker($1,$2,$3,$4) result',[cmd,job,gen,limit])).rows[0].result
}
export async function cycle(db,metric=()=>{}){
 const measure=async(cmd,size)=>{
  const start=performance.now(),data=await call(db,cmd,null,null,size)
  metric(cmd,performance.now()-start,Buffer.byteLength(JSON.stringify(data)))
  return data
 }
 const result=await measure('dispatch',32)
 let count=0,effects=0,failed=0
 for(let i=0;i<4;i++){
  const rows=await measure('batch',8)
  for(const r of rows){count++;effects+=r.effects;if(!r.ok)failed++}
  if(rows.length<8)break
 }
 return {...result,count,effects,failed}
}
let stopping=false
async function main(){
 const watch=process.argv.includes('--watch'),instagram=process.argv.includes('--instagram')
 process.once('SIGINT',()=>{stopping=true})
 process.once('SIGTERM',()=>{stopping=true})
 if(!internalRuntime(process.env))throw Error()
 let db,delay=1000,nextInstagram=0,ongoing
 try{
  do{
   try{
    db??=await connect()
    const result=await cycle(db)
    if(!watch||result.queued||result.count||result.recovered)console.log(JSON.stringify(result))
    if(result.failed&&!watch)process.exitCode=1
    if(instagram&&!ongoing&&Date.now()>=nextInstagram){
     // The existing P09 role selects only bound, authorized connections. No slot is enrolled here.
     nextInstagram=Date.now()+60000
     ongoing=processPage().then(row=>{if(row?.more)nextInstagram=Date.now()})
      .catch(()=>{console.error('Instagram page unavailable');if(!watch)process.exitCode=1})
      .finally(()=>{ongoing=undefined})
    }
    delay=result.count>=8?100:1200
   }catch{
    await db?.end().catch(()=>{});db=undefined
    if(!watch)throw Error()
    console.error('Worker cycle interrupted. Retrying with backoff.')
    delay=Math.min(30000,delay*2)
   }
   if(watch&&!stopping)await sleep(delay)
  }while(watch&&!stopping)
  await ongoing
 }finally{await db?.end()}
}
if(process.argv[1]?.endsWith('p15-worker.mjs'))main().catch(()=>{console.error('Worker unavailable. Check the internal deployment and restricted runtime.');process.exitCode=1})

