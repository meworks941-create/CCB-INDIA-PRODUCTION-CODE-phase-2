import {validateEvent,ownerKey,type Event,type Access,type Notification,type Preferences,type Reminder} from './contracts.ts'
import {categories,optionalCategories,policies,type Category} from './policy.ts'
const day=86400000
export const retentionFixture={max:250,receiptDays:75}
type Snapshot={version:1;rows:Notification[];receipts:[string,{signature:string;at:number}][];preferences:Preferences}
const scope=(access:Access,e:Event)=>ownerKey(access.recipient)===ownerKey(e.recipient)&&access.allows(e)
const optional=(category:Category)=>optionalCategories.includes(category as typeof optionalCategories[number])
export class Inbox{
 private readonly rows=new Map<string,Notification>()
 private readonly receipts=new Map<string,{signature:string;at:number}>()
 private readonly index=new Map<string,Notification[]>()
 private readonly unread=new Map<string,Notification[]>()
 private preferences:Preferences={}
 constructor(raw:string|null=null){
  if(raw===null)return
  const stored=JSON.parse(raw) as Snapshot
  if(stored?.version!==1||!Array.isArray(stored.rows)||!Array.isArray(stored.receipts)||!stored.preferences)throw Error('Notification records unavailable.')
  for(const row of stored.rows){
   validateEvent(row.source)
   if(!row.id||row.templateVersion!==1||!Number.isSafeInteger(row.created)||!Number.isSafeInteger(row.expires)||
      !Number.isSafeInteger(row.count)||row.count<1||row.readAt!==null&&!Number.isSafeInteger(row.readAt))throw Error('Invalid notification.')
   this.rows.set(row.id,row)
  }
  for(const [id,record] of stored.receipts){if(!id||typeof record.signature!=='string'||!Number.isSafeInteger(record.at))throw Error('Invalid receipt.');this.receipts.set(id,record)}
  this.preferences={...stored.preferences}
 }
 private keys(e:Event){return ['',policies[e.kind].category]}
 private update(row:Notification){
  for(const key of this.keys(row.source)){
   const list=this.index.get(key)??[]
   list.push(row);this.index.set(key,list)
   if(row.readAt===null){
    const unseen=this.unread.get(key)??[]
    unseen.push(row);this.unread.set(key,unseen)
   }
  }
 }
 private wanted(e:Event){const c=policies[e.kind].category;return !optional(c)||this.preferences[c as keyof Preferences]!==false}
 accept(input:Event,access:Access,now:number){
  const e=validateEvent(input),signature=JSON.stringify(e),prior=this.receipts.get(e.id),p=policies[e.kind]
  if(prior){if(prior.signature!==signature)throw Error('Conflicting event identity.');return false}
  if(e.at>now||e.at+p.days*day<=now||!this.wanted(e)||!scope(access,e))return false
  const id=p.groupMinutes?JSON.stringify([ownerKey(e.recipient),e.kind,e.resource,Math.floor(e.at/(p.groupMinutes*60000))]):e.id
  const old=this.rows.get(id),latest=old&&old.source.at>e.at?old.source:e
  this.rows.set(id,{id,source:latest,templateVersion:1,created:latest.at,expires:latest.at+p.days*day,
   count:(old?.count??0)+1,readAt:old?.readAt&&old.readAt>=e.at?old.readAt:null})
  this.receipts.set(e.id,{signature,at:e.at})
  return true
 }
 reminder(reminder:Reminder,access:Access,now:number){
  return reminder.version===1&&reminder.due<=now&&now<reminder.expires&&this.accept(reminder.event,access,now)
 }
 rebuild(access:Access,now:number){
  this.index.clear();this.unread.clear()
  for(const row of [...this.rows.values()].sort((a,b)=>b.created-a.created||a.id.localeCompare(b.id)))
   if(row.expires>now&&this.wanted(row.source)&&scope(access,row.source))this.update(row)
  return this
 }
 count(category:Category|''=''){return this.unread.get(category)?.length??0}
 open(id:string,access:Access,now:number){
  const row=this.rows.get(id)
  return row&&row.expires>now&&this.wanted(row.source)&&scope(access,row.source)?row:null
 }
 page(category:Category|'',unread:boolean,offset=0,limit=10){
  if(category&&!categories.includes(category)||!Number.isSafeInteger(offset)||offset<0||!Number.isInteger(limit)||limit<1||limit>30)throw Error('Invalid notifications page.')
  const rows=(unread?this.unread:this.index).get(category)??[]
  return {total:rows.length,rows:rows.slice(offset,offset+limit)}
 }
 read(ids:readonly string[],access:Access,now:number,read=true){
  let changed=false
  for(const id of new Set(ids.slice(0,retentionFixture.max))){
   const row=this.rows.get(id)
   if(!row||row.expires<=now||!this.wanted(row.source)||!scope(access,row.source)||(row.readAt!==null)===read)continue
   this.rows.set(id,{...row,readAt:read?now:null});changed=true
  }
  return changed
 }
 readAll(access:Access,now:number){return this.read((this.index.get('')??[]).map(row=>row.id),access,now)}
 preference(category:keyof Preferences,on:boolean){
  if(!optional(category)||typeof on!=='boolean')throw Error('Unsupported notification preference.')
  this.preferences[category]=on
 }
 options(){return {...this.preferences}}
 expire(now:number){
  let changed=false
  for(const [id,row] of this.rows)if(row.expires<=now){this.rows.delete(id);changed=true}
  if(this.rows.size>retentionFixture.max){
   const old=[...this.rows.values()].sort((a,b)=>b.created-a.created).slice(retentionFixture.max)
   for(const row of old)this.rows.delete(row.id)
   changed=true
  }
  for(const [id,receipt] of this.receipts)if(receipt.at+retentionFixture.receiptDays*day<=now){this.receipts.delete(id);changed=true}
  return changed
 }
 encode(){return JSON.stringify({version:1,rows:[...this.rows.values()],receipts:[...this.receipts],preferences:this.preferences} satisfies Snapshot)}
}
