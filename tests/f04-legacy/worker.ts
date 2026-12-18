import {markets,market,type Market,type Feed} from './topics.ts'
import {retrieve,Pause} from './rss.ts'

const minute=60000
export function cadence(raw?:string){
 const n=Number(raw)
 return (Number.isInteger(n)&&n>=15&&n<=120?n:30)*minute
}
type Result={feed:Feed|null;next:number}
type Entry=Result&{failures:number;pending?:Promise<Result>}
export class RegionalReader{
 private entries=new Map<Market,Entry>()
 private pausedUntil=0
 private load:(geo:Market)=>Promise<Feed>
 private now:()=>number
 private interval:number
 constructor(load:(geo:Market)=>Promise<Feed>=retrieve,now=Date.now,interval=cadence(process.env.CCB_TRENDS_REFRESH_MINUTES)){
  this.load=load
  this.now=now
  this.interval=interval
 }
 async read(code:Market):Promise<Result>{
  const geo=market(code)
  const entry=this.entries.get(geo)??{feed:null,next:0,failures:0} as Entry
  if(entry.pending)return entry.pending
  if(this.now()<entry.next)return {feed:entry.feed,next:entry.next}
  entry.feed=null
  if(this.now()<this.pausedUntil)return {feed:null,next:this.pausedUntil}
  this.entries.set(geo,entry)
  entry.pending=Promise.resolve().then(()=>this.load(geo)).then(feed=>{
   entry.feed=feed
   entry.failures=0
   entry.next=this.now()+this.interval
   if(process.env.CCB_TRENDS_DIAGNOSTICS==='1')console.info('[trends]',geo,feed.items.length,'topics',new Date(feed.retrieved).toISOString())
  }).catch(err=>{
   if(err instanceof Pause)this.pausedUntil=Math.max(this.pausedUntil,this.now()+err.delay)
   entry.next=Math.max(this.pausedUntil,this.now()+Math.min(this.interval,minute*2**Math.min(entry.failures++,6)))
  }).then(()=>{
   delete entry.pending
   return {feed:entry.feed,next:entry.next}
  })
  return entry.pending
 }
}
type Host=typeof globalThis&{ccbRegionalReader?:RegionalReader;ccbTrendTimer?:NodeJS.Timeout}
const host=globalThis as Host
export const trends=()=>host.ccbRegionalReader??=new RegionalReader()
export function startTrendWorker(){
 if(host.ccbTrendTimer)return
 const codes=Object.keys(markets) as Market[]
 let cursor=0
 // One region per tick, shared with on-demand reads. No private inputs in this worker.
 const tick=()=>{
  const geo=codes[cursor++%codes.length]
  void trends().read(geo)
  host.ccbTrendTimer=setTimeout(tick,3000)
  host.ccbTrendTimer.unref()
 }
 tick()
}
