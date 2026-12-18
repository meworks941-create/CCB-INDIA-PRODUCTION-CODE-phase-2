import {fork} from 'node:child_process'
import {writeFile,mkdir} from 'node:fs/promises'
import {connect,cycle} from './p15-worker.mjs'
import assert from 'node:assert/strict'
if(process.send){
 const db=await connect()
 process.send('ready')
 process.once('message',async()=>{
  try{
   const samples=[],totals=[]
   for(let i=0;i<5;i++)totals.push(await cycle(db,(cmd,ms,bytes)=>samples.push({cmd,ms,bytes})))
   process.send({totals,samples})
  }finally{await db.end();process.disconnect()}
 })
}else{
 const children=[fork(process.argv[1],[],{silent:true}),fork(process.argv[1],[],{silent:true})]
 const receive=c=>new Promise((resolve,reject)=>{
  c.once('message',resolve)
  c.once('exit',()=>reject(Error('Worker exited')))
 })
 try{
  await Promise.all(children.map(receive))
  const start=performance.now()
  const results=await Promise.all(children.map(c=>{const message=receive(c);c.send('start');return message}))
  const elapsed=performance.now()-start
  const all=results.flatMap(x=>x.totals)
  console.log('Distinct processes',results.map(x=>x.totals.reduce((s,t)=>s+t.count,0)),'effects',all.reduce((s,t)=>s+t.effects,0),'elapsed',elapsed)
  assert.ok(all.every(x=>x.failed===0))
  const dir='docs/ccb-engineering/P15-notifications-workers'
  await mkdir(dir,{recursive:true})
  await writeFile(dir+'/workers.json',JSON.stringify({elapsed,results},null,2)+'\n',{flag:'wx'})
 }finally{for(const child of children)if(child.connected)child.disconnect()}
}
