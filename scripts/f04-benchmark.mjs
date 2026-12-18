import {project} from '../lib/trends/query.ts'
import {personalEvidence} from '../lib/trends/evidence.ts'
const now=Date.UTC(2026,11,18),ago=h=>new Date(now-3600000*h).toISOString()
const e=personalEvidence({state:'connected',account:'fixture',generation:1,preferences:{objective:'views'},media:Array.from({length:200},(_,i)=>({id:String(i),external:'id'+i,caption:'Studio topic guide '.repeat(30),published:ago(230+i),collected:ago(62+i),format:i%2?'reel':'image',category:'education',tags:[],metrics:{views:i}}))},'education',{content:true,engagement:true,planning:true},'IN',now)
const region={geo:'IN',asOf:ago(0),state:'fresh',items:Array.from({length:4146},(_,i)=>({title:'Education '+i,id:String(i),traffic:'100+',published:null,entered:ago(3),left:i>=50?ago(1):null,sources:[]}))}
for(const [view,presence] of [['top','current'],['library','retained']]){
 const r=presence==='current'?{...region,items:region.items.slice(0,50)}:region
 const run=()=>project(r,{view,presence,text:'',category:null},e,'test',false)
 run(); const times=[]
 for(let i=0;i<5;i++){const t=performance.now();run();times.push(+(performance.now()-t).toFixed(1))}
 console.log(view,times.sort((a,b)=>a-b),Buffer.byteLength(JSON.stringify(run())))
}
