import {market,type Market} from './topics.ts'
type Env=Readonly<Record<string,string|undefined>>
export function settings(env:Env){
 const internal=env.CCB_NEW_PROJECT_REF==='xwywyiinrwjelzcwwgyb'&&env.CCB_NEW_PROJECT_REF!==env.CCB_OLD_PROJECT_REF&&
 ![env.CCB_ENVIRONMENT,env.VERCEL_ENV,env.DEPLOYMENT_ENV].some(s=>s&&/^(prod|production)$/i.test(s))
 const enabled=(key:string)=>internal&&env['CCB_F04_'+key]==='1'
 const list=(raw:string)=>[...new Set(raw.split(',').filter(Boolean).map(s=>market(s.trim())))]
 let regions:Market[]=[],sweep:Market[]=[]
 try{
  regions=list(env.CCB_F04_MARKETS??'IN')
  sweep=list([...regions,env.CCB_F04_RETIRED_MARKETS??''].join(','))
 }catch{regions=[];sweep=[]}
 const readBound=(value:string|undefined,initial:number,min:number,max:number)=>{
  if(value===undefined)return initial
  const n=Number(value)
  return /^\d+$/.test(value)&&n>=min&&n<=max?n:null
 }
 const minutes=readBound(env.CCB_F04_INTERVAL_MINUTES,30,15,120)
 const days=readBound(env.CCB_F04_RETENTION_DAYS,7,1,30)
 const storage=enabled('STORAGE')
 return {regions,sweep,minutes,days,storage,read:storage&&enabled('READ'),ingest:storage&&!!minutes&&!!days&&enabled('INGEST'),
  links:storage&&enabled('LINKS'),clean:!!days&&enabled('SWEEP')}
}
